# A Media file in the player

A click on a video or a picture in the editor's Media panel shows it in the
player in place of the timeline (Tyler, 5 Dec 2026, Misc 5: "Clicking on the
media can play the video in the player and clicking on the timeline changes
the video or clicking on anywhere unselect the media video to go back to
timeline video"). It is for looking at a file before it goes into the edit.
Nothing about the edit changes.

## What shows

- **A video** plays from its start with its sound, at its own shape, as big
  as the stage allows. Its tile or row in the Media panel is picked: a ring
  round a tile, a shaded row in the list.
- **A picture** shows still at its own shape, with nothing to play.
- **A sound** never goes to the player. Its card and row keep their own play
  button, and a press on a sound counts as a press anywhere else (below).
- **The timeline stops** when a file shows, and its picture stays laid out
  underneath, hidden, so going back to it is instant.

## The time bar under the picture

A video has a time bar of its own right under the picture, as wide as the
picture (Tyler: "Media preview gets its own timeline bar so we can jump to
different time in the video"). A click jumps there, a drag scrubs, and the
arrow keys step a tenth of a second. It follows the video every frame while
it plays. It is the shared `Slider`.

## The bar under that

The bar with play, the frame steps, the time and the speed drives the file
while one shows: the time reads the file's own place and length, and the
speed starts at 1× for each file. Make a thumbnail from this frame and the
shape dropdown belong to the edit, so they step out until the timeline is
back. Over a picture the bar keeps its room with nothing in it, so the stage
does not jump. Space plays and pauses the file, never the timeline.

## Going back to the timeline

- **A press anywhere else** goes back: the timeline, the left menu, the
  right panel, the Media panel's header or a sound.
- **Escape** goes back.
- **Dropping a file on the timeline** goes back, so the new clip shows.
- **A press on the player, its two bars, or another video or picture in the
  Media panel** keeps the player. Another file takes the place of the one
  showing. Each of these is marked `data-keeps-media-preview`.
- **Deleting the file showing** goes back.

## The code

- `MediaPreviewPlayer` in
  `src/components/video-editor/media-preview-player.tsx` draws the file and
  its time bar over the stage.
- `MediaPreviewTransport` in `src/lib/video/media-preview-transport.ts`
  answers the same calls as the timeline's clock (play, pause, seek, speed,
  time), so one bar drives either. The `<video>` is the only record of where
  the file is.
- `StudioStage` in `src/components/video-editor/studio-stage.tsx` picks which
  one the bar drives, and `useBackToTimeline` there handles the press, Escape
  and Space.
- The file showing is `previewMedia` in the editor's store
  (`src/components/video-editor/editor-store.ts`). It is never saved, so a
  reload opens on the timeline.
