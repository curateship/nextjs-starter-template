# Match others to this

One file of a walk comes out bluer or darker than the next, because the camera
sets its colour again each time it records. Right-click the clip that looks
right and pick **Match others to this**: the other clips' brightness, contrast,
saturation and warmth are set so their pictures end up like it. Tyler, 25 Dec
2026, picked that it starts "From the good clip".

There is no AI and no cost. It is sums on a few small frames.

## What it changes

- **The other picked clips,** when several are picked and the good one is among
  them. With none picked, every other video and picture clip on the same track.
- **Never the good clip,** and never text, sound, shapes or ads. The row is not in
  their menu.
- **Clips cut from the good clip's own file** take its four numbers as they are.
- **Every other file gets one set of four,** so all its pieces look alike.
- **A film look on the good clip** goes on them too, before the numbers are worked
  out. With none on it, theirs come off.
- **One Undo step** puts every clip back.

## While it works

The row says "Matching…" with a spinner and the menu stays open. It closes once
the clips have changed. A second click, from any clip, waits for the first.

- **Nothing to match:** "No other footage to match." sits under the row.
- **A file still getting ready, or one that can't be read,** is named, and nothing
  changes.
- **The clips changed meanwhile,** such as the good clip's own sliders: nothing
  changes and it says so.

## How it works the numbers out

- **What it reads:** 12 frames of each file, 48 by 27 pixels, spread across the
  parts this video plays (fewer a file past 20 files), from the 720p copies
  (`src/server/video/match-colour.ts`). ffmpeg asks the bucket for only the bytes
  round each moment. At most 60 files a match, and one match at a time a person.
- **What it measures:** how light a picture is, how far light and dark are apart,
  how colourful it is, and which way its greys lean. A grey surface, such as
  pavement, shows the light it was filmed in, and a brass door only shows itself,
  so the lean is read where most of the colours crowd together.
- **What it aims at:** the good file's frames with the good clip's look and
  sliders on.
- **The sums** are in `src/lib/video/match-colour.ts`: each slider moves by what is
  still missing, five times over, through the preview's own colour matrix.

## The limit

No slider goes further from the good clip's own number than a quarter of the way
from its middle to its end: 13 of brightness, 25% up or 13% down of contrast, 25%
of saturation and 25 of warmth. A night file matched to a day one is moved a
little, never wrecked.

- **Tried on a real night walk,** 25 Dec 2026: six parts of one 8 minute stretch
  of Yonge Street, filmed in one go and so needing no change. Each was matched to
  each. Warmth moved by 3 as a rule and 7 at most, brightness by 2 and 6,
  saturation by 6% and 14%, contrast by 7% and 13%. An average of every colour,
  tried first, moved warmth by up to 40.
- **Then with one part tinted blue:** warmth went up by 16 to 23 more, 21 as a rule,
  inside the quarter.
- **Still to do:** two different files from one walk. There was only one on the Mac.
- **What is left over:** a made-up picture tinted blue and dark by 15 to 19 levels out
  of 255 came back within 7. The sliders move blue to orange, so a green or pink
  lean stays.

A guest sent from Project can match the files of their own project.
