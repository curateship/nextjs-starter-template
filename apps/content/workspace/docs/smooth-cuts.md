# Smooth cuts

Every cut between two pieces of footage plays smoothly in the preview and the
export, with nothing set by hand (`src/lib/video/smooth-cuts.ts`). Tyler, 8
Dec 2026: "On their own", with a switch in Settings to turn it off.

At each place two footage clips meet on a lane:

- **The sound** fades out over the last 0.04 seconds of the first clip and in
  over the first 0.04 seconds of the next, which takes away the click.
- **The picture** crossfades over 0.2 seconds, drawn from the footage just
  before the second clip, so the jump looks softer.

## What it leaves alone

- **A fade or transition set by hand** wins. Smoothing only fills in what is
  not set ([clip-fades.md](clip-fades.md)).
- **A clip with less than 0.1 seconds of footage before it** gets the sound
  fade only, because a crossfade needs that footage. A crossfade shorter than
  0.2 seconds uses what there is.
- **Gaps, the music lane, the ads lanes, locked lanes, Clip preview clips and
  anything that is not footage.**
- **The saved timeline.** Smoothing is worked out each time the video plays or
  exports, so turning the switch off takes it all away, and the inspector shows
  only the fades set by hand.

The crossfades open the same files a little earlier. The export counts each
clip's crossfade when it decides how many videos one part may open, so a long
walk may export in one more part ([export-in-parts.md](export-in-parts.md)).
A single frame (a thumbnail from the timeline) and the Blur-follow stills are
drawn without smoothing, so a frame right on a cut shows one clip, not the blend.

## The switch

Settings → App settings → YouTube → **Walk editing** → **Smooth every cut**,
on to start with, saved as it is pressed (`video_settings.walk_edit`,
drizzle/0297). It is one setting for every video.
