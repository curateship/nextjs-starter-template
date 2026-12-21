import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

// Hoisted, so the same fake answers after every fresh load of the files.
const docker = vi.hoisted(() => vi.fn())
vi.mock("./docker", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./docker")>()
  return { ...actual, dockerRequest: docker }
})

// The build is Docker's own command; here it is a fake that says when it ran.
const builds: Array<{ args: string[]; finish: (error?: Error) => void }> = []
vi.mock("node:child_process", () => ({
  execFile: vi.fn((_command: string, args: string[], _options: unknown, done: (error: Error | null) => void) => {
    builds.push({ args, finish: (error) => done(error ?? null) })
    return { stdout: null, stderr: null }
  }),
}))

/**
 * The image on the live server: named from its files, built once when it is
 * missing, and held by a keeper so the nightly clean-up leaves it. Every test
 * loads the file afresh, because it remembers a build in progress.
 */
describe("the browser image", () => {
  let folder: string

  beforeEach(async () => {
    builds.length = 0
    docker.mockReset()
    vi.resetModules()
    folder = await mkdtemp(path.join(tmpdir(), "browser-image-"))
    await writeFile(path.join(folder, "Dockerfile"), "FROM scratch\n")
    await mkdir(path.join(folder, "routines"))
    await writeFile(path.join(folder, "routines", "reddit.py"), "print('hi')\n")
  })

  afterEach(async () => {
    await rm(folder, { recursive: true, force: true })
  })

  /** The image file, loaded fresh, and the Docker error it knows. */
  async function load() {
    const { DockerRequestError } = await import("./docker")
    return { ...(await import("./image")), DockerRequestError }
  }

  it("names the image from its files, so any change names a new one", async () => {
    const { contextTag } = await load()
    const first = await contextTag(folder)
    expect(await contextTag(folder)).toBe(first)
    await writeFile(path.join(folder, "routines", "reddit.py"), "print('changed')\n")
    expect(await contextTag(folder)).not.toBe(first)
  })

  it("does nothing on a Mac, which uses the image built by hand", async () => {
    const { browserImage, ensureBrowserImage } = await load()
    await ensureBrowserImage({})
    expect(docker).not.toHaveBeenCalled()
    expect(await browserImage({})).toBe("promo-browser:latest")
    expect(await browserImage({ PROMO_BROWSER_IMAGE: "my-image:1" })).toBe("my-image:1")
  })

  it("builds a missing image once, sends jobs back meanwhile, and keeps it once built", async () => {
    const { BrowserImageNotReady, DockerRequestError, browserImage, contextTag, ensureBrowserImage, imageBuildingSince } =
      await load()
    const env = { PROMO_BROWSER_BUILD_CONTEXT: folder }
    const image = `content-browser:${await contextTag(folder)}`
    expect(await browserImage(env)).toBe(image)

    let built = false
    docker.mockImplementation(async (_connection, method, asked) => {
      if (method === "GET" && asked === `/images/${encodeURIComponent(image)}/json`) {
        if (built) return {}
        throw new DockerRequestError("GET", asked, 404, "no such image")
      }
      if (method === "GET" && asked === "/containers/content-browser-keeper/json") {
        throw new DockerRequestError("GET", asked, 404, "no such container")
      }
      return {}
    })

    await expect(ensureBrowserImage(env)).rejects.toBeInstanceOf(BrowserImageNotReady)
    await expect(ensureBrowserImage(env)).rejects.toBeInstanceOf(BrowserImageNotReady)
    expect(builds).toHaveLength(1)
    expect(builds[0].args).toEqual(expect.arrayContaining(["build", "--tag", image, folder]))
    expect(imageBuildingSince()).toBeInstanceOf(Date)

    built = true
    builds[0].finish()
    await vi.waitFor(() => expect(imageBuildingSince()).toBeNull())

    const keeper = docker.mock.calls.find(([, , asked]) => asked === "/containers/create?name=content-browser-keeper")
    expect(keeper?.[3]).toMatchObject({ Image: image, Entrypoint: ["sleep", "infinity"] })
    await expect(ensureBrowserImage(env)).resolves.toBeUndefined()
  })

  it("moves the keeper to a new image, which leaves the old one for the clean-up", async () => {
    const { contextTag, ensureBrowserImage } = await load()
    const image = `content-browser:${await contextTag(folder)}`
    docker.mockImplementation(async (_connection, method, asked) => {
      if (method === "GET" && asked === "/containers/content-browser-keeper/json") {
        return { Config: { Image: "content-browser:older" }, State: { Running: true } }
      }
      return {}
    })

    await ensureBrowserImage({ PROMO_BROWSER_BUILD_CONTEXT: folder })

    const asked = docker.mock.calls.map(([, method, each]) => `${method} ${each}`)
    expect(asked).toContain("DELETE /containers/content-browser-keeper?force=true")
    expect(asked).toContain("POST /containers/create?name=content-browser-keeper")
    expect(builds).toHaveLength(0)
    const created = docker.mock.calls.find(([, , each]) => each === "/containers/create?name=content-browser-keeper")
    expect(created?.[3]).toMatchObject({ Image: image })
  })

  it("leaves a keeper already running on the image alone", async () => {
    const { contextTag, ensureBrowserImage } = await load()
    const image = `content-browser:${await contextTag(folder)}`
    docker.mockImplementation(async (_connection, method, asked) =>
      method === "GET" && asked === "/containers/content-browser-keeper/json"
        ? { Config: { Image: image }, State: { Running: true } }
        : {}
    )

    await ensureBrowserImage({ PROMO_BROWSER_BUILD_CONTEXT: folder })

    expect(docker.mock.calls.map(([, method]) => method)).toEqual(["GET", "GET"])
  })

  it("after a failed build, fails jobs with the reason instead of building again at once", async () => {
    const { BrowserImageNotReady, DockerRequestError, ensureBrowserImage, imageBuildingSince } = await load()
    const env = { PROMO_BROWSER_BUILD_CONTEXT: folder }
    docker.mockImplementation(async (_connection, method, asked) => {
      if (method === "GET") throw new DockerRequestError("GET", asked, 404, "missing")
      return {}
    })

    await expect(ensureBrowserImage(env)).rejects.toBeInstanceOf(BrowserImageNotReady)
    builds[0].finish(new Error("pip could not reach PyPI"))
    await vi.waitFor(() => expect(imageBuildingSince()).toBeNull())

    await expect(ensureBrowserImage(env)).rejects.toThrow(/could not be built on the server \(pip could not reach PyPI\)/)
    expect(builds).toHaveLength(1)
  })
})
