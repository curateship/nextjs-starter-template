/**
 * The social browser, as its own program.
 *
 * One program for every network, not one each. A job names the network it
 * belongs to, and the browser container's routines are keyed the same way, so
 * Instagram's jobs ride this loop the day they exist.
 *
 * **Why it is not on the shell's ticker.** A search through a real browser
 * takes tens of seconds: the page has to load, Reddit's JavaScript challenge
 * has to be solved, and the reply list has to come back. The shell's one
 * background pass fires every fifteen seconds and runs every app's jobs in
 * turn, so putting a browser search on it would hold up everything else in the
 * app for a minute at a time.
 *
 * So the slow work lives here and the two talk through `promo_jobs`. The
 * screen writes a row and returns; this claims it and does the work. The
 * shell's ticker keeps only the quick jobs that ask Docker and need no key:
 * sweeping proxy health, shutting down a browser nobody has used for an hour,
 * marking a dead one, and removing containers nothing claims.
 *
 * **The only program that opens, drives or closes a browser.** Opening one
 * hands this process the command key, kept in its memory and nowhere else.
 * When the site opened browsers too, each program closed the other's as one
 * it held no key for, so signing in from Settings and then pressing Search
 * closed the browser that had just been signed in. Now a dashboard writes an
 * `open`, `close` or `check` job and reads the rows this writes.
 *
 * **Several profiles at once.** Jobs for one profile run one at a time and
 * in order, because a browser has one page and one driver. Jobs for different
 * profiles run side by side, one lane each, up to the limit on open browsers
 * set in Settings, so a two-minute comment on one profile no longer holds up a
 * search on another. The claim itself skips a profile with a job running (see
 * `claimNextJob`), so this only decides how many to run at once.
 *
 * **Phones have lanes of their own.** A job for an account on a phone waits
 * on the phone's rack, not on a browser, so it never takes a browser's place.
 * Phone lanes take only phone jobs, one phone at a time each, up to the
 * number of phones allowed to work at once in Settings → Phones.
 *
 * **Two copies are safe.** A job is claimed under a lock every copy shares,
 * so two copies cannot both start work on one profile. What is *not* safe
 * twice is the browser itself, and that is held to one by a unique index on
 * the browser profile rather than by hoping only one of these is running.
 *
 * **On the live server** it is Content Browser, a Coolify app of its own on
 * server1 (`docker/program/Dockerfile`), and three things more run here
 * (`src/server/browser/placement.ts`): it serves each browser's window under
 * Content's own address (`src/server/browser/window-gateway.ts`), it builds
 * the browser image and keeps it on the machine (`src/server/browser/image.ts`),
 * and it does the Docker housekeeping the Mac leaves to the site's ticker,
 * because Content Web has no Docker there.
 *
 * Start it with `npm run social:browser`, built by `npm run build:social-browser`.
 */

import { randomUUID } from "node:crypto"

import type { Server } from "node:http"

import { BrowserImageNotReady, ensureBrowserImage, imageBuildingSince, onImageBuild } from "@/server/browser/image"
import { assertPlacementComplete, browserPlacement } from "@/server/browser/placement"
import { removeOrphanVolumes } from "@/server/browser/session"
import { readBrowserSettings } from "@/server/browser/settings"
import { createWindowGateway } from "@/server/browser/window-gateway"
import { readPhoneSettings } from "@/server/phones/settings"
import type { JobPool } from "@/server/social/jobs"
import {
  checkInBrowserProgram,
  checkOutBrowserProgram,
  forgetOldBrowserPrograms,
} from "@/server/social/browser-program"
import { runOneJob } from "@/server/social/runner"
import { reapBrowsers } from "@/server/social/upkeep"

/**
 * How long a lane waits when there was nothing to do.
 *
 * Measured from the end of a turn, not the start, so a slow browser delays the
 * next look instead of stacking turns on top of each other. After a job is
 * done the next look is immediate, because a person who pressed Search twice
 * should not wait five seconds between them.
 */
const IDLE_GAP_MS = 5_000

/**
 * How often the number of lanes is matched to the limit in Settings, so a
 * raised limit is used within this long without a restart.
 */
const SETTINGS_GAP_MS = 15_000

/** This process's name on every claim it makes, for the whole run. */
const claimToken = randomUUID()

/** Where the window is served on the live server, inside the container. */
const WINDOW_PORT = Number.parseInt(process.env.PROMO_BROWSER_WINDOW_PORT ?? "3000", 10)

const placement = browserPlacement()
const onServer = placement.where === "network"
let gateway: Server | null = null

let stopping = false
/** How many lanes each pool may run, from Settings. */
const wanted: Record<JobPool, number> = { browser: 1, phone: 1 }
let settingsTimer: ReturnType<typeof setTimeout> | null = null

/** Running lanes by pool and number, each a promise that settles when it ends. */
const lanes = new Map<string, Promise<void>>()

/** Wakes every lane waiting out an idle gap, so a stop is not held up by one. */
const wakers = new Set<() => void>()

function pause(ms: number): Promise<void> {
  return new Promise((resolve) => {
    const wake = () => {
      clearTimeout(timer)
      wakers.delete(wake)
      resolve()
    }
    const timer = setTimeout(wake, ms)
    wakers.add(wake)
  })
}

/** One job: claim, run, log. Returns whether there was one. */
async function turn(pool: JobPool): Promise<boolean> {
  try {
    const result = await runOneJob(claimToken, undefined, pool)
    if (result.did === "nothing") return false
    if (result.did === "put back") {
      console.log(`Put ${result.kind} job ${result.jobId} back untried: ${result.why}`)
    } else if (result.ok) {
      console.log(`Finished ${result.kind} job ${result.jobId}`)
    } else {
      // The job row already carries this message and the screen shows it.
      // Logging it too is what makes a failure findable after the fact.
      console.error(`Failed ${result.kind} job ${result.jobId}: ${result.error}`)
    }
    return true
  } catch (error) {
    // Nothing inside `runOneJob` is supposed to reach here: it records its
    // own failures. If something does, the lane still has to survive it, or
    // one bad job stops the browser for good.
    console.error("A browser turn threw", error)
    return true
  }
}

/**
 * One lane: straight on to the next job while there is work, then back to
 * waiting. A lane numbered past a lowered limit ends after its job, so a
 * lower limit never stops work part-way.
 */
async function lane(pool: JobPool, index: number): Promise<void> {
  while (!stopping && index < wanted[pool]) {
    const didWork = await turn(pool)
    if (!didWork && !stopping) await pause(IDLE_GAP_MS)
  }
  lanes.delete(`${pool}:${index}`)
}

/**
 * Reads the limit and starts any lane it now allows. Also checks in, so the
 * Jobs dashboard can tell the program is running: a check-in older than
 * two minutes reads as stopped.
 */
async function matchLanes(): Promise<void> {
  try {
    wanted.browser = (await readBrowserSettings()).maxOpen
    wanted.phone = (await readPhoneSettings()).maxWorking
  } catch (error) {
    // Keeps the lanes it has; the next look tries again.
    console.error("Could not read the browser or phone settings", error)
  }
  try {
    await checkInBrowserProgram(claimToken, wanted.browser, imageBuildingSince())
  } catch (error) {
    // Only the Jobs dashboard's line is wrong while this fails; the work goes on.
    console.error("Could not check in", error)
  }
  if (onServer) await keepServerTidy()
  for (const pool of ["browser", "phone"] as const) {
    for (let index = 0; index < wanted[pool] && !stopping; index += 1) {
      const key = `${pool}:${index}`
      if (!lanes.has(key)) lanes.set(key, lane(pool, index))
    }
  }
  if (!stopping) settingsTimer = setTimeout(() => void forgetOldBrowserPrograms()
  .catch((error: unknown) => console.error("Could not clear old check-ins", error))
  .finally(() => void matchLanes()), SETTINGS_GAP_MS)
}

/**
 * The live server's Docker housekeeping, every fifteen seconds: idle browsers
 * closed, dead ones marked, leftover containers removed, the cookie volumes of
 * deleted profiles removed, and the image's keeper checked. On a Mac the
 * site's ticker does the first three.
 */
async function keepServerTidy(): Promise<void> {
  try {
    await reapBrowsers()
    const volumes = await removeOrphanVolumes()
    if (volumes) console.log(`Removed the cookies of ${volumes} deleted profile(s)`)
  } catch (error) {
    console.error("The browser housekeeping failed this pass", error)
  }
  try {
    await ensureBrowserImage()
  } catch (error) {
    if (!(error instanceof BrowserImageNotReady)) console.error("Could not check the browser image", error)
  }
}

/**
 * Stop taking new work and let every job in flight finish.
 *
 * A job claimed but not finished when this goes follows the same stale-claim
 * rule as a container that was killed outright: it is handed back after ten
 * minutes, and given up after three goes. A comment is never handed back.
 */
async function shutdown(signal: string): Promise<void> {
  if (stopping) return
  stopping = true
  console.log(`Social browser stopping on ${signal}, waiting for ${lanes.size} lanes`)

  if (settingsTimer) clearTimeout(settingsTimer)
  gateway?.close()
  for (const wake of [...wakers]) wake()
  await Promise.allSettled([...lanes.values()])
  await checkOutBrowserProgram(claimToken).catch((error: unknown) => console.error("Could not check out", error))

  console.log("Social browser stopped")
  process.exit(0)
}

process.on("SIGTERM", () => void shutdown("SIGTERM"))
process.on("SIGINT", () => void shutdown("SIGINT"))

if (onServer) {
  // A server copy with half its settings would open browsers nobody can see.
  try {
    assertPlacementComplete(placement)
  } catch (error) {
    console.error(error instanceof Error ? error.message : error)
    process.exit(1)
  }
  // The window says the browser is being built as soon as a build starts,
  // not at the next check-in.
  onImageBuild((since) => {
    void checkInBrowserProgram(claimToken, wanted.browser, since).catch((error: unknown) =>
      console.error("Could not check in", error)
    )
  })
  gateway = createWindowGateway()
  gateway.listen(WINDOW_PORT, () => {
    console.log(`Serving the browser windows on port ${WINDOW_PORT}, on the Docker network ${placement.network}`)
  })
}

console.log(
  `Social browser started as ${claimToken}, one lane per open browser and per working phone the limits allow, each looking every ${
    IDLE_GAP_MS / 1000
  }s when idle`
)
void matchLanes()
