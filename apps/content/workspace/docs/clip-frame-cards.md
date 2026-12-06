# A clip's frame cards: Layout, Fit, Picture in picture

A video or picture clip's place in the frame is set from three cards in its
right panel (Tyler, 5 Dec 2026: "The UX for the frame needs to be reworked.
Its too confusing", then picking all ten ideas offered; the task is
`workspace/tasks/Misc/frame-card-rework.md`, and the mock he OKed is
https://claude.ai/artifact/4i7NhSpFmaGcTSDQcLNy7a). A clip shows Layout and
one of the other two, never both, so nothing on screen does nothing.

## Layout, always first

Four tiles, each a small drawing of the frame: **Full frame**, **Corner box**,
**Top and bottom**, **Side by side**. The clip's current layout has a black
outline. What each tile sets is in [video-on-video.md](video-on-video.md).

- **Which tile is picked** is read from the clip (`currentVideoLayout` in
  `src/lib/video/video-layouts.ts`): full frame when it is not smaller than
  the frame, Corner box when it is shrunk (wherever it was moved, however big,
  any shape), and a split when it fills the top or left half. A clip dragged
  out of its half picks none.
- **Any shrunk clip lights Corner box,** a picture sticker in the middle
  too, as the mock Tyler OKed showed (a resized corner box stays lit). The
  task had said a clip sized to none of the four lights none.
- **Pressing a tile again** puts the clip back as that tile sets it, so a
  moved or resized corner box goes back to 30% in the corner.
- **In a split** a line says the clip on the lane below fills the other half.

## Fit, for a full-frame clip

Two tiles: **Show it all** (black bars at the edges) and **Fill the frame**
(crops the edges). See [clip-frame-fit.md](clip-frame-fit.md). The "Which part
shows" slider is gone: with Fill picked, a line says "Drag the picture in the
player to choose what shows", which sets the same number.

## Picture in picture, for a clip smaller than the frame

- **Back to full frame**, a button at the top of the card, puts the clip back
  to the whole frame in one undo step. It sits in the card rather than its
  header, because the card's header belongs to the shell's `InspectorCard`,
  which has no place for a button.
- **Size**, 10% to 95%, only on a shrunk clip. A split's clip is the size of
  its half and has none. It stops at 95% so a drag never turns it into a
  full-frame clip; Back to full frame or the Full frame tile does that.
- **Shape**: Rectangle, Rounded, Circle, as tiles. Corner size shows only
  under Rounded. Circle makes the box the biggest square the clip's box holds,
  so a circle in a split stays in its half. Leaving Circle gives the box back
  as its layout sets it: the whole half in a split, the frame's shape
  otherwise.
- **Border**: a tick card (`OptionCard`). Ticking it unfolds the colour and
  thickness.
- **Nothing moves the clip.** A shape or border only exists here, on a clip
  already smaller than the frame, so neither ever shrinks a full-frame clip
  into the corner, as the old card did. Both set the clip to Fill, since a
  smaller clip always fills its box (Tyler: "No, it fills its box").

## Resizing in the player

A picked clip that has a Size (a shrunk one, not a split) shows four small
white squares on its corners in the player while it is on screen. Dragging
one grows or shrinks the clip evenly about its middle, so it keeps its shape
and a circle stays a circle (Tyler: "Keeps its shape"). The Size slider
follows. One drag is one undo step, and it stops at 10% and 95%.

## The code

`src/components/video-editor/frame-cards.tsx` (the three cards),
`picture-resize-handles.tsx` (the corners, drawn by `editor-preview.tsx`),
`currentVideoLayout` and `resizesInPlayer` in `src/lib/video/video-layouts.ts`.
Tests: `frame-cards.test.tsx` and `video-layouts.test.ts`.
