import { spawnSync } from "node:child_process"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterAll, describe, expect, it } from "vitest"

import { probeHdr } from "@/server/video/hdr"

/** A second of test picture, tagged with the given colour curve as a phone would. */
function clip(dir: string, name: string, transfer: string | null) {
  const file = path.join(dir, name)
  // x264 writes the curve into the picture only through its own settings.
  const tags = transfer ? ["-x264-params", `colorprim=bt2020:transfer=${transfer}:colormatrix=bt2020nc`] : []
  const made = spawnSync("ffmpeg", ["-y", "-v", "error", "-f", "lavfi", "-i", "testsrc2=s=320x240:d=1", "-c:v", "libx264", ...tags, "-pix_fmt", "yuv420p", file])
  if (made.status !== 0) throw new Error(made.stderr.toString())
  return file
}

describe("reading a file's HDR (Features task Part 11)", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "hdr-test-"))
  afterAll(() => rmSync(dir, { recursive: true, force: true }))

  it("reads HLG and PQ from the file's own tags, and normal colour as none", async () => {
    expect(await probeHdr(clip(dir, "hlg.mp4", "arib-std-b67"))).toBe("hlg")
    expect(await probeHdr(clip(dir, "pq.mp4", "smpte2084"))).toBe("pq")
    expect(await probeHdr(clip(dir, "plain.mp4", null))).toBeNull()
    expect(await probeHdr(path.join(dir, "missing.mp4"))).toBeNull()
  })
})
