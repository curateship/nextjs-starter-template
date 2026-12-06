#!/usr/bin/env node
/**
 * Measures how big an export comes out against the smooth copy of the same
 * footage, for the Export window's size guess (workspace/docs/export-size-estimate.md)
 * and the 4K row's settings (workspace/docs/4k-export.md).
 *
 * For each video and start second given, it cuts a stretch out of the
 * original, makes the smooth copy of it with the media worker's own ffmpeg
 * settings, then makes it at every export quality with the renderer's own
 * settings, at 30 and at 60 frames a second. Small is made from the smooth
 * copy, as the renderer makes it. It prints each file's size, its size over
 * the smooth copy's, and how long it took to make.
 *
 *   node scripts/measure-export-sizes.mjs [--seconds 20] [--crf4k 18,20,22|none] [--vmaf] <url-or-file>@<start> ...
 *
 * --crf4k lists the 4K squeezes to try; the default is the renderer's 20.
 *
 * --vmaf also scores each 4K file against the original at 4K (0 to 100,
 * higher is closer), which is how the 4K row's squeeze was picked. Files are
 * written to a fresh folder under the system's temp folder and kept.
 */
import { execFileSync, spawnSync } from "node:child_process"
import { mkdtempSync, statSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

const args = process.argv.slice(2)
const option = (name, fallback) => {
  const at = args.indexOf(name)
  if (at === -1) return fallback
  const [value] = args.splice(at, 2).slice(1)
  return value
}
const seconds = Number(option("--seconds", "20"))
// "none" leaves 4K out, for a quicker run of the other three.
const crf4kOption = option("--crf4k", "20")
const crf4k = crf4kOption === "none" ? [] : crf4kOption.split(",").map(Number)
const vmafAt = args.indexOf("--vmaf")
const vmaf = vmafAt !== -1
if (vmaf) args.splice(vmafAt, 1)
if (!args.length) {
  console.error("Give at least one <url-or-file>@<start second>.")
  process.exit(1)
}

const dir = mkdtempSync(join(tmpdir(), "export-sizes-"))
const ffmpeg = (list) => execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...list], { stdio: ["ignore", "ignore", "pipe"] })
const size = (file) => statSync(file).size
const timed = (run) => {
  const started = Date.now()
  run()
  return (Date.now() - started) / 1000
}

// The media worker's smooth copy (buildProxy in src/server/video/media-workers.ts).
const SMOOTH_COPY = [
  "-vf", "scale=-2:trunc(min(720\\,ih)/2)*2",
  "-c:v", "libx264", "-preset", "veryfast", "-crf", "26", "-pix_fmt", "yuv420p",
  "-g", "30", "-keyint_min", "1", "-sc_threshold", "0", "-force_key_frames", "expr:gte(t,n_forced*1)",
  "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart",
]

// The renderer's qualities (QUALITY_PRESETS and RENDER_SIZES in
// src/server/video/render.ts), wide: frame size, squeeze, and whether it
// reads the smooth copy.
const QUALITIES = [
  ...crf4k.map((crf) => ({ id: `4k crf ${crf}`, width: 3840, height: 2160, crf, fromCopy: false, fourK: true })),
  { id: "best", width: 1920, height: 1080, crf: 18, fromCopy: false },
  { id: "good", width: 1280, height: 720, crf: 22, fromCopy: false },
  { id: "small", width: 854, height: 480, crf: 28, fromCopy: true },
]

const rows = []
for (const spec of args) {
  const at = spec.lastIndexOf("@")
  const source = spec.slice(0, at)
  const start = Number(spec.slice(at + 1))
  const original = join(dir, `${rows.length}-original.mp4`)
  try {
    ffmpeg(["-ss", String(start), "-i", source, "-t", String(seconds), "-map", "0:v:0", "-map", "0:a?", "-c", "copy", original])
    if (size(original) < 1024) throw new Error("the cut came out empty")
  } catch (error) {
    // A read from the bucket can drop; the stretch is left out and said so.
    console.log(JSON.stringify({ source: source.split("/").pop(), start, failed: String(error.message ?? error).split("\n")[0] }))
    continue
  }
  const copy = join(dir, `${rows.length}-copy.mp4`)
  const copyTime = timed(() => ffmpeg(["-i", original, ...SMOOTH_COPY, copy]))
  const copyBytes = size(copy)
  const row = { source: source.split("/").pop(), start, copyMbit: (copyBytes * 8) / seconds / 1e6, copyTime, out: [] }
  for (const quality of QUALITIES) {
    for (const fps of [30, 60]) {
      const file = join(dir, `${rows.length}-${quality.id.replace(/ /g, "")}-${fps}.mp4`)
      const time = timed(() =>
        ffmpeg([
          "-i", quality.fromCopy ? copy : original,
          "-vf", `scale=${quality.width}:${quality.height}`,
          "-c:v", "libx264", "-preset", "veryfast", "-crf", String(quality.crf), "-pix_fmt", "yuv420p",
          "-r", String(fps), "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", file,
        ])
      )
      const bytes = size(file)
      let score = null
      if (vmaf && quality.fourK && fps === 60) {
        // VMAF prints its score on ffmpeg's own log. The original is timed
        // the same way as the export (fps=60), so frame meets frame.
        const log = spawnSync("ffmpeg", [
          "-hide_banner", "-i", file, "-i", original,
          "-lavfi", "[0:v]setpts=PTS-STARTPTS[a];[1:v]fps=60,scale=3840:2160,format=yuv420p,setpts=PTS-STARTPTS[b];[a][b]libvmaf=n_subsample=6",
          "-f", "null", "-",
        ]).stderr.toString()
        score = Number(/VMAF score: ([\d.]+)/.exec(log)?.[1] ?? NaN)
      }
      row.out.push({ quality: quality.id, fps, mbit: (bytes * 8) / seconds / 1e6, overCopy: bytes / copyBytes, time, score })
    }
  }
  rows.push(row)
  console.log(JSON.stringify(row))
}
console.log(`Files kept in ${dir}`)
