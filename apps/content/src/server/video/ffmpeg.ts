import { spawn } from "node:child_process"

/**
 * Running ffmpeg, in one place.
 *
 * The exporter and the caption transcriber both need it, and both need the
 * same two things back: the tail of what ffmpeg said (the loudness pass reads
 * its measurement out of that, and the log keeps it when something goes
 * wrong), and one sentence a person can act on when the program simply is not
 * installed.
 */

export const FFMPEG_MISSING_MESSAGE = "ffmpeg is not installed on this server"

/**
 * How long one run may take before it is given up on, unless the caller says
 * otherwise. A file being written down is at most thirty minutes of sound,
 * and pulling that out as a small WAV takes seconds. Only an export can run
 * longer, and it passes its own limit.
 */
export const FFMPEG_TIMEOUT_MS = 10 * 60_000

/**
 * What a run stopped at its time limit fails with, in place of the caller's
 * own message, so a person can tell a slow server from a broken file.
 */
export const FFMPEG_TIMED_OUT_MESSAGE =
  "It took longer than its time limit on the server and was stopped. Try again, and if it stops again, export a shorter part."

/**
 * Asks ffmpeg to print how far it has got, as `key=value` lines on its
 * output, instead of its usual status line.
 */
export const FFMPEG_PROGRESS_ARGS = ["-progress", "pipe:1", "-nostats"]

/**
 * The seconds of video done, from one `-progress` line: `out_time_us`, or
 * `out_time_ms`, which ffmpeg also counts in microseconds. Null for any other
 * line, and for the "N/A" ffmpeg prints before the first frame.
 */
export function progressSeconds(line: string): number | null {
  const match = /^out_time_(?:us|ms)=(\d+)\s*$/.exec(line)
  return match ? Number(match[1]) / 1_000_000 : null
}

/**
 * `signal` stops the run partway. ffmpeg is killed outright, since whatever it
 * was writing is about to be thrown away, and the promise only settles once
 * the process has really gone. That order matters: the caller deletes the
 * scratch folder next, and a process still writing into it would put files
 * back.
 *
 * `onProgressSeconds` hears how many seconds of the output are made, about
 * twice a second, from ffmpeg's `-progress` lines on its output.
 */
export async function runFfmpeg(
  args: string[],
  failureMessage: string,
  signal?: AbortSignal,
  timeoutMs: number = FFMPEG_TIMEOUT_MS,
  onProgressSeconds?: (seconds: number) => void
): Promise<string> {
  signal?.throwIfAborted()
  const startedAt = Date.now()
  return new Promise<string>((resolve, reject) => {
    const progressArgs = onProgressSeconds ? FFMPEG_PROGRESS_ARGS : []
    const child = spawn("ffmpeg", ["-y", ...progressArgs, ...args], {
      timeout: timeoutMs,
      signal,
      killSignal: "SIGKILL",
    })
    if (onProgressSeconds) {
      // Each finished line is read and dropped; only the unfinished last one is kept.
      let pending = ""
      child.stdout.on("data", (chunk) => {
        const lines = (pending + chunk).split("\n")
        pending = lines.pop() ?? ""
        for (const line of lines) {
          const seconds = progressSeconds(line)
          if (seconds !== null) onProgressSeconds(seconds)
        }
      })
    }
    let stderr = ""
    child.stderr.on("data", (chunk) => {
      stderr = (stderr + chunk).slice(-4000)
    })
    child.on("error", (error: NodeJS.ErrnoException) => {
      // Being stopped is reported from "close", once the process has exited.
      if (signal?.aborted) return
      reject(
        new Error(
          error.code === "ENOENT" ? FFMPEG_MISSING_MESSAGE : failureMessage
        )
      )
    })
    child.on("close", (code, killedBy) => {
      if (signal?.aborted) {
        reject(signal.reason)
      } else if (code === 0) {
        resolve(stderr)
      } else if (killedBy === "SIGKILL" && Date.now() - startedAt >= timeoutMs) {
        // Killed once its time was up: the limit, not the system running out
        // of memory, which kills it outright too. A stop goes through `signal`.
        console.error(
          `ffmpeg ran past its ${Math.round(timeoutMs / 60_000)}-minute limit and was stopped. It said:`,
          stderr
        )
        reject(new Error(FFMPEG_TIMED_OUT_MESSAGE))
      } else {
        console.error("ffmpeg said:", stderr)
        reject(new Error(failureMessage))
      }
    })
  })
}
