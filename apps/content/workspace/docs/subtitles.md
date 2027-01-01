# Subtitles

A video's subtitles are the lines a YouTube viewer switches on with the CC
button. Each line has a start, an end and its words. They are kept beside the
video and never drawn on the exported picture.

## Subtitles are not captions

Two words that must never be mixed up:

- **Captions** are words drawn on the picture, written by Tools → Captions
  and baked into the export.
- **Subtitles** are lines kept beside the video, uploaded to YouTube as a file
  and shown only when the viewer presses CC.

Tyler, 5 Dec 2026: "This is not the caption for transcript on our existing
app. THis is caption like youtube subtitle so it should be called subtitiles
NOT caption." Every word on screen about these lines says subtitles.

They belong to the editor and need no help from Promo. Tyler: "This has
nothing to do with post (promote) the chapters, subtitles and timestap are for
the editors. Its standalone because there are cases we dont use our build in
promo to add videos to youtube."

## Where they are kept

- **On the video's timeline,** as `subtitles` beside its markers
  (`src/lib/video/timeline-schema.ts`, `src/lib/video/subtitles.ts`). No new
  column. They save with the editor's saves, go into History's versions, and
  Undo takes them back with the clips.
- **One set per video.** A language copy has its own set.
- **At most 2,000 lines** of up to 300 characters each.
- **The render never reads them,** so nothing changes in an export's picture.

## Tools → Subtitles

A tool in the editor's Tools panel, first under Subtitles and words. It was a
panel of its own in the left menu, after Elements ("Own tab, left panel", 5
Dec 2026), until Tyler moved it on 8 Dec 2026: "Move ads and subtitles into
tools" ([tools-panel.md](tools-panel.md)). `?panel=subtitles`, the right
panel's Add subtitles and a double click on the subtitle lane open Tools on
it. Its heading is the arrow back, "Subtitles" with the line count
in a grey pill, and
four icons, each named on hover: Add line (+), Upload a file, Download (each
file kind) and Select (Tyler, 17 Dec 2026: "move all the buttons as icons
here"). Download and Select show once there are lines. At the panel's
narrowest the icons are a size smaller with no gap, so all four fit beside
the arrow, and "Subtitles" gives way; it shows once the panel is dragged to
about 360 pixels. Under the heading sit
the All / Needs fixing filter and then the lines at the panel's full width,
with no card round them. While Select is on, Select all and Delete sit above
the filter in words. Upload and Download were a ⋮ in the heading until Tyler
said "remove the 3 dot dropdown ui ... therees not enough things to require
this" and "subtiels tool too" (8 Dec 2026), and then worded buttons above the
lines until 17 Dec 2026. With no lines the panel says: "No subtitles yet.
They go to YouTube's CC button, never on the picture." The
video's YouTube description was its second tab until 6 Dec 2026, when it
moved to the Tools panel ([youtube-description.md](youtube-description.md),
[tools-panel.md](tools-panel.md)).

The list, drawn the way Tyler drew it on 5 Dec 2026 ("revamp ui"):

- **All 5 and Needs fixing 1** over the lines. Needs fixing shows only the
  lines the check found something in, and only when there are some.
- **One row per line,** in time order: the start over the end on the left,
  "5:01.7" over a grey "5:03.7", the words in the middle, Delete on the
  right. No boxes around them until one is clicked into.
- **In a narrow panel** the times and Delete share the first line and the words
  sit under them at the row's full width. Side by side, the panel at its
  narrowest left the words a letter or two wide. The drawing above starts once the list is 20rem
  wide. At the narrowest the words get 150px (measured 25 Dec 2026).
- **The picked or playing row is grey.** A row that needs fixing is pale red;
  a line with no words says "Missing text. Type what is said" in red, and any
  other finding is said in red under the words.
- **A click on a row** moves the playhead to its start.
- **The playing row stays in view** while the video plays, as Tools →
  Transcript keeps its word in view. The list never moves while a line's
  words or times have the cursor, and it is left where it is for 4 seconds
  after it is scrolled by hand (`HAND_SCROLL_PAUSE_MS`).
- **Times are typed** as minutes and seconds ("1:02.5"), seconds alone
  ("62.5") or with hours ("1:02:03"). One that cannot be read is marked and
  said in a toast, and nothing changes. Once any line runs past an hour,
  every row's time boxes widen to fit "1:02:03.4", so the rows still line up.
- **Typing in a row's words** is one Undo step for the whole run, ended when
  the box is left.
- **Select** puts a tick box on every line; "Delete 3 lines" then removes the
  ticked ones at once, and Done takes the boxes away. There are no tick boxes
  until Select is pressed (Tyler, 5 Dec 2026: "remove the select checkbox on
  hover over. there should be a select button, pressiing that enables the
  checkbox for all captions"). While Select is on, **Select all** ticks every
  line shown (only the "Needs fixing" ones while that filter is on; changing
  the filter unticks the lines it hides) and turns
  into **Clear all**. A delete is one Undo step however many lines go.

## Typing a subtitle by hand

- **Add line** puts an empty line at the playhead with the cursor in its
  words (Part 3). It runs 2 seconds, or less when the next line starts
  sooner. With the playhead inside a line, the new one starts where that one
  ends.
- **Enter** in a line's words goes to the next line. When a line already
  starts right after this one the cursor moves into it, and otherwise a new
  one is made, starting where this one ends. Shift and Enter breaks the words onto a second line.
- **No room:** a line that would start less than a tenth of a second before
  the next is refused, and says so.

## The subtitle lane

The lines as blocks on a lane of their own on the timeline, right under the
ruler and above every other lane (Part 4). It shows once the video has a line,
or while Tools → Subtitles is open.

- **Drag a block** to move its line. **Drag its left or right edge** to change
  its start or end.
- **Snapping:** a block snaps to clip edges, the playhead and the
  other lines. Alt held while dragging turns snapping off.
- **Never past a neighbour:** a line stops at the line beside it, and a line
  is never shorter than a tenth of a second.
- **The words show on the lane** (Tyler, 5 Dec 2026: "this needs to show the
  caption"). They start in the block and run on past a short one, up to the
  next line's block or 320 pixels, and are cut with "…" past that.
- **The words drag the line too,** since a 2 second line is a sliver at most
  zooms (Tyler: "i cant drag the text box?"). Over the block itself the block
  wins, so its edges still change the start and end.
- **One Undo** puts a drag back. **Escape** during the drag puts it back too,
  and keeps no step.
- **A click** picks its row in Tools → Subtitles, opens the panel, and lets go
  of any picked clip, so Delete afterwards never deletes a clip. **A double
  click** puts the cursor in its words.
- No clip tool touches the lane.

## Subtitles follow the edit

Tyler, 5 Dec 2026: "They go with the clip" (Part 5).

- **A line belongs to the clip under its start**: a voice line first (a sound
  clip not on the Ads lane, not a stock sound, not muted), then a video with
  its sound on, then the lowest picture lane. A line over no clip stays where
  it is.
- **Move, trim, speed up or cut the clip** and its lines move, trim or split
  with it. Each line is mapped through the file's own time
  (`src/lib/video/subtitle-follow.ts`), so a line keeps its words over the same
  moment of the recording.
- **A line that runs over a cut** keeps its whole length while both clips still
  play one after the other, as they do when an earlier clip is deleted, a gap is
  closed or files are dropped in before them. If the next clip has gone or moved
  somewhere else, the line ends where its own clip does. Until 25 Dec 2026 every
  such move cut the line at the cut.
- **A change that moves nothing** (a new colour, Clean up grain, the volume)
  leaves every line as it is, one running past the end of the footage too.
- **A cut through a line** splits it in two, the words shared out by how long
  each half shows.
- **An ad that stops the video** can be taken off, dragged somewhere else or
  traded with another, and every line stays with its words. Until 26 Dec 2026
  taking one off deleted the lines after it, up to the next cut or the next ad.
- **A deleted clip** takes its lines with it. A clip replaced in the same place
  keeps them.
- **Undo** takes back the clip and its lines in one step.
- **While a clip is being dragged,** the lines move with it and none are lost
  until it is let go.

## The CC button on the player

A CC button on the bar under the picture (Part 6).

- **On,** the line under the playhead shows over the foot of the picture as
  white words on a dark strip, the way YouTube shows them.
- **Remembered per person,** in this browser.
- **Never in the export,** whatever the button says. It is drawn over the
  player only.

## Upload a file

From Tools → Subtitles (Part 7).

- **Files:** .srt, .vtt and .sbv, up to 2 MB
  (`src/lib/video/subtitle-files.ts`). Tags such as `<i>` and `{\an8}` are
  taken out of the words.
- **A video that already has lines** asks "Replace the subtitles?" before they
  go. In the editor, Undo brings the old ones back.
- **A file that cannot be read** says why and on which line, and changes
  nothing.

## Download

From Tools → Subtitles, an export's window (Part 8), and the Subtitles
card in a video's right panel, on Content and in the editor
([draft-panel.md](draft-panel.md)).

- **Kinds:** .srt, .vtt, .sbv, or the words alone as a .txt.
- **The file's name** is the video's name, its language when it is a copy,
  and the kind, such as "Shelf fix (Spanish).srt".
- **Nothing to download** says so: a video with no lines, or no words in them.
- **While the export's times are read** the Download button's icon turns, on
  every Download button, worded or not.
- **When the export's times cannot be read**, the file still downloads, with
  the timeline's times, and the error says so: they may not match the
  exported video.

## Matching each export

The file's times fit the file that was exported (Part 9,
`src/server/video/subtitle-exports.ts`).

- **The newest finished export's,** from the tab. An export's own
  window downloads for that export. Before any export, the timeline as it is.
- **Intro:** an export drawn with an intro moves every line later by the
  intro's length ([intro-and-outro.md](intro-and-outro.md)). A video with a 5
  second intro and a line at 0:10 downloads it at 0:15.
- **Part of a video:** an export of 0:08 to 0:30 keeps only the lines inside
  it, counted from 0:08. A line at 0:10 downloads at 0:02. A line cut by the
  part's edge is cut too.
- **The words are always the video's as they are now,** so fixing a typo after
  exporting needs no new export.
- **An Archived video** ([archived-videos.md](archived-videos.md)) still
  downloads the same file, as its export's row stays when the export's file
  goes. Its lines can't be changed.
- **Clips moved since:** when the picture's cuts differ from that export's,
  the tab says the times may no longer fit and to export again.
- **How the intro is known:** the render keeps an "Intro" record at 0:00 in
  the export's `markers` column on every export drawn with one, and its
  length is read the way the render reads it.

## The subtitle check

Each row says what a viewer would trip over (Part 10,
`src/lib/video/subtitle-check.ts`):

- No words.
- Ends before it starts.
- Runs into the next line.
- Longer than 2 lines of 42 characters.
- Too fast to read, such as "60 characters in 1 second".
- Too soon after the opening, below.
- Has a word from the Words to avoid list, named: "Word to avoid: December"
  ([words-to-avoid.md](words-to-avoid.md)).

Needs fixing, over the lines, counts them, and pressing it shows only those
lines. The numbers are settings, in the ⋮ of Projects, under Subtitles: characters a
line (42), lines a subtitle (2), characters a second (20) and seconds after the
opening (2). They save 700ms after typing, in `video_settings.subtitle_check`
(drizzle/0289). The fourth needed no migration: a check saved without it reads
as 2. The check only warns: every button still works.

## The opening

Tyler, 24 Dec 2026: "the subtitles text needs to wait for 2 seconds to appear
after the turn on subtitles text and subscribe and bell", and "the subscribe and
bell graphic appear too fast after the turn on cc text. make it wait 2 secs"
(Features/18 Part 2, `src/lib/video/opening-check.ts`).

- **The opening** is the "Turn on CC" text ([social-stickers.md](social-stickers.md))
  and the first Subscribe button that shows with it or starts within 2 seconds
  after it. A Subscribe button at 9:00 is not part of it.
- **No subtitle** starts until 2 seconds after the last of the opening is gone.
  One that ends before the text comes in is left alone. The row says "Too soon
  after the opening."
- **The Subscribe button** starts at least 2 seconds after the text does. The
  line about it sits over the list, because it is not a subtitle.
- **Move it** on the first early row puts it 2 seconds after the opening and
  keeps its length. The ones after it move only as far as they must to not
  overlap, and it stops at the first that already fits (Tyler, 25 Dec 2026:
  "Only what has to"). Its hint says so: "Moves this to 0:25.0, and 2 after it."
  Only the first early row has the button, since one click moves them all.
- **Move it for the button** moves its click and ding too. A sound moved by hand
  stays. When something is in its way on its own track, it goes to the nearest
  track over it with room.
- **Each Move it is one Undo step.** Moving the button can make a subtitle too
  soon, which then shows.
- **No room,** because the video would end first: nothing moves and the line
  says so.
- **When it is off:** a tall or square video, a video with no "Turn on CC" text,
  or 0 in the ⋮ of Projects, under Subtitles → Seconds after the opening. 0 to 10 is allowed.
- **Before you export** in the Export window says the same with the same buttons,
  and never holds Export back.

## No card in the right panel

Tyler asked for a Subtitles card in a video's right panel on 5 Dec 2026 ("The
discription and subtitle should have a block in the content right panel"),
then took it out the same day ("why is this still here"): the lines are read
and changed in Tools → Subtitles only, so a project's Content tab has no
upload of its own.

## A language copy

Tyler: "Translated to Spanish" (Part 12,
[another-language.md](another-language.md)).

- **The same run translates them.** Translate in Tools → Languages
  translates the subtitles with the captions, and they wait under their own
  heading in each language's tab to be read and corrected.
- **The copy gets them** at the same times as the original's. A copy made
  with none gets no subtitles, since the original's are in the wrong
  language.
- **The price** on Translate counts the subtitles' words.
- **A video with no subtitles** translates exactly as before.

## Promo

Send to Promo carries the video's own subtitles, timed to the export, in place
of the ones worked out from its captions. A video with none sends those, as
before ([send-to-promo.md](send-to-promo.md)).

## Before a deploy

Live's code reads a timeline with a strict schema that does not know
`subtitles`. Until the deploy that carries this, a video given subtitles from
the local app cannot be opened by the live app, so local work on subtitles is
done on a video made for the test.
