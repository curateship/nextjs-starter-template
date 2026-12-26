# YouTube's end screen

YouTube can put a Subscribe circle and one video box over the last 20 seconds
of a long video. The editor shows where those two boxes will land, Tools → End
screen puts a backdrop behind them, and the Export window warns when words or
stickers sit under them.

## The backdrop

Tools → End screen → **Add the backdrop**, in the tool's heading. Tyler picked it
on 26 Dec 2026.

- **How it looks:** "Darken and outline". The whole picture gets darker, with the
  walk still easy to see, and a thin light outline goes round each of the two
  spots, just outside YouTube's own box. It comes in over half a second.
- **The words:** "Two short lines", "Watch next" over the video box and
  "Subscribe" over the circle, up to 30 characters each. An empty box shows none.
  A second line grows upwards, never onto YouTube's box.
- **The next video starts with the words last typed,** one pair for the whole app
  (`video_settings.end_screen_words`, `drizzle/0328_content_end_screen_words.sql`).
  Changing them never changes a video that already has a backdrop.
- **It belongs to the video, not to a track.** It is always the last 20 seconds,
  however the clips move. Adding it, taking it off and changing its words are each
  one Undo.
- **Clicking a word box** moves the playhead to the end screen, so the words show
  on the player as you type.
- **What gets darker:** the highest track with a video or picture filling the
  frame in those 20 seconds, and everything under it. Words, stickers and small
  pictures on the tracks above stay bright, and so does the progress bar.
- **The outro counts.** The 20 seconds end where the exported video ends, so a 5
  second outro leaves 15 seconds on the timeline and the backdrop carries on over
  the outro. The export goes by the outro it really adds, because the Export
  window can leave it out.
- **A guest sent from Project** can't read the outro's length, so on a video with
  an outro they see the backdrop start earlier than it does in the export, by as long as
  the outro runs. The dashed guide does the same.
- **An outro of 20 seconds or more** covers the whole end screen, so the panel
  says so and adds nothing, and an export draws nothing.
- **Wide videos only.** A wide video changed to another shape keeps the setting
  and draws nothing. Make a Short leaves it out.
- **The dashed guide hides** while the backdrop is on, so the spots aren't drawn
  twice.
- **It is part of the export,** unlike the guide.

## The guide in the player

- **When it shows:** on a wide 16:9 video, while the playhead is under the end
  screen. A tall video is a Short, and a Short has no end screen.
- **What it shows:** two faint dashed boxes, "End screen video" bottom left
  and a round "Subscribe" bottom right.
- **Never in the export:** the guide is drawn on the player only, like the
  safe box ([../safe-box.md](../safe-box.md)).
- **Not over the backdrop:** a video with the backdrop shows that instead.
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
- **The outro's length:** `readVideoIntroOutroMs` in
  `src/server/video/project-videos.ts` reads it and the intro's from the files,
  as the export does, because a media row keeps no length. The editor asks once
  per video (`use-intro-outro.ts`).
- **The backdrop's look and place:** `src/lib/video/end-screen-backdrop.ts`, which
  the player (`end-screen-backdrop-layer.tsx`) and the export (`backdropLayer` in
  `src/server/video/render.ts`) both draw from. The export treats it as a text
  clip that fades, so exports made in parts need nothing of their own for it.
