# Frame rate

A video is exported at 30 or 60 frames a second, and its footage decides
which. Any clip filmed at 60 makes the whole video 60. Otherwise it is 30.
Tyler, 3 Dec 2026: "Shouldnt this be set within the timeline itself or the
format the video is recorded rather than export?", then "what about if a clip
is at 60frame and another at 30?". The export window had its own choice of 30
or 60 until then, and no longer does.

## Where it is set

- **The Frame rate card.** In the editor's right-hand panel, with no clip
  picked, the "Frame rate" card under "Video" (called "This video" until 7 Dec 2026) has a dropdown: "Match the
  footage", "30 frames a second" and "60 frames a second". "Match the
  footage" is where every video starts. It is a dropdown because three tabs
  could not shrink to the panel at its narrowest and pushed it past the edge
  of the screen.
- **The line under the dropdown says what the pick does.** With "Match the
  footage" it reads "60 frames a second, because a clip was filmed at 60.", or "30
  frames a second. No clip was filmed at 60.", or "30 frames a second for now.
  A clip is still being read." Picking 30 over footage shot at 60 warns "A
  clip filmed at 60 loses every other frame." Picking 60 when nothing was shot
  at 60 says it looks the same and takes longer to export. A pick the footage
  agrees with reads "The same as the footage."
- **The pick is kept on the video's timeline,** as `frameRate`, the way the
  shape is. Leaving it out means "Match the footage", so every timeline saved
  before 3 Dec 2026 follows its footage. It is not part of Undo, the same as
  the shape.
- **The Export popover exports at it** and has no frame rate of its own to
  pick. Tyler had its grey explanation lines taken off on 3 Dec 2026
  ("remove labels"), so the rate is shown only in the Frame rate card.
- **A language copy's export follows the same rule** on the server
  (`timelineFrameRate` in `src/server/video/footage.ts`). A carousel video is
  still made at 30.

The editor's "This video" card had a "30 fps" row until 29 Oct 2026, when
Tyler had it taken off because it said 30 whatever was picked on export. The
Frame rate card reads the same rate the export uses, so the two cannot
disagree.

## The rule

`footageFrameRate` in `src/lib/video/footage-frame-rate.ts` is the one rule,
used by the card, the Export popover and the server.

- **Over 40 frames a second counts as 60.** Phones and screen recorders film
  at an uneven rate. A screen recording on this Mac averaged 54.9 a second and
  a course recording 44.75. Europe's 50 counts as 60 too.
- **Only video clips count.** Pictures, words, shapes and sound have no frame
  rate of their own.
- **A clip not read yet counts as 30,** and the card says a clip is still
  being read. A file whose rate could not be read counts as 30 for good.
- **The whole file is one rate.** A video file plays at one steady rate, so a
  mix of 30 and 60 clips is made at 60. The clips shot at 30 show each frame
  twice and look exactly as they did at 30.

## How each file's rate is read

- **When its smooth copy is made.** The worker already has the original on
  its disk for the smooth copy, and reads its rate with ffprobe there. It is
  kept in `video_media_proxies.frame_rate`, beside the copy's length in
  `duration_ms` (`drizzle/0273_content_media_frame_rate.sql`).
- **The average rate, not the "real" one.** ffprobe's `r_frame_rate` says
  90000 or 120 for an uneven phone clip. `avg_frame_rate` is the frames over
  the length, which is what the clip really shows.
- **Older smooth copies are read once.** A copy made before 3 Dec 2026 has no
  rate, so the worker reads five a tick: only the first 16 MB of the copy,
  never the original. The copy is saved with its index first, and keeps the
  original's rate. An hour at 60 frames a second had a 4.3 MB index, so 16 MB
  covers about three and a half hours.
- **A rate that cannot be read is kept as 0,** so it is not asked again.

## Where the renderer reads it

`renderTimeline` in `src/server/video/render.ts` takes `frameRate` and uses it
everywhere 30 used to be written in:

- **The file itself.** The `-r` setting on the finished MP4 and the black
  frame everything is laid on.
- **The dips to black.** They are drawn frames of their own.
- **Captions.** They are pictures listed for ffmpeg counting in the film's
  frames, so the lit word changes on the same moment at either rate
  (`captionLayerSegments` in `src/server/video/caption-layer.ts`).
- **Still pictures that move.** A slow move is worked out one output frame at
  a time, so at 60 it takes twice as many steps over the same seconds.

Everything else is timed in seconds already: clip places, trims, speed,
crossfades, slides and fades.

## Checked on 24 Sep 2026

Four projects were made at both rates through the real renderer, all at Best,
with the end card and watermark off. Lengths and frame counts are from
`ffprobe`.

| Project | Length at 30 | Length at 60 | Frames at 30 | Frames at 60 |
| --- | ---: | ---: | ---: | ---: |
| A screen recording shot at 60, 64.8 s, wide | 64.800 s | 64.800 s | 1,944 | 3,888 |
| A talking clip shot at 30, 2 min, wide | 120.000 s | 120.000 s | 3,600 | 7,200 |
| A moving still, a slide and a caption, 12.01 s, 4:3 | 12.000 s | 12.017 s | 360 | 721 |
| Captions lit word by word, 13.09 s, tall | 13.100 s | 13.091 s | 393 | 785 |

- **The small differences are rounding to a whole frame.** The last two
  projects end partway through a frame. Each file rounds to its own nearest
  frame, which is at most a thirtieth of a second.
- **Things landed at the same moment.** Frames pulled from both files at the
  same times showed the same lit word, the same caption and the moving still
  at the same size.
- **An export pressed in the browser at 60** came out at 60, with 1,380 frames
  over 23.000 seconds. The same project's earlier export at 30 had 690 frames
  over the same 23.000 seconds.

## What it costs

**File size, measured.** File size depends on the picture, not on the
machine, so these numbers hold on the server too.

| Project | File at 30 | File at 60 | Difference |
| --- | ---: | ---: | ---: |
| Screen recording shot at 60, 64.8 s | 7.95 MB | 8.30 MB | 4 in 100 bigger |
| Talking clip shot at 30, 2 min | 84.7 MB | 81.0 MB | 4 in 100 smaller |
| Moving still, slide and caption, 12 s | 1.08 MB | 1.17 MB | 8 in 100 bigger |
| Captions lit word by word, 13 s | 278 KB | 301 KB | 8 in 100 bigger |

- **Doubling the frames did not double the file.** The encoder only stores
  what changed from the frame before, and at 60 there is half as much change
  between one frame and the next.
- **Busy footage costs more at 60.** None of the clips above moves fast. On
  3 Dec 2026, 20 seconds of each of two 4K camera aerials shot at 240 frames
  a second were put through the export's own settings at Best. One came out
  78 in 100 bigger at 60 than at 30, the other 6 in 100
  (export-size-estimate.md).
- **A clip shot at 30 does not get bigger at 60.** Its extra frames are copies
  and cost almost nothing to store.

**Render time, not measured yet.** Exports are rendered on the live server (server1, at Layer7),
so that is where the time has to be taken. Until it is, the Export popover
shows no time estimate for a video at 60. Every figure in
`EXPORT_SECONDS_PER_MINUTE` in `src/lib/video/render.ts` was timed at 30, and
reusing it at 60 would promise a time that runs short, because the renderer
draws twice as many frames.

## Why one clip at 60 makes the whole video 60

- **Nothing loses frames.** At 30, a clip filmed at 60 drops every other
  frame and its movement is less smooth.
- **The clips at 30 look the same,** and their repeated frames cost almost
  nothing to store (the table above).
- **The cost is render time.** The renderer draws twice the frames for the
  whole video, the parts at 30 included, and that time is not measured yet.
  A long talk at 30 with a few seconds of screen recording at 60 can be set
  to 30 in the card.
