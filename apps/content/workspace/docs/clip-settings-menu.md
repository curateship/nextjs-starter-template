# A clip's ⋮ (Clip settings)

A video, picture or sound clip's panel on the right has a ⋮ in its header,
last after the collapse-all button (Tyler, 5 Dec 2026: "Add a 3 dot dropdown
here and move things in there that make sense like the loop card, the speed,
steady", then "move the footage into the dropdown as well"). Text, shapes,
blurs, stickers and timers have no ⋮.

It is the Admin 3 panel design's record ⋮: one Settings tab of grouped grey
lists, 20.4rem wide, where every change saves as it is made. The tab was
called General until 1 Jan 2027; the first tab of every ⋮ is Settings.

## What it holds

- **Footage:** one **Replace media** row with a small thumbnail of the
  clip's file on its right (a video's first frame, the picture, or a note
  for a sound; Tyler, 5 Dec 2026: "dont need to see the full image. just a
  small thumb here to replace"). It closes the ⋮ and opens the library.
  Every one of the three kinds has it.
- **Playback**, on video and sound clips only:
  - **Speed** shows the speed ("1.5x") and opens a small box with the
    slider, the footage used and the room it takes on the timeline
    (`clip-volume-and-speed.md`).
  - **Loop**, a switch, on a clip whose file length is known
    (`clip-loop.md`).
  - **Steady**, a switch, on a video from Media. While the steadied copy is
    being made, or if it failed, a line under the list says so, with Try
    again (`steady-shaky-footage.md`).
  - **Clean up grain**, on a video from Media: Off, Light, Medium or Strong,
    on every video clip picked ([clean-up-grain.md](clean-up-grain.md)). Its
    own line under the list says when the preview's copy is being made or
    failed.

## The frame cards

Where the clip sits in the frame is three cards, Layout, Fit and Picture in
picture, in [clip-frame-cards.md](clip-frame-cards.md).

## No Timing card

A clip's panel has no Timing card (Tyler, 5 Dec 2026: "Remove the timing
card"). It only showed where the clip starts and how long it runs, which the
timeline shows by the clip's place and length.

## The code

`src/components/video-editor/clip-settings-menu.tsx` (the ⋮) and
`clip-settings-menu.test.tsx`.
