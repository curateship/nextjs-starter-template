# HDR phone footage

Phones film in HDR unless told not to, and HDR footage drawn as normal colour
looks grey and washed out. Content notices HDR when a video is got ready and
turns it into normal colour wherever the app draws it (Features task Part 11,
`workspace/tasks/Features/01-content-features.md`; part 18 of the big files
task). Tyler films on both iPhone and Android.

## What counts as HDR

Read from the original's own colour tags by the smooth copy's job
(`probeHdr` in `src/server/video/hdr.ts`, the rules in `src/lib/video/hdr.ts`):

- **iPhone: Dolby Vision**, which carries an HLG picture underneath. Kept as
  `dolby-vision-hlg` and converted as HLG.
- **Android: HDR10** (kept as `pq`) **or HLG** (`hlg`).
- **Dolby Vision with nothing underneath** (profile 5, rare on phones) is kept
  as `dolby-vision` and cannot be converted; it is shown as it is.
- Anything else is normal colour, as before.

Kept in `video_media_proxies.hdr`, with `hdr_converted` saying whether the
copies were converted (`drizzle/0282`). A video got ready before this was
built is not read again, so its `hdr` stays empty.

## Where it is converted

The same FFmpeg filters everywhere (`toneMapFilter`): into linear light, to
normal colour's range of colours, the `hable` curve so bright skies and
lamps roll off instead of clipping, then normal colour's own curve, ending in
8-bit as every copy is. The result is tagged as normal colour.

- **The rough and smooth copies**, after shrinking, so the conversion works on
  360 or 720 lines and not 4K. The editor plays these, so it shows the
  converted colour.
- **The steadied copy**, which is made from the original.
- **The frames along a clip**, when they are read from the original because
  there is no smooth copy yet.
- **Exports and saved frames that read the original** (Best and Good, or a
  Small export with no smooth copy yet): the conversion goes on first, before
  fit, looks and colour sliders (`openRenderSource` gives it as `toneMap`). A
  Small export reading the smooth copy needs none.

Not converted: lip sync and intros and outros, which hand the original on as
it is.

## A server without `zscale`

The conversion needs FFmpeg's `zscale` filter. The worker image's FFmpeg
(Alpine's package, 8.1.3 on 4 Dec 2026) has it; Homebrew's FFmpeg on a Mac
does not. Asked once per process (`hasZscale`). Without it every copy and
export is made as it always was, `hdr_converted` stays false, and the tile
says so.

## On screen

The Media panel's size line under a video's tile ends in "· HDR". When the
colours were left as they are, a line under it says "Colours not converted,
may look washed out", or for Dolby Vision with nothing underneath, "Dolby
Vision kind not converted, may look washed out". Short, because a tile can be
under 70 pixels wide.

## What is proven

- The detection reads HLG, PQ and normal colour from real files
  (`src/server/video/hdr.test.ts`).
- The filters ran inside the Content worker image on 4 Dec 2026 on an HLG and
  a PQ test picture: both came out 8-bit, tagged as normal colour, with clean
  colour bars and a full grey ramp.
- **Not proven on real phone footage.** The test pictures were normal colour
  tagged as HDR, so whether an iPhone's or a Pixel's clip looks the same in
  the editor as on the phone is still to be seen on the live server.
