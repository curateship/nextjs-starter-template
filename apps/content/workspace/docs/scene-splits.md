# Split at scene changes

A video clip's right-click menu has **Split at scene changes**. It finds
where the clip's footage cuts from one shot to another and splits the clip
there, so a long recording of many shots becomes one clip per shot without
finding each cut by hand.

## What it does

1. Right-click a video clip on the timeline and pick **Split at scene
   changes**. It shows on video clips of a library file that play once (a
   looped clip has no single place for a cut), and not in read-only views.
2. While the footage is read, the clip says "Finding scene changes" with a
   spinner, and the menu row says the same.
3. The clip is cut at every scene change in one step: one **Undo** puts it
   back whole. The first piece keeps the clip's fades in, the last its fades
   out, as with any split.
4. Nothing found, the clip changed while it was read, or the read failed
   each show a red note saying which.

## How cuts are found

- ffmpeg scores how different each frame is from the one before, from 0 to
  1. A frame scoring over **0.3** is a cut. Hard cuts score far above it; a
  pan or a person walking stays under.
- Only the part of the file the clip plays is read, from its trim start.
- It reads the smooth copy when there is one, the original otherwise, with
  the picture shrunk to 160 wide, which is enough to tell shots apart.
- No piece is shorter than **1 second**: a cut that close to the last one,
  or to either end of the clip, is left out. One press makes at most **200**
  cuts.
- A clip played faster or slower is cut at the same moments of footage.
- One read at a time for each person, and at most two hours of footage.

## What it gets wrong

- **Fades and dissolves** change a little on every frame, so they may not be
  found.
- **A flash, a strobe or a very fast move** can be found where there is no
  cut.

## Where it lives

- The sums (reading ffmpeg's times, where the cuts land):
  `src/lib/video/scene-splits.ts`.
- The read: `src/server/video/scene-splits.ts`, through
  `src/lib/api/video/scene-splits.ts`. Sent the clip as it is on screen, so
  an unsaved trim is read as it is. A guest sent from Project reads their
  project's files.
- The press, the "Finding scene changes" line and the cut:
  `src/components/video-editor/scene-splits.ts`, the row in
  `ClipContextMenu` (`remake-clips.tsx`), and `SPLIT_CLIP_AT_MANY` in
  `editor-store.ts`, which shares its cut with the playhead split.
