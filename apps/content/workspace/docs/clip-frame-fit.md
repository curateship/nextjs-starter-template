# Fitting a clip to the frame

A project has one shape and a clip has another. A phone recording is tall, a
camera recording is wide, and a reel is usually 9:16. The clip has to give
something up to meet a frame it is not the same shape as, and this setting is
the choice of what. It is the **Fit** card in the inspector on the right, as
two tiles, Show it all and Fill the frame, on a full-frame video or picture
clip (see [clip-frame-cards.md](clip-frame-cards.md)). A clip smaller than the
frame always fills its box and has no Fit card. Sound has no picture and text is drawn at the
size it is written, so neither gets the choice.

## The two choices

**Fit inside** shrinks the picture until the whole of it is inside the frame.
Nothing is lost. The frame is bigger than the picture in one direction, and
what is left over is black. A 1920x1080 recording in a 1080x1920 reel comes out
1080 wide and 608 tall, sitting in the middle with 656 pixels of black above it
and 656 below.

**Fill the frame** grows the picture until it covers the frame in both
directions and cuts off whatever hangs over the edge. No black anywhere. That
same 1920x1080 recording becomes 3413x1920, and the middle 1080 columns are
kept. 1166 pixels are cut from the left and 1167 from the right, so roughly two
thirds of the width of the shot is gone.

Filling starts from the middle, and the crop can be slid. That is the trade,
and it is why the choice is per clip rather than per project.

## Which part of a filled clip shows

A wide shot filling a tall frame keeps only a third of its width, and the
person you filmed is not always in the middle third. So a filled clip has a
crop spot.

- **Dragging it:** pick the clip on the timeline, then drag the picture
  sideways in the preview. The part that stays on screen follows the pointer.
  A clip that is not picked never moves when pressed, so a stray click on the
  preview changes nothing.
- **No slider:** the card had a **Which part shows** slider until 5 Dec
  2026. Now the Fit card says "Drag the picture in the player to choose what
  shows" while Fill is picked, and dragging is the only way. Every filled clip
  starts in the middle.
- **One number, either way:** a filled picture only ever hangs over the frame
  in one direction, so the same number slides a wide shot left and right in a
  tall frame and a tall shot up and down in a wide one.
- **What is saved:** `fillFocus`, 0 to 1. The middle saves nothing, so a
  project made before this reads and exports exactly as it did.
- **Fit inside ignores it:** a fitted clip has nothing hanging over the edge
  to slide.
- **How both ends draw it:** the preview sets CSS `object-position` to the
  same share across and down. The export moves ffmpeg's `crop` to
  `(iw-ow)*share:(ih-oh)*share`. Along the side with no overflow both of those
  are zero, which is why one number is enough
  (`frameFitFilter` in `src/lib/video/clip-frame-fit.ts`).
- **Checked against a real export:** a wide clip, white on its left half and
  black on its right, filled a tall frame. With the spot at 0% the exported
  frame averaged above 230 out of 255 (white). At 100% it averaged under 25
  (black). The test is `src/server/video/render-editor-features.test.ts`.

## Size, for pictures and videos

A picture or video clip smaller than the frame has a **Size** slider in its
Picture in picture card, from 10% to 95%, and four corners to drag in the
player ([clip-frame-cards.md](clip-frame-cards.md)). Full size is the Full
frame tile. Below 100% the clip is smaller than the frame and can be dragged
around the preview like text. This is how a picture sticker arrives, at 30%
(see [stickers.md](stickers.md)), and how a face sits in the corner of a screen
recording (see [video-on-video.md](video-on-video.md), which also covers the
splits).

- **What the number means:** the picture is first fitted or filled as above,
  then shrunk to that share of the frame. At 30%, a square logo fitted inside a
  1080x1920 reel is 1080 wide, then shrunk to 324 wide.
- **Where it sits:** the middle of the picture goes where it was dragged,
  saved as `x` and `y` from 0 to 1, the same two numbers text uses. A picture
  that has never been dragged sits in the middle.
- **At 100% nothing changes:** the picture fills its frame in the middle as it
  always has, cannot be dragged, and nothing new is saved. Every project made
  before this looks and exports the same.
- **Videos too, since 30 Oct 2026:** a video used to stay the whole frame,
  because the preview plays every clip of one file through one shared player.
  That player only ever shows one clip of its file at a time, so the playback
  loop now places it from whichever clip that is, the same way it already set
  fit and colour per clip.
- **Where it lives:** `src/lib/video/clip-size.ts`. The export shrinks the
  fitted clip last, after colour and movement, and overlays it with its
  middle on the same spot (`src/server/video/render.ts`). The preview gives the
  picture a box of the same size in the same place
  (`src/components/video-editor/editor-preview.tsx`).
- **Checked against a real export:** a picture dragged to 25% across and 71%
  down at 40% size came out of the export 432 pixels wide out of 1080, with
  its middle at 270 across and 1362 down out of 1920. That matches the
  preview.

## Fit is the default, and it stays the default

A clip with nothing saved fits inside. Two reasons.

Every project made before this setting existed has no value on any clip, and
those projects looked the way they looked. Reading an absent value as fit is
what keeps an old export and a new export of the same project identical. The
saved file matches too: choosing **Fit inside** removes the value rather than
writing `"contain"`, so a project saved today and one saved last year are the
same JSON.

The other reason is that fit never destroys anything. Black edges are ugly and
obvious, and someone who does not want them can see them and press one button.
A default that quietly threw away two thirds of every wide shot would be harder
to notice and impossible to undo after the fact.

## Where it lives

`src/lib/video/clip-frame-fit.ts` holds the two values, the reader that turns an
absent or unknown value into `contain`, and the ffmpeg filter. Three places use
it and none of them decides anything for itself.

- `src/lib/video/timeline-schema.ts` takes the allowed values from that file, as
  an optional `fit` on a clip. A saved value that is neither `contain` nor
  `cover` fails the whole timeline rather than being quietly corrected.
- `src/server/video/render.ts:621` builds one ffmpeg stage from it per visual
  clip. Fitting is `scale=W:H:force_original_aspect_ratio=decrease`. Filling is
  `increase` followed by `crop=W:H`.

  The crop looks redundant and is not. `increase` leaves the picture longer
  than the frame on one side, and for a still frame that costs nothing, because
  the overlay that draws it clips the overflow anyway. The slide transition is
  where it shows. The slide moves the picture by an amount measured from the
  picture's own width, so an uncropped 3413-wide picture travels 2246 pixels in
  the time a 1080-wide one travels 1080. Halfway through a slide into a filled
  16:9 clip, the cropped picture covers 540 of the frame's 1080 columns and the
  uncropped one already covers all 1080. The slide arrives early and the blend
  is lost.
- `src/components/video-editor/editor-preview.tsx` sets CSS `object-fit` to the
  same word. A picture clip gets it on its own element. A video gets it written
  once a frame by the playback loop, because clips of the same file share one
  `<video>` element and two clips of that file may be set differently.

The preview and the export use the same rule, so a frame paused on screen and
the same frame in the finished file line up.
