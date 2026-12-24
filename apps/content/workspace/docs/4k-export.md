# 4K export

The Export window has a 4K row above Best when a clip on the timeline was
filmed in 4K. It makes the file at twice Best's width and height, from the
original files.

Tyler asked on 6 Dec 2026, editing "Rain walk Toronto", a 31-minute walk
filmed on a DJI camera in 4K at 60 frames a second: "Do you think that really
is the best quality for a 30 min video? seems small". Offered a 4K option, a
truer size guess or both, he picked both. Then he picked "New 4K row" for
where it goes, and "Raise the limit" for the time it may take.

## When the row shows

- **Only for 4K footage.** A video clip on the timeline whose original is at
  least 2160 pixels on its shorter side: 3840×2160 wide or 2160×3840 tall.
  A picture does not count, however big. Phone clips at 1080 and screen
  recordings never see the row.
- **While a clip is being read, it doesn't count yet.** The Frame rate card
  treats a clip not read yet as 30 ([frame-rate.md](frame-rate.md)); this
  treats it as not 4K. The row appears once the file has been read.
- **Where the size comes from.** The media worker reads the original's frame
  size when it makes the smooth copy, and keeps it on `video_media_proxies`
  (`source_width`, `source_height`, drizzle/0291). Videos whose smooth copy
  was made before are read once by `readMissingSourceSizes`, eight a tick,
  newest first. ffprobe reads only the file's header from the bucket's
  address. A file that can't be read is kept as 0 by 0 and never counts as
  4K.
- **The Video card says it too.** Its Size line reads 4K's frame,
  3840 × 2160 for a wide video, from the same check
  ([draft-panel.md](draft-panel.md)).
- **4K is the default** when the row shows (Tyler, 24 Dec 2026: "Make the
  default export to 4k"). Until then Best was. A video with no 4K clip starts
  on Best, since 4K would only make a bigger file with nothing more in it.
- **Content's own Export**, from a draft's ⋮, has the row too since 24 Dec
  2026. It never offered 4K before.
- **A quality picked for a video stays with that video**
  ([coming-back.md](coming-back.md)), so one where Best was picked before
  24 Dec 2026 still opens on Best. If the last 4K clip leaves the timeline,
  the window goes back to Best.
- **A language copy is still made at Best** ([another-language.md](another-language.md)).

## The file it makes

- **Frame size:** twice Best's for each shape. 3840×2160 wide, 2160×3840
  tall, 2160×2160 square and 2880×2160 for 4:3.
- **From the originals,** as Best is, never the 720p smooth copies. HDR
  footage gets the same tone map Best gives it ([hdr-footage.md](hdr-footage.md)).
- **Words, captions, shapes and pictures are drawn at 4K,** not drawn at
  1080 and enlarged. Measured on 6 Dec 2026: a title at size 140 came out
  108 pixels tall at Best and 216 at 4K, so it covers the same share of the
  picture and stays sharp. Subtitles stay out of the picture, as at every
  quality ([subtitles.md](subtitles.md)).
- **H.264, `veryfast`, squeeze (CRF) 20.** Best uses 18.

### Why squeeze 20 and `veryfast`

Three 10-second stretches of the walk were made at 4K at squeezes 18, 20, 22
and 24 at 60 frames a second, and each was scored against the camera's own
file with VMAF, from 0 to 100, where about 93 and up is hard to tell from the
original by eye. Made with `scripts/measure-export-sizes.mjs --vmaf`.

| Squeeze | Score | Megabits a second |
| --- | ---: | ---: |
| 18 | 96 to 97 | 67 to 132 |
| 20 | 93 to 95 | 44 to 97 |
| 22 | 89 to 92 | 29 to 70 |
| 24 | 84 to 88 | 19 to 50 |

- **18 made a file bigger than the camera's own** on the busiest stretch:
  132 megabits a second against the camera's 110. It can't hold more than
  the camera filmed.
- **20 still scores 93 to 95** at about three quarters of 18's size. 22 and
  24 score below 93.
- **`medium` is too slow.** An earlier try took 62 seconds to make 10
  seconds of the walk at `medium` and squeeze 20, against 32 seconds at
  `veryfast` and 18. The live server made Best at 0.75 times playing speed,
  so 4K at `veryfast` should run at about a fifth of playing speed, about 2.7
  hours for the walk. Twice that at `medium` would pass the time limit below.

## What it costs

- **File size:** about 3.1 times Best on the walk. Best for its 31 minutes
  came out 5.44 GB, so 4K should be about 17 GB. The window shows its guess
  on the row ([export-size-estimate.md](export-size-estimate.md)).
- **Time:** about four times Best. Nothing has been timed on the live
  server yet, so the window shows no time for 4K, as at 60 frames a second
  ([long-exports.md](long-exports.md)).
- **Time limit:** eight times the export's length (`exportTimeoutMs`,
  `EXPORT_TIME_PER_PLAYING_TIME_4K`). Other qualities keep four times. The
  walk gets just over four hours for each pass.
- **Disk while it is made:** the render waits for 1,000MB a minute of room,
  twice that with Even out sound (`EXPORT_MB_PER_MINUTE`). The walk needs
  about 61GB free. The live server had 239GB free on 6 Dec 2026.

## A file of 15 to 20GB after it is made

Checked in the code on 6 Dec 2026, not yet with a real 4K file:

- **Storage:** the finished file goes up from disk in 10MB pieces
  (`uploadFileToR2`), whatever its size ([long-exports.md](long-exports.md)).
  Its size is kept as a 64-bit number.
- **Download:** `api/v1/video/exports/$exportId/file` streams it from storage
  with ranges, so a browser can resume a broken download. Nothing reads it
  into memory.
- **Ready:** the size reads in GB, for example "16.42 GB".
- **It goes into its project's Archive** whatever its size: the Archive's 5GB
  limit was lifted on 16 Dec 2026 (Tyler: "remove the 5gb limit"), see
  [archive.md](archive.md), "How a send from Video arrives".
- **Posting it to YouTube from the Archive does not work yet.** Promo's YouTube
  robot still takes a file of at most 5GB (`VIDEO_MAX_BYTES` in
  `docker/browser/routines/youtube.py`), downloaded in its 40-minute job. A file
  over that has to be downloaded and uploaded to YouTube by hand.
- **A pasted YouTube link** (`video_export_youtube`) is only the link and its
  numbers, so a file's size doesn't touch it.

## Where it lives

- `src/lib/video/render.ts`: the "4k" row in `RENDER_QUALITIES` and
  `RENDER_QUALITY_IDS`, which the export input checks against.
- `src/lib/video/footage-4k.ts`: `footageIs4k`, whether the row shows.
- `src/server/video/render.ts`: `QUALITY_PRESETS["4k"]`, `exportTimeoutMs`
  and `EXPORT_MB_PER_MINUTE`.
- `src/server/video/footage.ts`: `short_side` on each clip's footage, sent
  to the editor by `use-clip-footage.ts`.
- `src/server/video/media-workers.ts`: the size read in `buildProxy` and
  `readMissingSourceSizes`.
- `drizzle/0291_content_media_source_size.sql`: the two size columns,
  applied on live on 6 Dec 2026, with live's eight videos read once by hand.
- `drizzle/0292_content_render_quality_4k.sql`: lets the export queue hold a
  "4k" job. Applied on live on 6 Dec 2026, before the deploy that renders 4K.
  Until that deploy, live's export server has no 4K settings, so a 4K job
  queued from a local copy fails with "The export could not be made".
- Tests: `footage-4k.test.ts`, `media-source-sizes.test.ts`, "the 4K row" in
  `export-popover.test.tsx`, and the time and disk rows in `render.test.ts`.
