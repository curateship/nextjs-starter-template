# Export size estimate

Each quality row in the Export popover ends with about how big the file will
be, such as "Full size, for posting · about 85 MB". Tyler, 3 Dec 2026: "this
should show the estimated file size". The size is for every shape ticked
together, for the whole project. With a clip's smooth
copy still being made, the row shows no size until it is ready.

## Why it can only be a guess

The renderer asks ffmpeg for a picture quality, not a file size
(`QUALITY_PRESETS` in `src/server/video/render.ts`). The file grows to
whatever that quality takes, so busy footage makes a much bigger file than
calm footage. Measured at Best, a two-minute talking clip came out at about
42 MB a minute and a screen recording at about 7 MB a minute
(frame-rate.md). No fixed "MB a minute" could be right for both.

## Where the guess comes from

`estimateExportBytes` in `src/lib/video/export-size.ts`, in this order:

1. **This video's last export in the same shape and quality.** Its real size
   a second, times the project's length. That is the same footage through
   the same settings, so it is the closest guess. The Export popover holds only
   the newest export in each shape, so an older one at another quality is not
   used.
2. **Otherwise, each clip's smooth copy.** Every video gets a smooth copy made
   with one fixed setting (getting-media-ready.md), so its size a second says
   how busy the footage is. That size times a measured multiple is the
   export's size a second. The multiple grows with how busy the footage is,
   read from the smooth copy's own megabits a second:

   | Quality | Calm, 0.8 or less | Busy, 2.25 or more |
   | --- | ---: | ---: |
   | 4K | 4.6 | 18.5 |
   | Best | 1.5 | 5.8 |
   | Good | 0.6 | 1.45 |
   | Small | 0.33 | 0.33 |

   - **Between 0.8 and 2.25,** the multiple runs in a straight line from the
     calm one to the busy one (`exportOverSmoothCopy` in
     `src/lib/video/export-size.ts`).
   - **Why busy footage needs more:** the smooth copy is squeezed hard, so on
     busy footage it throws away most of the fine detail, such as rain,
     leaves and the camera's grain. An export keeps that detail, so it comes
     out many times the copy. Calm footage has little detail to lose, so the
     two stay close.
   - **Footage filmed faster than 60 frames a second** is counted at 60
     frames' worth of its smooth copy, since the export keeps no more
     (see "Where the guess is still off" below).
   - **Where two videos are on top of each other,** only the busier counts,
     since the one on top covers the other.
   - **Where no video shows,** such as pictures and words on a plain
     background, it counts 50 KB a second at Best, less at the others, the
     way calm footage shrinks. Captions alone measured 21 KB a second and a
     moving still 90 KB.
   - **The smooth copy's size and length** come from `video_media_proxies`
     (`file_size` and `duration_ms`, drizzle/0273), sent to the editor by
     `clipFootage` in `src/server/video/footage.ts`.

The size reads "under 1 MB", then whole megabytes, then tens of megabytes
past 100, then gigabytes with one decimal. It counts in 1024s, the same as
the finished file's size under "Ready", so the two can be compared.

## How the multiples were measured

Each stretch of real footage was made into a smooth copy with the worker's
own ffmpeg settings, then into a wide export with the renderer's own settings
at each quality, at 30 and at 60 frames a second.
`scripts/measure-export-sizes.mjs` does it and prints the table rows.

**6 Dec 2026, the 4K walk.** "Rain walk Toronto", filmed on a DJI camera at
3840×2160 and 60 frames a second, rain and city streets. Eight stretches of
10 or 20 seconds from six of its files, plus an older DJI clip and a calm
960×540 loop for comparison. Export over smooth copy, at 60 (at 30):

| Stretch | Smooth copy | Best | Good | Small | 4K at 20 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 0005 at 6:40 | 3.84 Mbit | 5.12 (4.97) | 1.37 | 0.30 | |
| 0006 at 3:20 | 5.17 Mbit | 6.55 (5.90) | 1.54 | 0.25 | 18.7 |
| 0007 at 1:00 | 3.94 Mbit | 5.93 (5.61) | 1.45 | 0.28 | |
| 0008 at 5:00 | 2.69 Mbit | 5.47 (5.45) | 1.40 | 0.39 | |
| 0008 at 5:00, 10 s | 2.25 Mbit | 5.95 (6.07) | 1.46 | 0.43 | 19.6 |
| 0010 at 15:00 | 3.21 Mbit | 6.57 (6.15) | 1.53 | 0.33 | |
| 0011 at 8:20 | 4.56 Mbit | 5.70 (5.23) | 1.49 | 0.30 | |
| 0011 at 6:40, 10 s | 3.40 Mbit | 6.63 (6.19) | 1.45 | 0.32 | 20.4 |
| 0034 (Nov 2025) at 2:00 | 1.10 Mbit | 2.53 (3.46) | 0.55 | 0.27 | |
| Calm loop, 960×540 at 30 | 0.48 Mbit | 1.46 (1.28) | 0.50 | 0.17 | |

- **The busy multiple is 5.8 at Best.** The walk's eight stretches ran
  from 5.1 to 6.6, every one within 15 in 100 of 5.8.
- **Checked against the whole walk.** All 20 clips of "Rain walk Toronto",
  31 minutes, were made through Best's settings at 60 on this Mac: 5.44 GB,
  25 megabits a second. The window guesses 5.15 GB, 5 in 100 under. Before
  this change it guessed 1.33 GB.
- **The older DJI clip and the calm loop sit between and at the calm end,**
  which is why the multiple runs in a line rather than jumping.
- **4K is about 3.1 times Best** on the same stretch, so its multiples are
  Best's times 3.1 ([4k-export.md](4k-export.md)).

**3 Dec 2026, calm footage.** 20 seconds of seven real videos on this Mac
(8 seconds for the AI clip), wide, at 30. These files are no longer on this
Mac, so they were not measured again.

| Video | Smooth copy | Best at 30 | Good at 30 | Small at 30 |
| --- | ---: | ---: | ---: | ---: |
| Screen recording at 60 | 1.63 MB | 1.65 × | 0.62 × | 0.40 × |
| Course recording at 45 | 1.79 MB | 1.52 × | 0.69 × | 0.39 × |
| Live stream at 30 | 2.04 MB | 1.55 × | 0.74 × | 0.36 × |
| AI clip at 30, 720 tall | 0.98 MB | 4.11 × | 1.48 × | 0.49 × |
| 4K aerial at 240 | 17.4 MB | 0.81 × | 0.21 × | 0.04 × |
| 4K aerial at 240 | 18.4 MB | 0.85 × | 0.29 × | 0.05 × |
| Screen recording at 55, 3350 wide | 0.45 MB | 0.65 × | 0.27 × | 0.12 × |

- **The calm multiples are the middle of these seven.** The screen
  recording, the course recording and the stream sat close to them, with
  smooth copies of 0.65 to 0.82 megabits a second.
- **Where the guess is still off:**
  - an AI clip already 720 tall: the smooth copy was not shrunk and the
    export was enlarged, so its file came out over twice the guess;
  - footage filmed faster than 60 frames a second, such as the aerials at
    240: the smooth copy keeps every frame and the export keeps at most 60,
    so the copy's size is counted at 60 frames' worth, a quarter of it at
    240. The aerials then come out at about three quarters of the guess.
- **No phone clip or talking clip was measured.** The task asked for both;
  none is in the library or on this Mac. A first export of one replaces the
  guess with its real size anyway.

### 60 against 30

- **On the walk, 60 came out 0 to 11 in 100 bigger than 30** at Best, and
  about the same at Good and Small. The guess uses the 60 numbers, since
  the export follows the footage's own rate ([frame-rate.md](frame-rate.md)).
- **On calm footage, 60 against 30 made little difference for five of seven
  on 3 Dec,** within 6 in 100. The guess does not change with the frame rate.

### The shape

The shape is not counted. A square file has fewer pixels than a wide one, but
black edges and plain backgrounds cost almost nothing, so the guess uses the
same size for every shape. A shape exported before uses its own real size.
