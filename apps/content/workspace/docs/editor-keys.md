# Keys in the editors

What the video editor does with each key, what happens to a change when you
leave the page, and what a failed save does. The carousel and thumbnail
editors' own keys are at the end.

New keys use Cmd, never Control. Tyler's own keyboard setup uses Control, and
the video editor's first keys were taken out on 19 Oct 2026 for that clash
(carousel-slide-order.md). Cmd+C and Cmd+V are older than that rule and
still answer Control too; Tyler left them as they are (12 Dec 2026).

## The video editor's keys

- **Space** plays and pauses. With a file showing in the player, it plays the
  file instead (media-preview.md). On the six dots of a row in a list, reached
  with Tab, it picks the row up or puts it down, and on a dropdown it opens it.
  Neither plays the video. After a mouse drag it plays as usual.
- **Left and Right arrows** step one frame back or forward. **Shift** with an
  arrow steps one second. **Home** goes to the start and **End** to the end.
  With a file showing in the player, they step the file.
- **Cmd+Z** undoes and **Shift+Cmd+Z** redoes, the same as the Undo and Redo
  buttons.
- **Cmd+A** picks every clip on the timeline, on locked lanes too, as a box
  drawn over them would (timeline-box-select.md).
- **Cmd+C** copies the picked clips and **Cmd+V** pastes them at the playhead
  (copy-clips-between-projects.md).
- **Delete** or **Backspace** deletes the picked clips. A click on a subtitle
  block lets go of them first (subtitles.md).
- **Escape** lets go of the picked clips and puts the cut tool away.
  Pressed in the middle of a drag, it puts the clip back where it was and
  keeps no undo step instead. That holds for moving or trimming a clip on
  the timeline, for a fade's handle and a subtitle block, and on the picture
  for moving a picture or words, sliding a filled clip's crop, moving a shape
  and resizing from a corner. The Thumbnail editor does the same with a move,
  a resize, a tilt and an arrow's end (thumbnails.md).
- **I** and **O** mark a stretch for the Review list (review-list.md).
- **P** adds the clip being previewed (clip-preview.md).

### What one Undo takes back

- **A click is one step:** each click on a text clip's Outline, Highlight box,
  Font or Entrance.
- **A run is one step:** typing in one box, or dragging one slider or colour.
  A pause of 0.6 seconds (`ONE_STEP_WITHIN_MS` in `src/lib/video/one-step.ts`),
  another box, another clip or an Undo starts the next one. A social sticker's
  comment, name and Link in bio words count too, and the sticker's size goes
  back with them. The carousel and
  Thumbnail editors count the same way.
- **Your pick stays:** after Undo or Redo a picked clip is still picked, unless
  that step took the clip away.

### Whose key it is

A key belongs to where it was pressed first:

- typing in a box keeps every key there, so Cmd+Z undoes the typing;
- an open window, menu or list keeps its keys, so Escape on a clip's menu
  closes the menu and leaves the picked clips picked, and Delete with a menu
  open deletes nothing;
- the arrows stay with a slider, tabs, a choice, a number box or a closed
  dropdown that has them, so they move that control and not the playhead.

`keyBelongsElsewhere` in `src/components/video-editor/editor-keys.ts`
decides this for the editor, the media preview and the P key alike.

### Tooltips say the key

The buttons that have a key show it after their name, fainter: Undo ⌘Z,
Redo ⇧⌘Z, Delete the selected clips ⌫, Copy ⌘C, Paste ⌘V, Back one frame ←,
Forward one frame → and Play Space. A screen reader hears the same key from
each button's `aria-keyshortcuts`. The `keys` prop of `Hint`
(`src/components/video-assets/hint.tsx`) draws it.

## The time under the picture

- **Paused, it shows the frame**: "1:23.12" is frame 12 of that second. The
  frames count at 30 a second, the same step the frame buttons and arrows
  take, so every step changes what you read. Playing, it shows "1:23". On a
  phone it never shows the frame: the bar has no room for it there.
- **On a phone the bar takes two rows**, with Shape on the second, rather than
  running past the edge of the screen. It leaves out the thin lines between
  its groups there.
- **Pressing it opens a box** to type a time: "95" is 95 seconds, "12:40" is
  minutes and seconds, "1:02:15" adds hours, and "1:23.12" is read the way
  the paused time writes it. Enter goes there. Escape, or a click anywhere
  else, leaves the box. A time past the end goes to the end. Anything else
  says "Type a time like 95, 12:40 or 1:02:15." and keeps the box open.

## On the timeline

- **The mouse wheel zooms** the timeline in and out and keeps the moment under
  the pointer where it is (Tyler, 20 Dec 2026: "I want to be able to use the
  mouse wheel to zoom in and out the timeline"). Wheel up goes closer. A
  two-finger swipe up or down zooms too, because a browser cannot tell it from
  a wheel (Tyler picked "Zoom too", 20 Dec 2026). A pinch, or Cmd and the
  wheel, still zooms, and the page itself never does.
- **Sideways scrolls:** a two-finger swipe sideways, or Shift and the wheel. A
  swipe that starts sideways stays sideways, so a wobble in it never zooms.
- **Over the track names** on the left, the wheel scrolls the tracks up and
  down. That and the scrollbar reach tracks that do not fit.
- **While the mouse button is held** the wheel does not zoom, so a clip or a
  box being dragged stays under the pointer.
- **While the video plays, the timeline turns the page** when the playhead
  reaches the right edge, so the playhead stays in view at any zoom.
  Scrolling sideways by hand, or zooming with the wheel, stops this until the
  next Play.
- **The playhead drags from anywhere on it**, its head or its line, over the
  clips too (Tyler, 20 Dec 2026: "drag by hovering at anywhere on the
  playhead"). The pointer turns into a hand within 3 pixels of the line. A
  click on the line without dragging moves nothing, and the picked clips stay
  picked. Two places leave the line alone: with the cut tool on, where it
  would take every cut's click (cut-tool.md), and where the line is scrolled
  behind the track names.
- **Dragging the playhead** shows its time, with the frame, beside its head.
  Near the right edge the time sits on the left of the head instead.
- **Trimming a clip's edge** shows the frame at that edge in the picture: the
  first frame kept when the start is dragged, the last when the end is. On
  letting go, the playhead goes back to where it was. Dragging an end out
  past where the clip ended shows what the timeline holds there until you
  let go, because the clip only grows on release.
- **A clip's length** in its corner counts as its edge is dragged. Under a
  minute it reads "12.3s"; from a minute on it reads "30:43".
- **Two lanes of one kind** are told apart: the first is "Audio", the next
  "Audio 2", counting from the top. The lane's tooltip says it.
- **A clip name cut short with "…"** shows whole on hover. A name that fits
  has no tooltip.
- **The playhead has no tooltip.** "Drag playhead" said what its shape
  already shows.
- **The playback speed** is kept with the rest of the view
  (remembered-view.md).

## Full screen

The button after Forward one frame puts the picture alone on the whole
screen, with the browser's own full screen. Escape comes back. Space and the
arrows still play and step. The bar under the picture stays behind, because
its menus open outside the picture and could not show over it. A browser
that cannot put a box full screen, as on an iPhone, gets no button, and
neither does a phone, where the bar has no room for it (as with Guides).

## Letting go of the picked clips

A click on the empty part round the picture lets go of the picked clips
(Tyler, 20 Dec 2026: "Clicking anywhere on the empty part outside the
player"), as Escape and a click on empty lane space do. The picture, its Play
button, the bar under it and the right panel keep them picked.

## Several clips picked

With two or more clips picked, the right panel's cards still change one clip,
the last one picked. A line at the top says so: "Changes go to DJI_0005 only.
5 clips picked." Moving, copying and deleting still take the whole group.

## The browser tab

The tab reads the open video's name, or in the carousel editor the carousel
it opened on, so two editor tabs tell themselves apart. Renaming the video in
the editor's header renames the tab at once. A carousel renamed in its
Carousels panel keeps the old name in the tab until the page is opened again.
A video rename that fails puts the old name back in the header and says why.

The name is there from the first paint, on a fresh load or a reload as
well as after coming from a project or the Drafts list. The shell writes the
tab title only when the app name is edited in Settings
(`docs/shell/user-interface.md`, "The browser tab's title").

## Leaving with a change unsaved

The editor saves 1.5 seconds after a change, the carousel editor 1.2, the
Thumbnail editor 0.7. Closing the tab or reloading inside that wait, or while
a save is still on its way, makes the browser ask first. Going back to a list saves at once and asks
nothing. A change undone before it was sent is no change: the tab stops
asking, and going back to a list sends nothing.

A window that stopped saving because another one saved first
(two-windows.md) is different in each editor:

- **Video editor:** it never asks, because its work is kept as a new video.
- **Carousel editor:** it asks only until its work is kept as a new carousel.
- **Thumbnail editor:** it keeps asking, because it keeps no copy.

A draft post on X or LinkedIn and a Medium article ask the same way while
their words wait to be saved or a save of them failed
(`src/components/content-app/use-ask-before-leaving.ts`).

## A save that fails

A save that fails is tried again by itself: after 5 seconds, then 15, then
once a minute until one goes through, and at once when the browser is back
online. The error message has **Try again** for not waiting. Beside the
video's name, a red cloud says "Not saved. Trying again"; pressing it tries
now. It goes as soon as a save goes through, or once the change is undone
back to what is stored, since then there is nothing left to send.

Nothing is tried again when the save was refused because another window
saved first (two-windows.md), or when a guest's time is up
(video-project-guests.md): both stop the window instead.

The carousel and Thumbnail editors try again on the same times and show the
same red cloud. The times are in one place, `SAVE_RETRY_AFTER_MS` in
`src/components/content-app/use-save-retry.ts`.

## The carousel and thumbnail editors

- **Carousel:** Cmd+A picks every layer on the slide that a click could
  pick, so hidden and locked layers stay out. With no layer picked, Left and
  Right go to the slide before and after, as the pager's arrows do, and
  leave nothing picked so the next press goes on through the slides. With a
  layer picked, the arrows move it, as before (carousel-slide-order.md).
- **Thumbnail:** Cmd+A picks every layer that is not hidden or locked
  (thumbnails.md).

## The code

- `src/components/video-editor/editor-keys.ts`: whose key it is, Cmd without
  Control, where the arrows, Home and End move the playhead, and the 30
  frames a second. Tested in `editor-keys.test.ts`.
- `src/components/video-editor/studio-editor.tsx`: the editor's key handler,
  the Not saved marker and the tab renaming with the video.
- `src/components/video-editor/editor-provider.tsx`: the leave warning and
  the save that tries again.
- `src/components/video-editor/studio-stage.tsx`: the time box, the frame in
  the paused time, Full screen and the click round the picture
  (`letGoOutsidePicture`).
- `src/components/video-editor/studio-timeline.tsx`: the wheel's zoom
  (`useWheelZoom`), following the playhead, dragging it by its line
  (`ClockPlayhead`), its time, the trim frame, the live length, lane numbers
  and the full clip name.
- `DROP_LAST_STEP` in `editor-store.ts` drops the undo step a resize started
  when Escape ends it.
- `formatClipLength`, `formatClockWithFrame` and `parseTypedTime` in
  `src/lib/video/timeline-utils.ts`, tested in `timeline-utils.test.ts`.
