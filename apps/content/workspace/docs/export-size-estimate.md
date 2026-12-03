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
   export's size a second:

   | Quality | Export over smooth copy |
   | --- | ---: |
   | Best | 1.5 |
   | Good | 0.6 |
   | Small | 0.35 |

   - **Where two videos are on top of each other,** only the busier counts,
     since the one on top covers the other.
   - **Where no video shows,** such as pictures and words on a plain
     background, it counts 50 KB a second at Best, less at the others.
     Captions alone measured 21 KB a second and a moving still 90 KB.
   - **The smooth copy's size and length** come from `video_media_proxies`
     (`file_size` and `duration_ms`, drizzle/0273), sent to the editor by
     `clipFootage` in `src/server/video/footage.ts`.

The size reads "under 1 MB", then whole megabytes, then tens of megabytes
past 100, then gigabytes with one decimal. It counts in 1024s, the same as
the finished file's size under "Ready", so the two can be compared.

## How the multiples were measured

On 3 Dec 2026, 20 seconds of seven real videos on this Mac (8 seconds for
the AI clip) were each made into a smooth copy with the worker's own ffmpeg
settings. Each was then made into a wide export with the renderer's own
settings, at each quality, at 30 and at 60 frames a second.

| Video | Smooth copy | Best at 30 | Good at 30 | Small at 30 |
| --- | ---: | ---: | ---: | ---: |
| Screen recording at 60 | 1.63 MB | 1.65 × | 0.62 × | 0.40 × |
| Course recording at 45 | 1.79 MB | 1.52 × | 0.69 × | 0.39 × |
| Live stream at 30 | 2.04 MB | 1.55 × | 0.74 × | 0.36 × |
| AI clip at 30, 720 tall | 0.98 MB | 4.11 × | 1.48 × | 0.49 × |
| 4K aerial at 240 | 17.4 MB | 0.81 × | 0.21 × | 0.04 × |
| 4K aerial at 240 | 18.4 MB | 0.85 × | 0.29 × | 0.05 × |
| Screen recording at 55, 3350 wide | 0.45 MB | 0.65 × | 0.27 × | 0.12 × |

- **The multiples used are the middle of the seven.** The screen recording,
  the course recording and the stream sat close to them.
- **A guess can be off by about twice either way.** The AI clip was already
  720 tall, so its smooth copy was not shrunk while the export was enlarged,
  and its file came out over twice the guess. The aerials were filmed at 240
  frames a second, which the smooth copy keeps and the export does not, so
  theirs came out about half.
- **60 against 30 made little difference for five of the seven,** within 6
  in 100. One aerial came out 78 in 100 bigger at 60, and the wide screen
  recording at 55 came out 45 in 100 bigger. The guess does not change with
  the frame rate, so it runs short for busy footage at 60.
- **The shape is not counted.** A square file has fewer pixels than a wide
  one, but black edges and plain backgrounds cost almost nothing, so the guess
  uses the same size for every shape. A shape exported before uses its own
  real size.
