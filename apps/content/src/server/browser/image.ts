import { execFile } from "node:child_process"
import { createHash } from "node:crypto"
import { readdir, readFile } from "node:fs/promises"
import path from "node:path"

import { DockerRequestError, dockerConnection, dockerRequest, type DockerConnection } from "./docker"

/**
 * The browser image, and keeping it on the machine.
 *
 * **On a Mac** the image is whatever `docker build -t promo-browser:latest
 * docker/browser` last made, or `PROMO_BROWSER_IMAGE`. Nothing here runs.
 *
 * **On the live server** Content Browser builds it itself (Tyler, 20 Dec
 * 2026: "Build on server1"). Its own image carries `docker/browser/`, and
 * `PROMO_BROWSER_BUILD_CONTEXT` says where. The tag is made from the files,
 * so a deploy that changed any of them names an image that does not exist
 * yet, and the first look builds it. A deploy that changed none finds the
 * same image already there.
 *
 * **The nightly clean-up.** Coolify removes every image no container uses at
 * midnight UTC, and an image with no browser open is one of those. So a
 * small keeper container that only sleeps is kept running on the image. It
 * takes a few megabytes; the image itself is about 6GB and a build about ten
 * minutes. When the image changes, the keeper moves to the new one and the
 * old image goes in that night's clean-up.
 *
 * While a build runs, a job that needs a browser goes back on the queue and
 * the window says the browser is being built, instead of a job holding a lane
 * for ten minutes and being taken back as stale halfway through.
 */

type ImageEnv = Record<string, string | undefined>

/** How long a build may take before it is called failed. A cold one took about ten minutes. */
const BUILD_TIMEOUT_MS = 60 * 60_000

/** How long a job waits before it looks again while the image is built. */
export const IMAGE_RECHECK_MS = 30_000

/**
 * How long after a failed build the next one may start. Without a gap, a
 * build that fails on its own files would start again every thirty seconds
 * for every waiting job, all night.
 */
const BUILD_RETRY_GAP_MS = 10 * 60_000

/** The keeper's name. One per machine: the image belongs to the machine, not a database. */
const KEEPER_NAME = "content-browser-keeper"
const KEEPER_LABEL = "com.systemeverything.browser-image-keeper"

/** Every image this builds carries this, so a person reading `docker images` knows whose it is. */
const IMAGE_LABEL = "com.systemeverything.app=promo-browser-image"

/** A job that needs a browser arrived while the image is still being built. */
export class BrowserImageNotReady extends Error {
  constructor() {
    super("The browser image is being built on the server. Opening waits for it, about ten minutes after a change.")
    this.name = "BrowserImageNotReady"
  }
}

/** The folder this program builds the image from, or null when it does not build one. */
export function buildContext(env: ImageEnv = process.env): string | null {
  return env.PROMO_BROWSER_BUILD_CONTEXT?.trim() || null
}

/**
 * A tag made from every file in the build folder: each path and its bytes, in
 * a fixed order. Twelve characters of it are plenty to tell builds apart.
 */
export async function contextTag(folder: string): Promise<string> {
  const files = (await listFiles(folder)).sort()
  const hash = createHash("sha256")
  for (const file of files) {
    hash.update(file)
    hash.update("\0")
    hash.update(await readFile(path.join(folder, file)))
    hash.update("\0")
  }
  return hash.digest("hex").slice(0, 12)
}

async function listFiles(folder: string, prefix = ""): Promise<string[]> {
  const entries = await readdir(path.join(folder, prefix), { withFileTypes: true })
  const files: string[] = []
  for (const entry of entries) {
    const relative = prefix ? `${prefix}/${entry.name}` : entry.name
    if (entry.isDirectory()) files.push(...(await listFiles(folder, relative)))
    else if (entry.isFile()) files.push(relative)
  }
  return files
}

let builtName: Promise<string> | null = null

/** The image every browser is started from. */
export async function browserImage(env: ImageEnv = process.env): Promise<string> {
  const folder = buildContext(env)
  if (!folder) return env.PROMO_BROWSER_IMAGE?.trim() || "promo-browser:latest"
  builtName ??= contextTag(folder).then((tag) => `content-browser:${tag}`)
  return builtName
}

let building: Promise<void> | null = null
let buildingSince: Date | null = null
let lastFailure: { at: Date; message: string } | null = null
const buildListeners = new Set<(since: Date | null) => void>()

/** When the build now running started, or null. */
export function imageBuildingSince(): Date | null {
  return buildingSince
}

/** Told when a build starts (its start time) and when it ends (null). */
export function onImageBuild(listener: (since: Date | null) => void): void {
  buildListeners.add(listener)
}

function setBuilding(since: Date | null) {
  buildingSince = since
  for (const listener of buildListeners) listener(since)
}

/**
 * Makes sure the image is on the machine and kept there.
 *
 * Does nothing on a Mac. On the server, returns at once when the image is
 * there, after checking its keeper. When it is missing, starts one build
 * (never two) and throws `BrowserImageNotReady`, so the caller puts its job
 * back rather than waiting. Within ten minutes of a failed build it throws
 * that failure instead, so the job fails with the reason.
 */
export async function ensureBrowserImage(env: ImageEnv = process.env): Promise<void> {
  const folder = buildContext(env)
  if (!folder) return
  const image = await browserImage(env)
  const connection = dockerConnection(env)

  if (!building && (await imageExists(connection, image))) {
    await keepImage(connection, image)
    return
  }

  if (!building && lastFailure && Date.now() - lastFailure.at.getTime() < BUILD_RETRY_GAP_MS) {
    const retryAt = new Date(lastFailure.at.getTime() + BUILD_RETRY_GAP_MS)
    throw new Error(
      `The browser image could not be built on the server (${lastFailure.message}). It is built again after ${retryAt.toISOString().slice(11, 16)} UTC. The browser program's log has the whole build.`
    )
  }

  building ??= buildImage(folder, image)
    .then(() => keepImage(connection, image))
    .then(() => {
      lastFailure = null
    })
    .catch((error: unknown) => {
      console.error(`Building the browser image ${image} failed`, error)
      const message = error instanceof Error ? error.message.split("\n")[0].slice(0, 200) : String(error)
      lastFailure = { at: new Date(), message }
    })
    .finally(() => {
      building = null
      setBuilding(null)
    })
  throw new BrowserImageNotReady()
}

async function imageExists(connection: DockerConnection, image: string): Promise<boolean> {
  try {
    await dockerRequest(connection, "GET", `/images/${encodeURIComponent(image)}/json`)
    return true
  } catch (error) {
    if (error instanceof DockerRequestError && error.status === 404) return false
    throw error
  }
}

/**
 * Builds the image with Docker's own command, which uses BuildKit like a build
 * on a Mac does. The output goes to the log as it comes, so a build that is
 * slow is not mistaken for one that hangs.
 */
function buildImage(folder: string, image: string): Promise<void> {
  setBuilding(new Date())
  console.log(`Building the browser image ${image} from ${folder}; about ten minutes`)
  return new Promise((resolve, reject) => {
    const child = execFile(
      "docker",
      ["build", "--tag", image, "--label", IMAGE_LABEL, folder],
      { timeout: BUILD_TIMEOUT_MS, maxBuffer: 64 * 1024 * 1024 },
      (error) => {
        if (error) reject(error)
        else {
          console.log(`Built the browser image ${image}`)
          resolve()
        }
      }
    )
    child.stdout?.on("data", (chunk: Buffer) => process.stdout.write(chunk))
    child.stderr?.on("data", (chunk: Buffer) => process.stdout.write(chunk))
  })
}

/**
 * Keeps one container running on the image so the nightly clean-up leaves it.
 * A keeper on another image is replaced, which leaves that image unused for
 * the clean-up to take.
 */
async function keepImage(connection: DockerConnection, image: string): Promise<void> {
  try {
    const found = await dockerRequest<{ Config?: { Image?: string }; State?: { Running?: boolean } }>(
      connection,
      "GET",
      `/containers/${KEEPER_NAME}/json`
    )
    if (found.Config?.Image === image && found.State?.Running) return
    await dockerRequest(connection, "DELETE", `/containers/${KEEPER_NAME}?force=true`)
  } catch (error) {
    if (!(error instanceof DockerRequestError) || error.status !== 404) throw error
  }

  await dockerRequest(connection, "POST", `/containers/create?name=${KEEPER_NAME}`, {
    Image: image,
    Entrypoint: ["sleep", "infinity"],
    Cmd: [],
    Labels: { [KEEPER_LABEL]: "true" },
    HostConfig: {
      Memory: 32 * 1024 * 1024,
      NanoCpus: 100_000_000,
      RestartPolicy: { Name: "unless-stopped" },
      NetworkMode: "none",
    },
  })
  await dockerRequest(connection, "POST", `/containers/${KEEPER_NAME}/start`)
  console.log(`The keeper now holds the browser image ${image}`)
}
