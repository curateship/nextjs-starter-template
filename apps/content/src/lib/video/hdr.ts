/**
 * HDR phone footage (`workspace/docs/hdr-footage.md`; Features task Part 11):
 * telling it apart and turning it into normal colour.
 *
 * Phones film HDR in three ways. An iPhone's Dolby Vision carries an HLG
 * picture underneath, so it converts as HLG. Android films HDR10, whose
 * picture is PQ, or HLG. A Dolby Vision file with neither underneath (profile
 * 5, rare on phones) cannot be converted here and is shown as it is.
 *
 * Left alone, HDR footage looks grey and washed out in the editor and in
 * exports, because both draw normal colour (BT.709). The conversion maps the
 * bright HDR range down with the `hable` curve, which keeps highlights from
 * clipping, and needs FFmpeg's `zscale` filter.
 */

/** What is kept for a video (`video_media_proxies.hdr`, drizzle/0282). */
export type HdrKind = "hlg" | "pq" | "dolby-vision-hlg" | "dolby-vision-pq" | "dolby-vision"

/** The HDR picture's own curve, as FFmpeg names it. */
export type HdrTransfer = "arib-std-b67" | "smpte2084"

export const HDR_KINDS: readonly HdrKind[] = ["hlg", "pq", "dolby-vision-hlg", "dolby-vision-pq", "dolby-vision"]

/** What ffprobe says about the first video stream, as much of it as matters here. */
export type ProbedVideoStream = {
  color_transfer?: string
  side_data_list?: { side_data_type?: string }[]
}

/** The HDR kind of a probed stream, or null when it is normal colour. */
export function hdrKindOf(stream: ProbedVideoStream | undefined): HdrKind | null {
  if (!stream) return null
  const transfer = stream.color_transfer === "arib-std-b67" ? "hlg" : stream.color_transfer === "smpte2084" ? "pq" : null
  const dolby = (stream.side_data_list ?? []).some((side) => /dovi/i.test(side.side_data_type ?? ""))
  if (dolby) return transfer ? `dolby-vision-${transfer}` : "dolby-vision"
  return transfer
}

/** The curve to convert from, or null when this kind cannot be converted. */
export function hdrTransfer(kind: string | null | undefined): HdrTransfer | null {
  if (kind === "hlg" || kind === "dolby-vision-hlg") return "arib-std-b67"
  if (kind === "pq" || kind === "dolby-vision-pq") return "smpte2084"
  return null
}

/**
 * The FFmpeg filters that turn HDR into normal colour, ending in 8-bit
 * 4:2:0 as every copy and export is. Into linear light at 100 nits, to
 * BT.709's colours, the `hable` curve, then BT.709's own curve.
 */
export function toneMapFilter(transfer: HdrTransfer): string {
  return [
    `zscale=tin=${transfer}:min=bt2020nc:pin=bt2020:rin=tv:t=linear:npl=100`,
    "format=gbrpf32le",
    "zscale=p=bt709",
    "tonemap=tonemap=hable:desat=0",
    "zscale=t=bt709:m=bt709:r=tv",
    "format=yuv420p",
  ].join(",")
}

/** Written on a converted copy, so players read it as normal colour. */
export const SDR_COLOUR_TAGS = ["-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709"] as const

/** The words under a video's tile: its size line gains "HDR", and this when it was left as it is. */
export function hdrNote(kind: string | null | undefined, converted: boolean): string | null {
  if (!kind) return null
  if (converted) return null
  // Short: a tile can be under 70 pixels wide.
  return hdrTransfer(kind) ? "Colours not converted, may look washed out" : "Dolby Vision kind not converted, may look washed out"
}
