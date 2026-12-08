# Timestamps

A timestamp is a line like "0:40 The trick" in a video's YouTube description.
YouTube uses the lines to split its play bar into parts. They are typed into
the description's words, with Insert putting in the playhead's time
([youtube-description.md](youtube-description.md)).

The word on screen is always timestamp, never chapter. Tyler, 5 Dec 2026:
"Actually why do we need chapters? I dont even know what that is. Isnt
timestamp the same thing?", then "1": remove both old cards and say
Timestamps everywhere.

## Typed, never made from the pins

Tyler, 5 Dec 2026: "why do we need a timestamp rail when we already ahve the
insert button in disriptiopn? seems redundent", then "just remove the
timestamp rail and keep insert as is", then, of the list of pin lines under
the words, "why is this still here". So:

- **There is no Timestamps tab** in the left menu.
- **There are no pins** anywhere in Content ([timeline-markers.md](timeline-markers.md)).
- **A click on a time** in the description, such as "1:44", moves the
  playhead there (Tyler: "is it possible to click on the timestamp and it
  select on the timeline?").
- **The description is only what is typed,** in the editor's Description (Tools panel),
  in an export's Copy description, and in what Send to Promo carries.
- **A typed time follows its footage.** See below.
- **YouTube's rules are checked** as the words are typed. See below.

## Times follow the cut

A typed time points at a moment of the footage, so when an edit moves that
footage, the time moves with it, the way a subtitle follows the clip under it
(`src/lib/video/timestamps-follow.ts`, kept running by `use-cut-timestamps.ts`).
Cutting a stretch before "12:40 Union Station" moves it up by the length cut.

- **A time inside a stretch that gets cut** lands where the footage picks up
  again. Tyler, 8 Dec 2026: "Moves to the cut".
- **0:00 always stays 0:00,** because YouTube needs the first time there.
- **A time over a gap** keeps its distance from the clip after it.
- **It runs after every finished edit,** Undo and Redo included, in the
  owner's editor only. A drag still under way waits for the edit that ends it.
- **The Clip preview moves the times itself** when the preview at the start
  grows or shrinks, and "00:00 Highlights" heads the list once the preview is
  10 seconds or longer ([clip-preview.md](clip-preview.md)). An edit that
  changes the preview's length is left to it.
- **Undo does not take a time back out of a cut.** A time moved to the cut
  stays there after Undo, because the moment it named was gone when it moved.
  Check those by hand.
- **A whole-timeline restore** (going back to an earlier save) is followed like
  any edit.
- **Only the minutes and seconds change.** The words after the time, and the
  way the time was written ("01:30" or "1:30"), stay.

## YouTube's rules, checked

YouTube splits the play bar only when the times follow its rules, and says
nothing when they don't. Under the Description box, **Needs fixing** with a
count lists each line that breaks one, and why
(`src/lib/video/timestamp-check.ts`):

- The first time is not 0:00.
- There are fewer than 3 times.
- A time is less than 10 seconds after the one above it, or comes before it.
- A time is past the end of the video, or less than 10 seconds before it.

Pressing a line moves the playhead to its time. The check only warns: it never
changes the words and never stops an export. A description with no times says
nothing.

## How a time is written

Whole seconds rounded down, "1:35", or "1:02:03" once an hour has passed,
which is how YouTube reads them (`chapterTime` in
`src/lib/video/youtube-chapters.ts`, which keeps its old name).
