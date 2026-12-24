# YouTube description

A video's YouTube description: the words, written once in the editor and
copied into YouTube. Timestamps are typed into the words with Insert; no pin
adds a line of its own ([timestamps.md](timestamps.md)). It needs no help from
Promo, because some videos are uploaded to YouTube by hand.

## Where it is typed

Description in the editor's Tools panel ([tools-panel.md](tools-panel.md)):
the last tile in Tools' list, opening in the panel with an arrow back to the
list. Tyler, 6 Dec 2026: "Move the discription feature from subtitles rail
panel to it". Before that it was the Subtitles panel's second tab (Tyler,
5 Dec 2026: "this should not be in the right panel. shopuld be in teh
subtitle panel"), and before that a card in a video's right panel with a
window behind Edit, which was hard to reach ("there4 is no way to get to that
panel"), so that card went, from the editor and from a project's Content
tab alike. A guest's Tools panel is the description alone.

Since 7 Dec 2026 the words show again in a video's right panel, in a
Description card under This video, with Copy, and Edit opening Tools on its
Description ([draft-panel.md](draft-panel.md)). They are still typed only in
Tools.

- **The layout** follows Tyler's picture of 20 Dec 2026 ("revamp discription
  tool ui"), top to bottom: the heading, Write with AI, then one outlined
  box, then a small line saying it saves as you type and what the clock does.
  The box holds the words and their count ("74 / 5,000").
- **Template, Insert and Copy are icons at the heading's right end.** They were
  a bar at the box's foot until 24 Dec 2026, which a long description pushed
  out of sight (Tyler: "Move all these here", with an arrow to the heading's top
  right). With their words the three do not fit beside "Description", so
  each is an icon named on hover, as Subtitles' are. Insert keeps its time
  beside the clock once there is room, and the template icon has a dot while
  one is picked. At the panel's narrowest they are a size smaller and
  "Description" gives way to them.
- **Write with AI has a row of its own under the heading,** at every width,
  since the icons have its old place.
- **The words** are typed in that box, which grows with them, so only the panel
  scrolls, saved 700ms after the last letter, when the box is
  left, and when the panel shuts. The words are kept per video in
  `video_project_videos.description` (drizzle/0290). A guest sent from Project
  can type and save them too.
- **A click on a time** in the box, such as "1:44" or "1:02:03", moves the
  playhead there (`timeUnderCursor`). A click in a longer number, or with
  words selected, does nothing.
- **Read once.** The words and the project's templates are read as the
  Tools panel opens and kept while the page is open, so the tab shows
  them at once every time (Tyler: "why does it need to load every time I
  open the tab", "why does this needs to load everytime?"). The template list
  is read again quietly each time, so one made in Promo meanwhile turns up.
- **Copy** copies the words and reads "Copied" for a moment. It shows only
  once something is typed.
- **The code:** `src/components/video-editor/subtitles-description.tsx`.

## Limits

- **5,000 characters,** YouTube's. Past it the count in the box turns red and says
  YouTube will refuse it. Copy still works. The video's Description card
  says the same in red, and nothing while it is under
  (`descriptionCountWords` in `src/lib/video/video-description.ts`).

**Words to avoid** found in it are named under the box as it is typed
([words-to-avoid.md](words-to-avoid.md)).

## Insert time at the cursor

The clock in the heading is named after the playhead's time, such as "Insert 2:15".
It puts "2:15" where the cursor is and leaves the cursor after it.

## Templates

The project's description templates are the same ones Promo's New post uses
([youtube/youtube-module.md](youtube/youtube-module.md)). A template is a
name and sections in order, each Fixed words or AI writes it. There is no
Timestamps section, since timestamps are typed.

- **The Template dropdown** lists the project's templates, No template first.
  It is left out while the project has none.
- **Picking one** lays the words out in its order: fixed words copied in and each "AI writes
  it" section as its name in square brackets, such as "[Hook]". Words already
  typed are asked about before they go ("Replace the words?").
- **The pick is kept per video** in this browser, after a reload too (polish
  batch 3, 7 Dec 2026; until then a reload started on No template). Coming
  back to the Description shows the same template and its Write with AI, and
  never asks to replace the words just to get them back
  ([coming-back.md](coming-back.md)).
- **Write with AI,** under the heading with its price on the line below it, fills
  each "[Name]" line still in the words from what is said in the video. It
  shows while the picked template has an "AI writes it" section, and what is
  typed while it writes is kept. Tyler: "Write with AI
  button". It reads the subtitles when the video has them, and otherwise the
  kept words of its recordings ([saved-transcripts.md](saved-transcripts.md)),
  up to 6,000 characters. It never writes a recording down, so that costs
  nothing.
- **Nothing to read:** pressed on a video with no subtitles and no recording
  written down, it says to write one down in Tools, under Transcript, and
  spends nothing.
- **The price** is the saved writer's, for the words sent and about 400 tokens
  a section back ([price-before-you-press.md](price-before-you-press.md)). The
  call goes on the meter as `video_description`, counts on the video's spend
  line, and is refused when the video is at its AI limit.
- **Everything written can be typed over.** A section typed over is left
  alone by the next press.
- A guest sees no templates and no Write with AI, since a guest uses no AI.

## An export's window

An export's window has a Description card with Copy description: the video's
words as they are now.

## Promo

Send to Promo carries the description as typed
([send-to-promo.md](send-to-promo.md)). It lands as the Archive item's YouTube
words, so New post starts with it when its box is empty.

## Worked example

The words "How I fixed the shelf.", then Insert at 0:40 with " The trick"
typed after it, copy as:

```
How I fixed the shelf.
0:40 The trick
```

The "Tutorial" template, Hook as AI writes it, then a fixed
"Subscribe for more.", lays out as "[Hook]" and the sign-off. Write with AI
fills the hook in one call, one row on the AI meter.
