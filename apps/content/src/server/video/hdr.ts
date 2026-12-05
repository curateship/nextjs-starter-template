import { spawn } from "node:child_process"

import { hdrKindOf, hdrTransfer, toneMapFilter, type HdrKind, type ProbedVideoStream } from "@/lib/video/hdr"

/**
 * HDR footage on this server (`workspace/docs/hdr-footage.md`; Features task
 * Part 11): reading a file's colour, and whether this server's FFmpeg can
 * convert it. The worker image's FFmpeg has `zscale`; Homebrew's on a Mac
 * does not, and there every copy is made as it always was.
 */

function run(command: string, args: string[], timeoutMs: number) {
  return new Promise<string>((resolve, reject) => {
    const child = spawn(command, args, { timeout: timeoutMs, killSignal: "SIGKILL" })
    let stdout = ""
    child.stdout.on("data", (chunk) => {
      stdout += chunk
    })
    child.on("error", reject)
    child.on("close", (code) => (code === 0 ? resolve(stdout) : reject(new Error(`${command} exited with ${code}`))))
  })
}

let zscaleAnswer: Promise<boolean> | null = null

/** Whether this server's FFmpeg has `zscale`. Asked once per process. */
export function hasZscale(): Promise<boolean> {
  zscaleAnswer ??= run("ffmpeg", ["-hide_banner", "-filters"], 30_000)
    .then((filters) => /\bzscale\b/.test(filters))
    .catch(() => false)
  return zscaleAnswer
}

/** For tests: ask again. */
export function forgetZscaleAnswer() {
  zscaleAnswer = null
}

/** A file on this server's disk: its HDR kind, or null for normal colour or a file ffprobe cannot read. */
export async function probeHdr(path: string): Promise<HdrKind | null> {
  try {
    const output = await run(
      "ffprobe",
      [
        "-v", "error",
        "-select_streams", "v:0",
        "-show_entries", "stream=color_transfer:stream_side_data=side_data_type",
        "-of", "json",
        path,
      ],
      60_000
    )
    return hdrKindOf((JSON.parse(output) as { streams?: ProbedVideoStream[] }).streams?.[0])
  } catch {
    return null
  }
}

/**
 * The filters that convert this kind, or null when it needs none, cannot be
 * converted, or this server's FFmpeg has no `zscale`.
 */
export async function toneMapFor(kind: string | null | undefined): Promise<string | null> {
  const transfer = hdrTransfer(kind)
  if (!transfer || !(await hasZscale())) return null
  return toneMapFilter(transfer)
}
