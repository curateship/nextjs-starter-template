# Picking clips with a box and moving them together

In the video editor's timeline, dragging across empty lane space draws a box.
Every clip the box touches is picked. Dragging any picked clip moves all of
them.

Tyler asked for it on 6 Dec 2026, while editing "Rain walk Toronto": "I want
to be able to mass select all the elements in the timeline with mouse
dragging because sometimes I want to select multiple clips to move them". He
then tried a clickable prototype and picked these three answers:

- "Drag on empty lane space draws a box. A click without dragging still
  moves the playhead."
- "The group moves in time and up or down lanes together."
- "The group springs back if any clip would land on another." Replaced on
  8 Dec 2026: "if i mass slect and drag over a clip. it should snap to the
  front of the clip instead of saying it would land on another clip". See
  "Landing against a clip" below.

## Drawing the box

- **Starting it:** press on an empty part of a lane, or on the blank space
  under the last lane, and move more than 4 pixels. Starting under the lanes
  is how a box is drawn from the bottom up when the bottom lane is full
  (Tyler, 6 Dec 2026: "i can only drag it top down and not bottoms up"). A press that doesn't move is a click: it drops the picks and moves
  the playhead to that spot. With Shift or Cmd held, a click keeps the picks.
- **What it picks:** every clip it touches, on any lane, as it grows and
  shrinks. That includes clips scrolled out of view and clips on a locked
  lane.
- **Adding to the picks:** Shift or Cmd held at the press adds to the clips
  already picked. Without either, the box replaces them.
- **Reaching further:** held near any edge of the timeline, the box scrolls
  it, faster the closer it is to the edge.
- **Dropping the picks:** Escape, a click on empty lane space, or a click on
  the empty part round the picture (editor-keys.md).
- **The inspector** shows the last clip picked, as after a Shift-click, and
  says so at its top: "Changes go to DJI_0005 only. 5 clips picked." Its
  cards change that one clip (editor-keys.md, "Several clips picked").
- **Cmd+A** picks every clip on the timeline, locked lanes too, as a box over
  them all would.

### Where a drag still moves the playhead

The box only starts on the lanes. In these places a drag moves the playhead,
as it did before:

- the ruler;
- the playhead's own line, 3 pixels either side of it (editor-keys.md);
- the subtitle lane;
- the lanes with the cut tool on, where the playhead follows the pointer
  ([cut-tool.md](cut-tool.md));
- the lanes on a touch screen, where a drag scrolls;
- the History preview, which picks nothing.

The subtitle lane is never in the box. Subtitles go with the clips under
them ([subtitles.md](subtitles.md)), so they move with the group.

## Moving the picked clips

- **Starting it:** press the middle of one of the picked clips and drag it.
  A picked clip's two edges are its trim handles, so a press there trims. A press on a
  picked clip that doesn't move picks that clip alone. Dragging a clip that
  isn't picked moves it alone, as before.
- **Together:** every clip moves by the same time and the same number of
  lanes. The clip under the pointer snaps to edges, the playhead and beats as
  one clip does. The rest keep their distance from it. Hold Alt to drag
  without snapping.
- **Edges:** the group stops at 0:00 and at the first and last lane it may
  use, rather than going past them.
- **While dragging:** every picked clip on screen shows where it would land.
  If the group can't land there, their outlines turn dashed in the warning
  colour and the pointer becomes a no-entry sign.
- **Letting go:** the whole group lands in one step, and one Undo takes it
  back. The clips stay picked. A group let go where it started says nothing.

### Landing against a clip

A group dragged so a picked clip would land on a clip outside the group snaps
against that clip instead, at the nearest time where every picked clip fits:
just after the clip's end or just before its start. Dragged left over the
clip before it, the group lands butting against its end; dragged right into
the clip after it, it stops just before. When the two are as near as each
other, the group takes the smaller move. The group keeps its own spacing, and
the drag already shows the snapped place while it is held
(`snappedOffset` in `editor-store.ts`).

### When the group springs back

Each reason has its own words in the toast (`GROUP_MOVE_WHY` in
`editor-store.ts`, returned by `planGroupMove` as `why`):

- **No room:** no time on those lanes fits the whole group. It is kept as a
  safety net and should not come up, because past the last clip of every lane
  there is always room. "There is no room for the whole group there, so
  nothing moved."
- **Locked lane:** any picked clip sits on a locked lane, or would land on
  one. "A track in the move is locked, so nothing moved."
- **Ads lane:** any picked clip other than an ad would land on the Ads lane.
  "Only ads go on the ads track, so nothing moved."
- **Pause ad:** the group holds a pause ad. Moving a pause ad re-lays every
  lane after it ([ads.md](ads.md)), so the rest of the group can't keep its
  place. "A pause ad moves every track after it, so drag it on its own."

### Ads in the group

An ad stays on the Ads lane, so a group holding an "over" ad moves in time
only. A moved ad is one placed by hand: Place ads no longer respaces it, the
same as dragging it alone.

## Where it lives

- **Store, `src/components/video-editor/editor-store.ts`:**
  - `planGroupMove` works out where the group lands, or that it can't. The
    drag preview and the `MOVE_CLIPS` action both use it, so what is drawn
    while dragging and what happens on letting go always agree.
  - `SELECT_CLIPS` sets the picks from the box.
- **Timeline, `src/components/video-editor/studio-timeline.tsx`:**
  - `laneDown`, `laneMove`, `laneUp` and `laneCancel` handle the box. The
    ruler and the subtitle lane keep `seekDown` and the rest.
  - `ClipChip` handles the group drag. The other picked clips are moved on
    screen through `ClipElementsContext`.
- **Tests:**
  - `editor-store.test.ts`, "picking clips with a box and moving them
    together".
  - `timeline-box-select.test.tsx`, which presses the real lanes and clips.
