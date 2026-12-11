# YouTube's end screen

YouTube can put a Subscribe circle and one video box over the last 20 seconds
of a long video. The editor shows where those two boxes will land, and the
Export window warns when words or stickers sit under them.

## The guide in the player

- **When it shows:** on a wide 16:9 video, while the playhead is under the end
  screen. A tall video is a Short, and a Short has no end screen.
- **What it shows:** two faint dashed boxes, "End screen video" bottom left
  and a round "Subscribe" bottom right.
- **Never in the export:** the guide is drawn on the player only, like the
  safe box ([../safe-box.md](../safe-box.md)).
- **Guides on or off:** the dashed-square button beside CC under the player
  hides both this guide and the safe box, and shows them again. It shows only
  on a video that has one of them (a wide video, or a tall one with a caption
  platform picked), and not at phone width, where the bar has no room. It
  starts on,
  and this browser remembers it for each person, so a reload comes back the
  same (Tyler, 11 Dec 2026: "Add a Guides toggle"; `usePlayerGuides` in
  `src/components/video-editor/player-guides.ts`).
- **The outro counts:** the project's outro, or the video's own from its
  template, is put on after the timeline at export
  ([../intro-and-outro.md](../intro-and-outro.md)). The end screen covers the
  outro first, so a 5 second outro leaves 15 seconds of the timeline under
  the end screen. An outro of 20 seconds or more leaves none, and the guide
  never shows.

## The warning before export

- **Where:** the Export window's "Before you export" checks, with the gaps and
  the Trim clips rows ([../close-gaps.md](../close-gaps.md)).
- **What it names:** each words clip, shape, sticker or small picture whose
  middle sits inside one of the two boxes while the end screen is up. Each one
  is named once, with the first moment it is under a box, such as "\"Thanks for
  walking\" under Subscribe at 12:01". The name is in quotes and cut with "…"
  past about 30 characters, so a long text clip doesn't fill the line; the
  time button's spoken label keeps it whole (`clashNameWords` in
  `src/lib/video/end-screen.ts`).
- **Each time is a button:** pressing it moves the playhead there.
- **The footage itself is never named:** a full-frame video or picture is
  meant to be under the boxes.
- **It only warns.** The export still goes ahead.

## Set on upload

A long video's browser upload fills Studio's end screen with these two, with
New post's End screen tick, which starts on. Phone uploads and Shorts skip
it ([youtube-module.md](youtube-module.md), "The end screen").

## Where the boxes are, and why

- **Measured, not guessed:** on 9 Dec 2026, from YouTube's own end screen
  data on the watch pages of 256 walking tour videos found by searching
  YouTube.
- **What was found:** 99 of the 256 had an end screen. 18 of those were
  exactly one video and one Subscribe, the pair Content sets on upload.
- **The most common spots:** 8 of the 18 put the video box bottom left and
  Subscribe bottom right. Those are the spots the guide draws, and the spots
  the upload sets.
- **The sizes:** every video box was 32 out of 100 of the player's width, and
  every Subscribe circle 15 out of 100.
- **The time:** a creator who leaves it at YouTube's longest gets the boxes
  about 20 seconds before the end.
- **The numbers in code:** `src/lib/video/end-screen.ts`, with its tests.

## The code

- **The guide:** `src/components/video-editor/end-screen-guide.tsx`, drawn by
  the stage's player only, never by the History preview.
- **The warning:** `src/components/video-editor/export-checks.tsx`.
- **The outro's length:** `readVideoOutroMs` in
  `src/server/video/project-videos.ts` reads it from the file, as the export
  does, because a media row keeps no length. The editor asks once per video
  and only on a wide video (`use-outro-length.ts`).
