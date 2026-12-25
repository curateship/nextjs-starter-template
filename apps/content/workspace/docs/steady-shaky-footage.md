# Steady shaky footage

A video clip's ⋮ has a Steady switch (`clip-settings-menu.md`). Turned on, the
background worker makes a steadied copy of the part of the video the clip
plays, and the clip plays the copy once it's ready. Tyler, 4 Nov 2026:
"Switch per clip".

## What you see

- **While it's made:** a spinner line under the switch says the copy is being
  made, the clip plays as shot until then, and an export waits for it.
- **When it's ready:** the preview swaps to the steadied copy by itself.
  Nothing else changes on the timeline.
- **When it fails:** the line gives the reason ("When it fails" below) and a
  Try again button, the same as Clean up the voice
  ([clean-up-the-voice.md](clean-up-the-voice.md)). The clip plays as shot.
- **Turning it off** goes straight back to the original. The copy is kept, so
  turning it on again is instant.

## One copy per part of a file

A copy covers the part of the file the clip plays, not the whole recording
(`steady-span.ts`). Until 8 Dec 2026 it covered the whole file, and on a 20
minute 4K walk that ran for hours: two such copies on the live site failed
after three tries each, and one for a 3 second clip was still running after
half an hour. Tyler asked for the part only. A 4K part hasn't been timed.

- **The part:** from 2 seconds before the clip (the longest blend into a clip
  plays that much footage before it, twice that at double speed) to 1 second
  after it, rounded out to whole 5 seconds, so a small trim still fits.
- **Sharing:** a copy serves every clip whose part it holds, whatever file
  time they start at (`steadyCopyCovers`). Trimming a clip shorter reuses its
  copy at once; trimming it longer than the copy, or turning Steady on for a
  clip elsewhere in the same file, makes a new copy for that part. The editor
  asks for a part once the clip has stopped changing for a second, so
  dragging a trim handle doesn't queue a copy at every step.
- **At most 20 parts of one file wait at once.** A 21st is refused with "Too
  many steadied copies are being made for this video. Try again once they are
  ready." Before parts, a file had one copy, so anyone who can open the
  editor, a guest included, could queue one; the cap keeps the queue bounded.
- **A looped clip** reads its file round and round, so it gets a copy of the
  whole file.
- **Where it's kept:** one row per copy in `video_media_steady_copies`,
  keyed "file id:from ms-to ms" (drizzle/0301). A copy of the whole file keeps
  the file's id. Copies made before 0301 stay as whole-file copies; copies
  queued, being made or failed then were dropped, and the editor asks for the
  part next time the clip shows. Deleting the file deletes its rows.
- **Shared table:** the preview's copies with their grain cleaned up are kept
  there too, by the same rules ([clean-up-grain.md](clean-up-grain.md)). An
  export never reads one.
- **Playing it:** the copy starts partway into the file, so the editor and
  the export move the clip's file times back by the copy's start
  (`clipOnSteadyCopy`). The cleaned voice, which is the whole file's, keeps
  the original's times.

## How the worker steadies

`buildSteadyCopy` in `src/server/video/media-workers.ts`:

- **Two passes of libvidstab:** `vidstabdetect` works out how the camera
  shook, then `vidstabtransform` takes the shake out with `optzoom=1`. That
  grows the picture just enough to hide the moving edges, followed by a light
  `unsharp` to win back the softness the growing adds.
- **Smoothed over half a second either side** (`steadySmoothing`), which takes
  in a whole step. vidstab counts in frames, and until 20 Dec 2026 it was
  always 15, only a quarter of a second on 60 a second footage.
- **Never `deshake`.** ffmpeg's built-in one-pass filter was used where
  libvidstab was missing, which is Homebrew's plain ffmpeg on a Mac. Tyler, 20
  Dec 2026: "steady doesnt work. it actually made it worse". Now an ffmpeg
  without libvidstab fails with a sentence saying so.
- **On a Mac** it needs `brew install ffmpeg-full`, which the worker finds by
  itself (`steadyFfmpeg`). The live server's Alpine ffmpeg has libvidstab.
  Run `brew upgrade ffmpeg` straight after: the install updates libraries the
  plain ffmpeg shares, and 8.1.1 would not start until it was updated too.

Measured on 20 Dec 2026 on four parts of the Yonge Street walk (720p, 60 a
second). Sway is how far the picture wanders from a smooth path, in pixels of a
960 wide frame. Jerk is how much its movement changes from one frame to the next.

| Part of the file | As shot | deshake | vidstab at 15 | vidstab at 30 |
|---|---|---|---|---|
| 4:30, sway | 3.3 | 4.5 | 2.7 | 2.1 |
| 6:40, sway | 12.7 | 13.9 | 12.0 | 10.8 |
| 1:30, sway | 25.7 | 25.4 | 24.7 | 23.2 |
| 3:20, sway | 2.4 | 3.1 | 1.9 | 1.7 |
| 4:30, jerk | 0.2 | 2.1 | 0.2 | 0.2 |

The picture grows 1% to 6% at 30. Smoothing for longer grows it more, up to 22%
at 90, and adds tilt. A big swing or a fast turn, as at 1:30, is only softened.

- **Size and scrubbing:** at most 1080 pixels on the shorter side, which is
  as big as any export draws, at H.264 quality 20. It has a keyframe every
  second so the editor can scrub it, and the original's sound re-encoded
  alongside.
- **Reading the original:** a part is read straight from storage, only that
  part, or from this server's disk if the original is already there. The 16GB
  original of a walk is never downloaded for a part. A whole-file copy reads
  the original through the file cache, as the smooth copy does
  ([big-files.md](big-files.md)). Both get twice the smooth copy's time limit
  for their length, because the video is read twice.

## When it fails

The switch says why, in place of the "Steady copy generation failed" it said
until 8 Dec 2026, when two failed walk copies on the live site left no
reason anywhere: "it ran out of time after 30 minutes" when a pass ran its
whole time limit, "ffmpeg was stopped before it finished" when something
else stopped it (such as running out of memory), otherwise ffmpeg's last line, such as "Error opening input
files: Server returned 404 Not Found", with any storage address taken out
(`steadyFailure`). The worker's log now records every failed try of every
kind of job, with its whole reason.

## Exports

- **The picture and the sound come from the steadied copy**, which carries
  the original's sound unchanged, at the same times.
- **An export waits for the copy.** One asked for while the copy is still
  being made fails with the sentence "A steadied copy is still being made for
  a clip with Steady on. Export again once it is ready, or turn Steady off on
  that clip." It never quietly draws the shaky original. A failed copy gives
  its own sentence pointing at Try again.
- **A failed copy reads as sentences.** The clip's ⋮ says "The steadied copy
  could not be made." then the reason as a sentence of its own, then "The
  clip plays as shot." (`asSentence`, `src/lib/video/as-sentence.ts`), so a
  reason ending in a full stop never reads "ready..". A sign-in that ran out
  says "Please sign in again", never its code. Tools → Trim clips shows the
  same, with the clip's times, for every copy that failed, and a Shaky row
  steadied there stays listed until Keep or Cut ([review-list.md](review-list.md)).

## Not included

Steadying every upload automatically, and a strength slider.
