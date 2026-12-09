# Trim clips

Tools → **Trim clips** (called Review until 8 Dec 2026; Tyler: "The review
tool should be renbamed to \"Trim clips\"") lists every stretch of a walk worth a look, in time order,
and nothing is cut until Cut is pressed. Tyler, 8 Dec 2026: "A tile in
Tools". It opens in the panel, like Clip preview, so the timeline stays free
(`src/components/video-editor/review-tool.tsx`).

## What it lists

The finders' finds, from a free check of the picture and the sound with no AI
(Tyler: "Free picture check"), and the stretches marked by hand:

| Row | What it is |
|---|---|
| Still | The picture barely changes, such as a wait at a light. As long as the Still seconds setting or longer. |
| Fumble | One soft, even-coloured thing fills the picture: a hand, an umbrella. |
| Loud | Much louder than the minute around it: a horn, a siren, a gust. A busy street does not count. |
| Dark | Far darker than the walk's usual: a tunnel, a shop door. |
| Bright | Far brighter than the walk's usual: the sun in the lens. |
| Shaky | The camera jolts, not the steady bounce of walking. |
| Blurry | Far softer than usual and not a fumble or dark: rain on the lens, lost focus. |
| Marked | A stretch marked with I and O. |

Every finder judges against the walk's own usual, its middle value, so a night
walk is not all dark, fog is not all blurry and a busy street is not all loud
(`src/lib/video/walk-finders.ts`).

## A row

Each row has its picture with a play mark on it, the kind, how long it is,
and from and to on the timeline. Pressing it plays from its start. A screen
reader hears each row's buttons with the stretch's times ("Play Marked, 0:41
to 0:47", "Cut 0:41 to 0:47"), so a list of many rows is not many identical
"Cut" buttons. Under it:

- **Cut** takes the stretch out and closes the gap, on every lane but music,
  as a delete does ([close-gaps.md](close-gaps.md)).
- **Keep** leaves it and never lists that find again, however the footage is
  cut since. A kept find is kept by its file and moment, in the timeline's
  `review.kept`.
- **Lower** (Loud only) splits the stretch off its clip and plays it at a
  quarter of its level, about 12 dB quieter.
- **Steady** (Shaky only) splits the stretch off and turns Steady on for that
  piece ([steady-shaky-footage.md](steady-shaky-footage.md)).

Lower and Steady keep the find too. A steadied copy takes a while, so the
list keeps a line for each one still being made ("Steadying 0:41 to 0:47. It
plays as shot until the copy is ready.") and for each one that failed, with
the reason and **Try again**. A copy that is ready says nothing. A tick box on each row, **Select all**,
and **Cut N ticked** cut every ticked stretch at once, overlaps once. While
rows are ticked the list says how long the video would run after the cuts.
Each press is one Undo step, and the subtitles, the description's Timestamps
and the marks follow it ([timestamps.md](timestamps.md)).

## Marking while it plays

Press **I** where a bad stretch starts and **O** where it ends. Tyler: "I
starts, O ends". The stretch shows as a shaded band down the lanes, never a
pin ([timeline-markers.md](timeline-markers.md)); one still being marked runs
from its I to the playhead with a dashed edge. An I while one is open ends it
there and starts the next, Space pausing ends it where it paused, and Esc drops
it. O before I, or an I and O closer than 0.3 seconds, marks nothing. The keys
do nothing while typing, inside a window, on a locked window, or for a guest.

Marks are saved with the timeline (`review.marks`), undone with the clips, and
follow every edit as a subtitle does. Cut or Keep on a Marked row takes its band
away (`src/lib/video/review-marks.ts`).

## The scan

The finders work from numbers the background worker measures once per file:
the smooth copy read as small grey frames, four a second, and its sound, one
set of numbers each half second (`src/lib/video/walk-scan.ts`,
`src/server/video/walk-scan.ts`, the `video_media_scans` table, drizzle/0299).
The finders run on those numbers each time the list is drawn, so a changed
setting shows at once with no new scan.

- **Videos over 5 minutes are scanned by themselves** once their smooth copy
  is ready. Tyler: "Videos over 5 minutes".
- **Any other file** says "not scanned yet" with **Scan**.
- **While a scan runs** the list says so and asks again every 5 seconds. A
  long walk takes a few minutes.
- **A file not scanned yet** is asked about every 20 seconds while the list
  is open, so a scan the worker starts by itself shows up without a reload.
- **On real footage:** an 8-minute piece of the 4 Dec Yonge Street walk
  (rain, at night) was scanned in about 2½ minutes on the local worker and
  gave 19 rows at the starting levels: 14 Shaky, 3 Blurry, 1 Still and 1 Fumble.
  Shaky at Medium may find too much on gimbal footage.
- **A scan that fails** says why, with **Try again**: "Walk.mp4 could not be
  scanned. The scan could not read this file." Three tries, as every worker
  job has.
- **A Scan press that never reached the server** puts each file back as it
  was, so Scan or Try again shows beside the error rather than "Scanning".

## The count

The stretches not cut or kept yet are counted in one wording everywhere:
"19 to check" on the Trim clips tile, beside the panel's heading, and in the
Export window's "Before you export" (Tyler, 9 Dec 2026, picked from "to
check", "to decide" and "not checked"; `toCheckWords` in
`src/lib/video/review-list.ts`).
- **One scan per file,** so a second clip of the same file costs nothing.

## Settings

Settings → App settings → YouTube → **Walk editing**: each finder has a switch
and a level, "Only the worst", "Medium" or "Finds more", and Still has its
seconds, 3 to 60, 6 to start with. Saved as they change
(`video_settings.walk_edit`, drizzle/0297).

## Before you export

The Export window's **Before you export** says "5 stretches not checked" while
the list has rows not cut or kept, with **Open Trim clips**, which opens Tools on
the list. The export can still go ahead.

## Known limits

- The numbers were tried on a made-up test video (a black stretch, a frozen
  picture and a loud tone, all found) and not yet on a real walk, so a level
  may need moving once Tyler sees real finds.
- A row's picture is the clip's own file at that moment, so it shows only once
  the browser can load the file.
