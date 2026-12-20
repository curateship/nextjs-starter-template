# Editor chrome

The video editor keeps the shell's own chrome. It draws its panels inside the
shell layout and changes nothing about the navigation around them.

## The sidebar keeps its right border

The navigation sidebar carries the same 1px right border on the editor screen
as it does on every other screen. That line comes from the shell's sidebar
component and is coloured by Settings → Styling → Divider lines.

Between 9 Aug 2026 and 20 Sep 2026 it did not. `studio.css` carried a rule that
set `border-right-width: 0` on the sidebar whenever a studio was open, on the
grounds that the content gutter already parted the navigation from the
workspace. Tyler asked for the line back on 20 Sep 2026, so the rule is gone.

**The rule: the editor never switches off a piece of shell chrome.** If a shell
line looks wrong on this screen, the fix belongs to the shell or to the editor's
own layout, not to a rule that hides the shell's line on one route.

## The lines the editor does draw

`studio.css` still draws three of its own, and only in flat mode, where cards
have no chrome of their own:

- `.studio-flat-stage-left` and `.studio-flat-stage-right` put a line down each
  side of the picture, on the stage body so they never cut through the header
  controls.
- `.studio-flat-timeline` puts a line above the timeline.

All three use `--border`, so they follow the divider colour the user picked.

## One gutter inside the side panels

Every panel a rail tab opens on the left, and the inspector on the right, keeps
12px between its edge and the first card and 12px between one card and the
next. Tyler asked for this on 1 Nov 2026, pointing at the AI clip panel: "All
cards or spacing from the rails tabs should use that same gutter spacing." The
carousel editor's panels follow the same rule.

In code that is `p-3` on the panel's scrolling body and `gap-3` on each list of
cards; the Text and Media panels set it inline as 12. Gaps between whole
sections, such as Your sounds and the library in Sounds, are larger on purpose
and are not the gutter.

## One Sounds button for music, sounds and voices

Music, Sounds and Voices were three buttons on the editor's left menu until
4 Nov 2026. Now they are one button, **Sounds**, with the three as tabs in its
header, where the panel's title was. Tyler: "Combine music, voices and sound
into one Rail tab with just "Sounds" and in the sounds panel, add the 3 tabs
here", pointing at the title.

- **The order:** Voices, Music, Sounds. Voices moved first on 4 Nov 2026
  (Tyler: "put voices as first tab").
- **The look:** words with a line under the one showing, sitting on the
  header's bottom edge, as the ⋮ menus' tabs are (Tyler, 3 Dec 2026: "these
  tabs should be the bottom border style"). Too narrow for the three, the
  header shows a picker holding them instead.
- **Which tab opens first:** Voices, the first of the three. The editor holds the
  tab picked, so going to Media and back keeps it (`studio-editor.tsx`,
  `soundsTab`).
- **Each tab keeps its own buttons** at the header's right end: Music's +,
  Sounds' upload +, and Voices' search and +.
- **A narrow panel shows a picker instead of the tabs.** The three tabs and
  Voices' two buttons need about 280px. The left panel opens at its narrowest,
  which on a 1440px screen leaves the header 108px, so below 280px the header
  shows one Music, Sounds or Voices picker in the tabs' place. It is a
  container query on the header (`sounds-tabs.tsx`), so it follows the panel's
  own width, not the window's.
- **The tab ids** are the old panels' ids (`music`, `sounds`, `voiceovers`,
  `src/lib/video/sounds-tabs.ts`), so a doc that says "the Music panel" or "the
  Voices panel" means that tab.

The menu now reads Videos, Media, Sounds, Elements, Tools, Templates
([templates.md](templates.md), since 5 Nov 2026) and AI clip, then Copy,
Exports and History at the foot. Ads and Subtitles were buttons of their own
until 8 Dec 2026, when they moved into Tools ([ads.md](ads.md),
[subtitles.md](subtitles.md)). At 1280x800 the menu shows down to Copy;
Exports and History are below the fold, and the menu scrolls.

## The Tools panel

Called AI tools until 6 Dec 2026, when the Transcript panel and the
Subtitles panel's Description moved into it. Since 8 Dec 2026 it also holds
Subtitles and Ads, in three sections, and every tool opens in the panel with
an arrow back to the list; none opens a window. [tools-panel.md](tools-panel.md)
says how it behaves.

- **There is no Transcript panel any more.** Its "Whole video" card's
  Captions and Tighten are tiles in Tools, and "This clip's words" is the
  Transcript opened from Tools.
- **The tile** is `ToolTile` in `tool-tile.tsx`. At the panel's narrowest it
  is one row, icon and name; wider, its line on what the tool does shows and
  fits in two lines.

## The Elements panel

Words, shapes, the social stickers and your own stickers. It was called Text,
then Graphics from 4 Nov 2026, then Elements from 5 Nov 2026 (Tyler: 'Rename
grahpics to "Elements"'). Its id stays `text`, because saved editor views name
it.

- **Each section is its own card:** Styles, Shapes, Social and Stickers, each
  in the same grey card the inspector on the right uses (`InspectorCard`).
  Tyler, 5 Nov 2026: "All the sections should be in its own cards."
- **A card can be shut** with the arrow beside its name, and it stays shut
  after a reload.
- **The add buttons and the sticker tiles are white** on the grey card, like
  the inspector's fields (Tyler, 5 Nov 2026: "bg should be white"). The
  carousel editor's Text panel draws the same sticker tiles, so they are white
  there too.
- **The add buttons are tighter than before the cards:** 10px by 12px of
  padding, 8px apart, so "Big Title" still fits on one line when the panel is
  at its narrowest.
- **A guest sent from Project** has no Stickers card, because stickers are the
  owner's own list.
- **Where it lives:** `TextPanel` in `src/components/video-editor/studio-panels.tsx`.

## Shut or open every inspector card at once

The inspector's header, on the right, has one button that shuts every card in
it, and on the next press opens them all again (Tyler, 4 Nov 2026: "add an icon
in the inspector panel to collapse and uncollapse all the cards at once"). It is
the shell's own `InspectorCollapseAllButton` from
`src/components/shared/inspector-card.tsx`, the one the page editor uses. Each
card still remembers its own state, so a panel shut from the header stays shut
after a reload, and cards that appear when another clip is picked open as they
were last left.

## No loading circle in the side panels

A rail tab's panel stays blank under its header until its list arrives, then
draws it. It never shows a spinning circle. Tyler, 2 Nov 2026: "remove the
circle loading screen in the left panels because the content is not slow
enough so the loading circle just causes a flicker instead." That covers the
video editor's Videos, Music, Sounds, Voiceovers (and Your voices), Ads,
AI clip (and its Carousels card), Copy, Exports and History panels, the
carousel editor's Carousels and Media panels, and the sticker list in both.
The rule is Tyler's own words, so it wins over any later task that offers
loading rows for these panels unless he changes it.

Elsewhere in the app, a page, window or panel that is loading shows the one
loading line every app has ("Loading your media"), never a circle.

A failed load still says so, with a Try again button. Every one of these
panels draws it with the shell's `ErrorRow`, showing the server's own reason
when there is one (a signed-out session says so, rather than a general
"could not be loaded"). The row also raises one error message, so a failure
is never said twice. The spinners left are on buttons while they work, on a
file still being got ready, and inside windows such as Move to project, which
are not side panels.

## The video's shape and the shot on screen

- **The picture sits on white**, the same white as the panels, and on the
  panels' dark grey in the dark theme (the studio's `--panel` colour). It fills
  the space round the picture and under the bar below it. The picture has a
  thin edge line and a light shadow that fades out within about 30 pixels of
  its edge, so the rest of the space stays white. A Media panel file playing
  in its place looks the same (Tyler, 12 Dec 2026: "make it white and remove
  the shadow", then "use a small light shadow", then "cant really see it" at
  a 15-pixel one). It was a white-to-grey fade with a shadow spreading about
  70 pixels until then, which greyed the space beside the picture
  (`StudioStage` in `studio-stage.tsx`, the shadow in `studio.css` and
  `media-preview-player.tsx`).
- **The shape is a dropdown at the end of the bar under the picture**, after
  "Make a thumbnail from this frame" ([thumbnails.md](thumbnails.md)): 16:9, 9:16, 1:1 or 4:3 (Tyler, 5 Dec 2026: "move
  this down here as a dropdown"). It was four tabs in the middle of the
  editor's header until then, and a dropdown there on a phone. The header now
  holds the video's name and its buttons only (`ShapeDropdown` in
  `studio-stage.tsx`).
- **The shot the playhead is over**, "SCENE 03 · DJI_0005.MP4", sits after
  the title in the Timeline's header (Tyler, 5 Dec 2026: "move the scene and
  file name here instead"). It sat over the top left of the picture until
  then. It is on the title's own line, so the words share its baseline, and
  a thin upright line, in a grey halfway between the word SCENE's and the
  dot's, parts it from "Timeline" (Tyler: "its not aligned middle", "there needs to be some
  separater"; the divider lines' colour was "too faint" and the SCENE word's
  "too dark"). A long file name gives way to
  "…" before the Timeline's buttons do, and an empty video shows nothing
  there (`CurrentScene`).

## The timeline's zoom

Zoom out and Zoom in are the magnifier pair, so neither looks like Add a
track's plus. The slider between them is the shell's `Slider`, the one used
everywhere else in Video, so tabbing to it shows the focus ring and the arrow
keys zoom. The thumbnail board's before and after slider is the same one.
Raw sliders still drawn by `studio.css` show a focus outline too.

On a phone (a timeline header under 36rem) the slider is left out, and Zoom
out, Zoom in and Fit have a line of their own under the other buttons, so all
of them are on screen. In one line that scrolled sideways, Zoom in and Fit
were past the edge at 390 (Tyler, 19 Dec 2026, picking "Zoom is easy to find
on a phone").

## The timeline's first mark and an empty video

- **"0s" sits clear of the playhead's handle.** The handle reaches 12px past
  the start, where the playhead sits whenever a video opens, so the first
  mark is drawn 14px after its tick and the others 5px (`RulerTicks`).
- **A video with nothing on it says how to start:** "Nothing here yet. Drag a
  file from Media onto a lane." over the empty lanes. It lets every press
  through to them and goes when the first clip lands. A read-only window
  does not show it (`studio-timeline.tsx`).
- **An empty video's length reads "Empty"** on Content's cards and in the
  Videos list, where it read "0:00" (`videoLength` in
  `src/lib/video/timeline-utils.ts`).

## The left rail's labels

The words under the rail's icons stay at 10px, the one place in Video's own
screens smaller than the normal small text (12px). The rail is 64px wide, and
"Transcript" needs that size to fit on one line. Everywhere else, small text
under a panel's rows, cards and tiles is 12px.

When the window is too short for every button, the rail scrolls and a fade
at its foot shows there is more below: at 1280x800 AI clip was cut in half
and Thumbnail, Copy, Exports and History were out of sight with no
scrollbar showing. The fade goes once the rail reaches its end
(`useMoreBelow` in `studio-editor.tsx`).

## On screen it is a track, never a lane

Every word on screen calls a row of the timeline a **track**, as its own
buttons do ("Add a track", "Delete this track"). Messages, notes and the
right panel's count ("Tracks") said "lane" until 9 Dec 2026 (Polish/12,
picked by Tyler). The code keeps "lane" in its names; only the words a person
reads changed.

## Hover hints

Every hover hint in both editors is the shared tooltip (`Hint`,
`src/components/video-assets/hint.tsx`), never the browser's own `title`:
a track's name, a clip's name and length, the playhead, a media tile ("Drag
onto a track. Right-click for collections and delete."), the carousel's
colours and alignment, and the rest. A transcript word already cut says
"Already cut" through `DisabledReason`. The carousel's alignment choices,
icons alone, carry their names for a screen reader as well (polish batch 14).
A finished export's icons in the Exports panel name themselves on hover:
Download, Add to a project, Share, Edit, Try again and Delete (Polish/10
Part 7). Edit keeps its gear, the UI standard's icon for edit.

## The Videos and Carousels tabs keep their list when you switch

The editor is drawn afresh for every video or carousel you open, so the
Videos and Carousels tabs used to empty and load again on each switch. They
now keep what they last showed for that project: the list, the search, the
filter and how far down it was scrolled. The new one draws that at once and
then reads the list again quietly, so a change made elsewhere still shows up.
The memory lasts until the page is reloaded (`remembered` in
`src/components/video-assets/pieces-panel.tsx`).

The player in the middle measures its space before it is first drawn, in both
editors, so a switch goes straight from one video or slide to the next. It
used to draw one empty frame first while it waited to measure (Tyler, 2 Nov
2026: "the player in the middle still flashes"). Footage still has to load
in the new video, so a clip can show black for a moment until its first
frame arrives.

## Narrow windows

- **The left side is 15.25rem (244px) wide in both editors at every window
  size**, and can be dragged out to 28rem (448px). It was a share of the
  window, 16% in the video editor and 18% in the carousel's: at 1280 that
  left about 110px beside the rail, so AI tools read "An… Transl…", Sounds'
  picker read "V" and the carousel's text styles had their + on their names.
  22% fixed 1280 but made it about 480px on a large screen (Tyler, 1 Dec
  2026: "the max width for left rail panels is too wide"). 15.25rem is what
  22% gave at 1280. The layout keys moved to `video-editor-horizontal-4` and
  `video-carousel-studio-horizontal-5`, so widths saved before give way
  (polish batch 15).
- **The right side is 18.75rem (300px) wide in both editors** at every
  window size, and can be dragged out to 42% of the editor (Tyler, 9 Dec
  2026: "right panel default card width is too wide, reduce it by 30%",
  then "reduce default coursel right panel by 30%"). It
  was 18% of the editor, about 430px on his 2560-wide screen; 300px is 30%
  under that. The same 30% off the share would have left 139px at 1280, too
  narrow for a clip's Layout tiles, so it became a width of its own, as the
  left side did. On a 1280 or 1440 screen it is wider than before (300px
  against about 200 and 228). The layout keys moved to
  `video-editor-horizontal-5` and `video-carousel-studio-horizontal-6`.
- **Inside it at 1280:** Tools' tiles are one row each, Elements' stickers
  and AI clip's actors fit as many tiles as have room (40px and 4.5rem), a
  template's cover gives way in a narrow row and its name and price take two
  lines, the Thumbnail panel's column cannot be widened by a button and
  "Three ideas" says its price in the card's line.
- **The Videos and Carousels lists** put a row's name under its picture when
  the row is narrower than 176px, as at 1600 and 1280px wide, so the name has
  the row's width. Beside the picture it broke one word a line ("New /
  video") and at 1280 to single letters (`pieces-panel.tsx`). A wider row
  keeps the name beside the picture (Tyler, 4 Nov 2026: "the title should be
  beside the thumbnail").
- **A carousel's picture in the Carousels list is its first slide**, drawn
  as its card on a project's Content draws it, when no slide holds a picture
  to show. The list's rows carry the slide (`first_slide` on `CarouselItem`,
  `server/video/carousels.ts`); a carousel with no slides keeps the icon.
  The list showed a grey icon for "test" while its card showed the slide,
  until polish batch 16.
- **The lists' header** names the list with its icon and count, "Videos 4"
  or "Carousels 1", with + at its end, as the editors' other panels do
  (Tyler, 1 Dec 2026: "the first tab is missing title for both carousel and
  video editior"). Search and Filter sit in the header before the +
  (Tyler, 3 Dec 2026: "still not moved", of the two on the line under it),
  as on the Media panel, and are always there, so a search that finds
  nothing can still be cleared. Select stays on the line above the list once
  there is something to pick. In the panel at its narrowest the three
  buttons leave no room for the word, so the header shows the list's icon
  alone (`pieces-panel.tsx`).
- **The carousel editor's Fit** keeps 56px clear above and below the slide
  for the floating toolbar and the slide counter.
- **The back button is an arrow** at every width, its tooltip "Back to
  <project name>": the project's name beside the video's was cut to "Sa…" at
  1440 and gone at 1280 (`content-app/editor-back.tsx`, polish batch 14).
- **Share copies the editor's address** and reads "Copied" for a moment. A
  browser that refuses the copy shows the error toast "The link couldn't be
  copied."; until 5 Dec 2026 the button then did nothing you could see.
- **The video's name** takes the room left of Share, Template and Export and
  cuts with "…"; the shape dropdown sits in the bar under the picture, so
  nothing in the header overlaps the arrow or the name at any width.
- **Side panel headings** (Media, Tools, Transcript, Description, Subtitles,
  AI clip, Ads, Copy, History, Exports, and the carousel editor's Slides, Layers,
  Text, Image and Shadow) show their word and count whole or leave them out,
  so a narrow panel shows the icon alone and never a letter or two
  (`editor-panel-header.tsx`). The count gives way first, so the word stays
  while it fits alone: Trim clips' "9 to check" hid "Trim clips" with it
  until 18 Dec 2026 (Polish/15 Part 2). Media's header, at the panel's
  narrowest, has room for its four buttons only, so its icon steps aside
  too ([media-panel.md](media-panel.md)). A tool card's own heading wraps to
  a second line instead of being cut ("Add from playhead" in Clip preview,
  Polish/15 Part 5). The Sounds panel's picker, shown when its
  three tabs have no room, is the icon of the tab in view (a microphone for
  Voices, a note for Music, a wave for Sounds), named in a tooltip. Until 5
  Dec 2026 they read "M", "Sl… 1 …", "I.." and "Voic".
- **The right panel's heading** shows the kind of clip picked, such as
  "Video", in full, and the file's name beside it gives way first. It read
  "Vi…" until 19 Dec 2026 (`studio-inspector.tsx`).
- **Empty notes** in the editor's panels ("No ads yet…", "No voiceovers
  yet…", Your voices' "None yet…", and Music's, Sounds', History's,
  Exports' and stickers') share one look: a dashed box with the words
  centred (`empty-note.ts`). Your voices' was plain left text until 5 Dec
  2026.
- **The Timeline's header on a phone** (under 36rem) shows its layers icon
  alone, as the header buttons do; "Timeline" and the shot under the
  playhead are read out but not drawn. Cut, they read "T…" at 390 until
  5 Dec 2026 (`studio-timeline.tsx`).
- **On a phone (a header under 36rem)** Share, Template and Export show
  their icons, their words read out and shown on pointing (`IconOnPhone`). The carousel's Preview and
  Export do the same. At 390 the arrow, 16:9 and the name were drawn over
  each other and Template ran off the screen. The picture fills the row on a
  phone, so its width never depends on its header's.
- **The carousel editor on a phone** shows one part at a time, as a
  dashboard does under 1280px: a pill each for Slide, Panels and Options, all
  three kept open and the hidden two inert. At 390 the three squeezed side by
  side and Options was cut off. The Guides, shape and zoom row is held
  between both edges and wraps, where it ran off the left.
- **The carousel editor opens at Fit**, the whole slide in view. At 74%, as it
  opened until 28 Nov 2026, a 4:5 slide ran past the bottom of a 1000px window,
  under the toolbar and the slide counter. Zoom in and out start from there.
- **The carousel's options at 1280:** the column cannot be widened by a
  button ("Suggest three lines" made it 224px in 197px and everything ran
  past the edge), so the button reads "Three lines"; Bold and Highlight, the
  font buttons and the slide number's This slide and Every slide sit two
  abreast only where both fit whole, so Playfair Display reads in full.

## The playhead runs the full height of the timeline

The red playhead, and the alignment line that appears while a clip is being
dragged, reach the bottom edge of the timeline panel however few lanes the
project has.

Both lines are drawn `top: 0; bottom: 0` inside the timeline's scrolling
content, so their height is the height of that content. With three lanes in a
tall panel the content stopped under the last lane and the playhead stopped with
it, well short of the panel's edge. The content now carries `min-height: 100%`
(`src/components/video-editor/studio-timeline.tsx:287`), so it is always at
least as tall as the box it scrolls in. A project with enough lanes to scroll is
unaffected, because the lanes are already taller than that.

## The parts the editor borrows from the shell

Every panel header in the studio and in the carousel studio comes from the
shell's `src/components/shared/dashboard-card-header.tsx`. The side panels use
`DashboardCardTitleHeader`. The middle panel, with the way back, the project
name and the Export button, uses the plain `DashboardCardHeader` frame laid out
as three columns (`StageHeader` in `studio-editor.tsx`, `CarouselStageHeader` in
`carousel-studio.tsx`). The frame owns the 57px height, so a header in the
studio and a header on the contacts page are the same height and have the same
line underneath, and a change to the shell's reaches both at once.

Until 23 Sep 2026 the middle header set its own height of 3.15rem, about 50px,
so its line sat 7px higher than the lines under the panels on either side.

Failures the editor cannot put right itself go to the shared error toast from
`src/lib/toast/error-toast.ts`. Two of them exist: a timeline that will not
parse, and a project that another window saved first so this one has stopped
saving (`two-windows.md` says what happens to that window's work). Neither
draws a banner in the editor, because a banner above the stage would shrink the
picture every time something went wrong. A window that is not saving shows a
lock button beside the project name instead, which is 32px wide and reloads the
page.

Both were named differently until 20 Sep 2026, `WorkspacePanelHeader` and
`ErrorBanner`, and both lived in files the app carried its own copy of. The
shell renamed them and deleted the old files, so the editor now imports the
shell's.
