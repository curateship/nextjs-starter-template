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
- **A typed time stays as typed.** Trimming a clip before it, or exporting
  with an intro, does not move it, so check the times after changing the cut.
  The one exception is Clip preview: when the preview at the start grows or
  shrinks, every time moves with it, and "00:00 Highlights" heads the list
  once the preview is 10 seconds or longer ([clip-preview.md](clip-preview.md)).
- **YouTube's rules are not checked.** It splits the play bar only when the
  first line is 0:00, there are at least 3 lines, and each lasts 10 seconds
  or more.

## How a time is written

Whole seconds rounded down, "1:35", or "1:02:03" once an hour has passed,
which is how YouTube reads them (`chapterTime` in
`src/lib/video/youtube-chapters.ts`, which keeps its old name).
