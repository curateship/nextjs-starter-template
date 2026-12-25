# Closing gaps

Taking footage out of a walk leaves no hole. Deleting a clip, trimming its
start or end, or dragging it along its lane closes the gap it leaves, and
everything after moves up (`src/lib/video/close-gaps.ts`, used by the editor
store's delete, trim and move).

Tyler, 8 Dec 2026, of which lanes move: "Every lane but music". So text,
stickers, pictures and subtitles move with their footage, and the background
music stays where it is, cut to the video's new end.

## What closes

- **Delete,** one clip or a pick of them: each stretch closes, the latest first.
- **Trimming a clip's start or end** closes the stretch taken off, on release.
  Pulling an edge back out opens room again, and the clips after move later.
  The drag itself shows the old place; the move happens when you let go.
- **Dragging a clip along its own lane** closes the place it left and opens
  room where it lands. Text and stickers wholly over it go with it. It lands
  on the nearest clip edge.
- **Close gaps** in the Export window closes every gap at once (below).

Several files dragged in from Media do the opposite: they open room where they
land, and what moves later is what moves up when a gap closes
([media-panel.md](media-panel.md), "Dragging several files").

## What never moves

- **The music lane** (the lane that ducks under speech).
- **An ads lane, and a locked lane.**
- **A gap still covered by other footage.** A clip on another lane over the
  same stretch (a cutaway) is still playing there, so nothing closes.
- **Clip preview clips,** which belong to the preview at the start
  ([clip-preview.md](clip-preview.md)).
- **A group of clips dragged together** moves as it always has.

Text, stickers and stills that straddle a closed stretch get shorter. A video
or sound clip straddling it is cut in two, and a piece shorter than the
shortest clip is dropped.

Each delete, trim, move or Close gaps is one Undo step, and the subtitles
follow, as they do for every edit ([subtitles.md](subtitles.md)). The
description's Timestamps follow too ([timestamps.md](timestamps.md)).

## The gap warning before export

The Export window lists gaps with nothing playing under **Before you export**:
"2 gaps with nothing playing, at 3:10 and 7:45". Each time moves the playhead
there, four are named and the rest counted, and **Close gaps** closes them all
as one Undo step. The export can still go ahead
(`src/components/video-editor/export-checks.tsx`), so the warning uses the
timeline's warning colour, never the red of an error.

The Ads track never moves with an edit, so an ad past a gap holds that gap
open. When gaps are still there after Close gaps, the error says so and names
the Ads track: "1 gap stayed, because the ads on the Ads track never move with
an edit. Move or delete the ads after it, then press Close gaps again."
(`gapsLeftMessage`).
