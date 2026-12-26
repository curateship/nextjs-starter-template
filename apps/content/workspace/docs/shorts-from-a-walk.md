# Make a Short from a walk

Picked video clips on a wide video's timeline become a new tall video, a
Short, in the same project, opened in the editor at once. The long video is
only read, never changed.

## How it works

- **Pick the clips, then right-click one:** the clip menu's **Make a Short**
  sits under Split at scene changes ([clip-menu.md](clip-menu.md)). Box select
  and Shift-click both pick clips. Right-clicking a clip that is not picked
  picks that clip alone first.
- **While it is made** the row reads "Making the Short…" with a spinner and
  the menu stays open, so a second press can't make "Short 2" by accident.
  The new video opens when it is ready.
- **When it can't be made** the reason is written under the row as the menu
  opens, such as "A Short is at most 3 minutes. These clips run 4:10.", and
  pressing the row does nothing more. A failure on the server still pops up.
- **The stretch:** from the first picked video clip's start to the last
  picked video clip's end. Every clip on every track inside the stretch comes
  along, cut at its edges, the same way an export of part of a video is cut
  (`timelineStretch` in `src/lib/video/export-stretch.ts`).
- **It starts at 0:00:** everything in the stretch moves back by the stretch's
  start.
- **Subtitles come along:** each subtitle line shown inside the stretch is
  kept, cut to the stretch, and moved back with it.
- **Tracks left empty are dropped,** so the Short has no empty rows.
- **Tall, 9:16:** every full-frame video and picture is set to Fill from its
  middle (Tyler, 9 Dec 2026: "Middle, slide by hand"). Slide each one by
  dragging the picture in the player, the same as any filled clip
  ([clip-frame-fit.md](clip-frame-fit.md)).
- **Small pictures keep their place:** a picture or video with its own size
  or box, such as picture-in-picture, keeps its size and spot.
- **The name:** the long video's name and a number, such as "Young street
  walk Short 1", then "Short 2" for the next one made from the same video.
- **What carries over:** the progress bar, the frame rate, and what any
  duplicate carries ([project-videos.md](project-videos.md)). Review marks
  do not, because their times belong to the long video, and nor does the end
  screen backdrop, because a Short has no end screen.

## When it says no

An error message says why, and nothing is made:

- **No video clip picked:** "Pick at least one video clip first." Words and
  sound alone make no Short.
- **The video is already tall:** the menu item is not offered on a 9:16
  video. A request sent anyway says "This video is already tall, so it is a
  Short as it is."
- **Longer than 3 minutes:** YouTube's longest Short. The note gives the
  length of the picked stretch, such as "These clips run 3:20."
- **A guest** sent from Project never sees the item, because a guest makes no
  videos.

## What it remembers

- **The long video:** each Short keeps the id of the video it was cut from in
  `video_project_videos.short_of` (`drizzle/0303`). The next Short's number
  counts from it, and a Short's YouTube upload uses it to point back to the
  long video ([youtube/youtube-module.md](youtube/youtube-module.md)).
- **Deleting the long video** keeps the Short. The Short then points nowhere.
- **No intro or outro:** a Short's export never gets the project's intro and
  outro, and its Export window has no switch for them. A wide outro would sit
  letterboxed on a tall Short, and could take it past YouTube's 3 minutes, so
  New post would no longer treat it as a Short.

## The code

- **The rules:** `src/lib/video/short-from-stretch.ts`, with its tests.
- **The server:** `makeShortVideo` in `src/server/video/project-videos.ts`
  cuts the Short from the timeline the editor sends, so the rules hold
  whoever asks.
- **The menu item:** `ClipContextMenu` in
  `src/components/video-editor/remake-clips.tsx`.
