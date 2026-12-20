# The cut tool

The scissors in the timeline's toolbar, "Split with the cut tool", turns the
cut tool on and off (`studio-timeline.tsx`). It starts off every time the
editor opens ([remembered-view.md](remembered-view.md)).

- **The pointer is a pair of closed scissors pointing down**, and the tip of
  its blades is the exact spot a click cuts at (Tyler, 5 Dec 2026: "the tip
  of the icon should be the point that cut the clip";
  `CUT_CURSOR` in `src/lib/video/timeline-utils.ts`). It was open scissors
  pointing sideways, cutting where the blades cross, until then.
- **A click on a clip cuts it in two** at the scissors' tip. The right half
  is picked afterwards, and one Undo puts the clip back whole. A clip on a
  locked lane isn't cut.
- **The playhead follows the pointer** over the timeline while the tool is on,
  as when the playhead is dragged, so the picture shows the frame a click
  would cut at (Tyler, 5 Dec 2026: "when I hover over the clip timeline, I
  want live preview where it gets cut. Basically the cut tool acts like the
  drag playhead"). It follows over the ruler and the gaps between clips too.
- **The playhead's line can't be dragged while the tool is on.** The line is
  always under the pointer then, so it would take the click meant to cut.
- **It stays where the pointer leaves it**, as after a drag. A video playing
  pauses while the playhead follows, and plays on from there once the pointer
  leaves the timeline or the tool is turned off.
- **A touch screen has no hover**, so there a tap cuts where it lands and the
  playhead stays put.
- **While the tool is on** a clip can't be dragged, its words can't be
  edited on the timeline, and its fade squares hide
  ([clip-fades.md](clip-fades.md)). A press on an empty spot of a lane still
  drags the playhead.
