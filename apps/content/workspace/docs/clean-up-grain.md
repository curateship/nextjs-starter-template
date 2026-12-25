# Clean up grain

A video clip's ⋮ has a Clean up grain row under Steady: Off, Light, Medium or
Strong (`clip-settings-menu.md`). It takes out the speckle a camera leaves in
dark footage, such as a night walk. Tyler, 25 Dec 2026, picked "Clean up night
grain" and the strengths "Light, Medium, Strong". Pictures and sounds have no
row.

## What you see

- **Several clips picked:** the choice goes to every picked video clip, as one
  Undo. A line under the list says "Clean up grain: on 8 picked clips."
- **While the preview's copy is made:** the preview shows the grain, and a line
  says so. An export doesn't wait for it.
- **When a copy fails:** the line gives the reason and a Try again button. An
  export still cleans the grain.
- **Copy look and Paste look don't carry it**, because it belongs to the dark
  footage it was set for. Putting another video in the clip keeps it. Putting a
  picture or a sound in takes it away.

## How strong each is

`src/lib/video/grain-clean.ts` holds the numbers, and the export and the
preview both read them. The filter is ffmpeg's `hqdn3d`: it evens each pixel
out with its neighbours and with the same pixel in the frames before.

Measured on 25 Dec 2026 on three seconds of the Yonge Street night walk (720p,
60 a second) with speckle added. The walk's own file had been compressed until
its grain was gone. "Error" is how far moving people and bikes are from the
clean picture, so a trail would push it above as shot.

| | Speckle left | Error where things move | Fine edges kept |
|---|---|---|---|
| As shot | 8.2 | 6.4 | 98% |
| Light | 4.9 | 5.6 | 97% |
| Medium | 2.5 | 5.5 | 95% |
| Strong | 1.7 | 6.2 | 93% |

- **Why not `atadenoise`:** at the setting that took out about as much as
  `hqdn3d` at 8:6:12:9 (3.4 against 3.7), its error where things move was 6.5
  against 5.5.
- **Why not `nlmeans`:** four seconds of 4K took over four minutes. `hqdn3d`
  took 12 seconds, less than saving the same four seconds uncleaned.
- **Not seen yet:** real camera grain from a phone or the Pocket 3 at night, and
  a face up close. Tyler is to look at the three strengths on his own walk.

## Exports

- **The export cleans the picture itself**, at the frame's own size, after the
  clip is fitted and before any film look or slider. A 4K export stays 4K. It
  never reads the preview's copy.
- **No speckle at a cut.** The filter learns from the frames before, and the first
  one it sees keeps about 60% more speckle. So the export opens the file up to
  half a second early and drops what it drew. The same goes for a long
  export's next part ([export-in-parts.md](export-in-parts.md)). The clip's
  sound is then read on its own, so it stays in time. A clip that starts at the
  very start of its file has nothing before it, so its first few frames are
  slightly more speckled.
- **With Steady on too**, the export waits for the steadied copy, as it always
  did, and cleans that. It is cleaned once. Steadying sharpens the picture,
  which made speckle about 70% stronger in a test, so such a clip may need the
  next strength up.

## The preview's copy

The background worker makes a copy of the part of the file the clip plays, by
Steady's rules for parts and sharing
([steady-shaky-footage.md](steady-shaky-footage.md)).

- **Where it's kept:** the steadied copies' table, `video_media_steady_copies`,
  with the strength in `grain` and whether it was steadied first in `steady`
  (drizzle/0324). Its key ends in what was done, such as "~medium" or
  "~steady-medium".
- **With Steady on too** the worker makes both: the steadied copy, which an
  export waits for, and one that is steadied and then cleaned, which the
  preview plays. Until the second is ready the preview plays the first.
- **Steadied copies go first in the queue**, since an export may be waiting.
- **20 can wait at once for one file**, counted apart from the steadied ones, so
  cleaned copies never keep out one an export needs.
- **Trim to what's used** asks for the copies its new file needs.

## Proof

- `render-grain.test.ts` makes real exports: more speckle gone at each strength,
  the first frames as clean as the rest, the picture and sound at the same
  moments as without it, a film made in parts, and Steady too.
- `media-workers-grain.test.ts` runs the worker for real.
- `steady-copies.test.ts` and `clip-settings-menu.test.tsx` cover the queue, the
  sharing, the row and one Undo for several clips.
