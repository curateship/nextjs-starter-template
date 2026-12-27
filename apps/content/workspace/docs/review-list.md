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
| Music | Music in the footage's own sound: a shop's speaker, a busker. Music can get a video claimed on YouTube. As long as the Shortest music setting or longer. |
| Windy | Wind rumbling in the microphone, well above the walk's usual rumble. |
| Marked | A stretch marked with I and O. |

Every finder judges against the walk's own usual, its middle value, so a night
walk is not all dark, fog is not all blurry and a busy street is not all loud
(`src/lib/video/walk-finders.ts`).

## The panel

Built to Tyler's picture of 19 Dec 2026 ("Revamp trim clips ui"), top to
bottom:

- **The heading:** the arrow back, "Trim clips", and "18 to check" in a grey
  pill. The pill is left out where the panel has no room for it.
- **Kind buttons:** All, then one for each kind that has rows, each with its
  count. All's count is every row listed, a covered Music row included, so it
  can be higher than the heading's. Cutting or keeping the last row of the
  picked kind goes back to All.
- **The rows,** a line between each and no box round them. A row's picture
  shows a white play mark only while the pointer or the keyboard is on it (Tyler,
  20 Dec 2026: "only show on hover"). In its corner is how
  long the stretch is, "9s" (Tyler, 27 Dec 2026: "Move the clip seconds
  here"), which gives way to the play mark.
  Beside it are a coloured dot, the kind, and "1:02–1:11". Clicking it plays
  from its start.
- **The row's buttons** are icons in one grey box, each named on hover: Cut,
  then Lower, Cover or Steady where they apply, then Keep. In a narrow panel
  the box is a row of its own under the words.
- **One note** at the bottom of the panel, which stays there while the list
  scrolls: "Spots worth a look, in time order. To add your own while it plays,
  press I at the start and O at the end." It was above the list until 27 Dec
  2026 (Tyler: "MOve this to the bottom of panel").

A screen reader hears each button with the stretch's times ("Play Marked,
0:41 to 0:47", "Cut 0:41 to 0:47"), so a list of many rows is not many
identical "Cut" buttons.

- **Cut** takes the stretch out and closes the gap, on every lane but music,
  as a delete does ([close-gaps.md](close-gaps.md)).
  The playhead goes to the join when it stood inside the stretch, and moves
  back by the stretch's length when it stood after it.
- **Keep** leaves it as it now plays, steadied, lowered or covered included, and
  never lists that find again, however the footage is
  cut since. A kept find is kept by its file and moment, in the timeline's
  `review.kept`.
- **Lower** (Loud and Music) splits the stretch off its clip and plays it at
  a quarter of its level, about 12 dB quieter. The row is then marked Lowered
  and the button is **Full volume**, which puts the piece at 100%.
- **Cover** (Music only) swaps the music for street sound from the same walk.
  The row stays, marked Covered, until Keep, and its button is then **Try
  another cover**, which picks a different stretch
  ([cover-music.md](cover-music.md)).
- **Lower wind** (Windy only) splits the stretch off and sets Lower wind noise
  to Medium on that piece alone (Tyler, 23 Dec 2026: "Lower wind, Medium";
  [lower-wind-noise.md](lower-wind-noise.md)). The row then says Wind lowered
  and the button is **Wind back**, which plays the piece as recorded.
- **Steady** (Shaky only) splits the stretch off and turns Steady on for that
  piece ([steady-shaky-footage.md](steady-shaky-footage.md)). The row says
  Steadying, with "Plays as shot until ready", then Steadied once the copy is
  there to look at. The button is then **Turn Steady off**.

**A fix never takes its row away.** Only Cut and Keep do. Tyler, 20 Dec 2026:
"The clip needs to stay so I can check it and then decide wether to keep it or
not". Until then Lower and Steady filed the find as kept, so the row went
before the fix could be looked at, and finds fixed before that day stay off
the list. A fixed row leaves the "to check" count, as a covered one does. It
is read from the clip itself, so a Shaky stretch of a clip steadied from its ⋮
says Steadied too.

A copy that failed says Not steady on its row, with the reason and **Try
again** in a line above the list. A clip with Steady on and no row, such as
one already kept, has a line there while its copy is made ("Steadying 0:41 to
0:47. It plays as shot until the copy is ready."). Each click
is one Undo step, and the subtitles, the description's Timestamps and the
marks follow it ([timestamps.md](timestamps.md)).

There are no tick boxes, no Select all and no cutting several at once (Tyler,
19 Dec 2026: "Remove them").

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

- **Scanned again:** the last scan's rows stay listed while a file is scanned
  again, and stay if the new scan fails.

## How Windy hears wind

- **What it measures:** how much of each half second's sound sits under 150
  cycles a second, where wind rumbles (`low` in `src/lib/video/walk-scan.ts`).
- **What is listed:** a second or more where that rumble is well above the
  walk's usual and is most of the sound. A walk that is windy from end to end
  lists none.
- **A gust is one row.** A loud burst that is also windy is listed as Windy
  only. With Windy switched off it is a Loud row.
- **A clip whose wind is already lowered** in its Sound card lists none.
- **Files scanned before 23 Dec 2026** have no such number. Opening the video
  scans them again with no click, and Windy lists nothing for them until then.
- **Only tried on made-up sound.** Traffic rumble may read as wind on a real
  street, so the level may need moving.

## The offer of a stricter level

When 8 of the last 10 finds of one kind on a video were kept (Tyler, 23 Dec
2026: "Kept 8 of 10"), a line over the list says "You kept 8 of the last 10
Shaky finds. This changes Shaky for every video."

- **List only the worst** moves that finder one level stricter in Walk editing.
  From "Finds more" the next level is Medium, so the button says **List fewer**.
- **Not now** puts it off until ten more finds of that kind are decided.
- **What counts:** each Cut and Keep on a found row (`review.choices` in the
  timeline). Marked rows don't count. Nor does a Keep on a row fixed first
  with Lower, Lower wind, Cover or Steady, because that find was worth listing.
- **It never offers the other way,** to find more.
- **A find kept before the change stays off the list,** though a stricter
  level starts the same stretch a little later.

## How Music hears music

Music is the one finder that listens for something other than loudness
(Features/08 Part 5, Tyler, 9 Dec 2026: "Free check on the server").

- **Free:** worked out on Content's own server from the sound the scan
  already reads, with no AI and no bill (`src/lib/video/music-tone.ts`).
- **What it listens for:** held notes. The sound is cut into slices of 64
  milliseconds, and a pitch that stands well clear of the noise and is still
  there in the next slice counts as held. Each half second gets a number from
  0 to 100.
- **Why that tells music apart:** music holds several notes at once for
  seconds on end. A street's noise holds none. Speech holds a pitch for a
  syllable and then breaks.
- **A stretch is listed** when the number stays well above the walk's usual,
  and above a floor of its own, for a second either side, for at least the
  Shortest music setting (5 seconds to start with).
- **One held pitch is not music:** a whistle, a hum or a single beep counts
  for a third of a chord.
- **Never the Music track:** only footage clips are checked, so music added
  on the Music track is never listed.
- **Scans made before Music** have no music numbers. While Music is on, the
  list says "Scan again to find music" with **Scan again**, which scans only
  those files again (`requestOwnedScans` with `music`).
- **On made-up sound:** a held three-note chord scores over 70,
  street-like noise under 20, silence 0, and made-up speech 3 to 13. In a
  made-up walk, a quiet chord from 2 to 9 seconds is found and a loud single
  tone is not (`walk-finders.test.ts`).
- **Tried on one real walk** (19 Dec 2026, 8 minutes of Yonge Street in the
  rain): its usual number is 41, far above made-up street noise, and it lists
  one stretch, 1:07 to 1:13 of the file. Nobody has listened to say whether
  that is music. With a 20-second tune mixed in at 3:00, the tune is listed at
  3:00 to 3:20 and the first stretch no longer is, since it stands out less.
- **A walk that is mostly music lists none,** because every finder judges
  against the walk's own usual.
- **Where it plays:** until 19 Dec 2026 each music number was kept as half a
  second but covered 0.512, so the list ran 2.4% early: music at 3:00 was listed at
  2:56, and at the end of an hour it was over a minute out. Scans saved before
  that are put right as they are read, with nothing to scan again
  (`withToneInStep`).

## The count

The stretches not cut or kept yet are counted in one wording everywhere:
"19 to check" on the Trim clips tile, in the panel's heading, and in the
Export window's "Before you export" (Tyler, 9 Dec 2026, picked from "to
check", "to decide" and "not checked"; `toCheckWords` in
`src/lib/video/review-list.ts`). A row covered, lowered (wind included) or steadied is not counted.
- **One scan per file,** so a second clip of the same file costs nothing.

## Settings

Settings → App settings → YouTube → **Walk editing**: each finder has a switch
and a level, "Only the worst", "Medium" or "Finds more", and Still has its
seconds, 3 to 60, 6 to start with. **Shortest music listed** is 2 to 60
seconds, 5 to start with. Saved as they change
(`video_settings.walk_edit`, drizzle/0297).

## Before you export

**Before you export** is the first thing in the Export window, under its
heading, so a warning is never out of sight behind the Export button (Tyler,
19 Dec 2026, picking "The Export window shows its warnings first"). The cursor
still starts in the name box. It says "5 to check" while
the list has rows not cut or kept, with **Open Trim clips**, which opens Tools on
the list. The export can still go ahead.

It also says "No Turn on CC text. Viewers only see your subtitles with CC on."
on a wide video that has subtitles and no such text (Tyler, 23 Dec 2026: "Wide
videos only"). **Add it** lays the text at 1.5 seconds and picks it
([social-stickers.md](social-stickers.md)).

And it says when a subtitle or the Subscribe button comes in too soon after that
text: "2 subtitles start too soon after the opening.", with **Move it**, or that
there is no room to move it ([subtitles.md](subtitles.md), "The opening").

## Known limits

- The numbers were tried on a made-up test video (a black stretch, a frozen
  picture and a loud tone, all found) and not yet on a real walk, so a level
  may need moving once Tyler sees real finds.
- A row's picture is the clip's own file at that moment, so it shows only once
  the browser can load the file.
