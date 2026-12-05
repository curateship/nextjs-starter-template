# The Media panel

The editor's Media panel holds every file attached to the project. This doc
covers the filter menu and saved views, how files get in, and how they reach
the timeline. Collections, the named groups the filter can show, have their
own doc in [media-collections.md](media-collections.md).

## The header

The header names the panel, "Media", with how many files there are, then
search, the filter and + at its end (Tyler, 3 Dec 2026: "these 2 icons are
in the wrong place", pointing from the line under the header to the +). In
the panel at its narrowest, at 1440, the three buttons leave no room for the
word, so the header shows the film icon alone; a wider panel shows "Media"
and the count.

## Searching

The magnifier at the top of the panel opens a search box in a pop-out, the
same as the Voiceovers panel's. A pop-out moves itself clear of the left menu
when the panel is narrow, which the box drawn under the button never did.
Escape or a click anywhere else closes it, and the words stay until they are
cleared.

## The filter menu

The funnel beside search, in the header, opens one menu
to the right of the button, over the editor rather than the panel. Tyler drew it on 29 Oct 2026, and it replaced the All / Video / Image / Sound
tabs and the row of collection chips that sat above the files.

- **Views** come first, once you have saved one. Clicking a view sets its
  types and collection. A tick marks the view that matches what is showing.
- **Type** has Video, Image and Sound buttons, and any number can be on.
  None on shows every type, the same as all three on.
- **Collection** lists All media, Uncollected and each collection, with a
  tick on the one showing. Uncollected only shows once a collection exists.
- **The number beside each row** is how many files picking that row would
  show in this project, with the types and search already applied. With
  Video and Sound on, All media counts only the videos and sounds.
- **+ New collection** opens the same window as the + menu's New collection.
- **Right-click** a view or a collection for Rename and Delete.
- **Clear filters** turns every type off and goes back to All media.
- **A dot on the funnel** says a type or a collection is picked.
- **The pick is not remembered.** Reopening the editor starts on every type
  and All media. A saved view is the way to get back to a pick.

The code is `MediaFilterMenu` in
`src/components/video-editor/studio-media-filter.tsx`. The carousel editor's
Image panel uses the same menu (see
[carousel-pictures.md](carousel-pictures.md)).

## Saved views

Save view at the foot of the menu names the pick and keeps it. Tyler chose on
29 Oct 2026 that a view is yours alone, shows in every project, and keeps the
types and the collection but not the search words. When the views can't be
read, an error message says "Your saved views could not be loaded." with Try
again.

- **Where they are kept:** the shell's `saved_views` table, the same one
  Viral's views use, under the screen key `editor-media:library`. The rules
  for what a view keeps are `mediaViewFilters` in
  `src/lib/video/media-saved-views.ts`, and the server registers them in
  `src/app/server-options.ts`. No migration was needed.
- **Nothing picked:** Save view says "Pick a type or a collection first, then
  save it as a view." A view of every type and All media would show the
  same as no view.
- **Its name** starts as what it shows, such as "Video, Sound · B-roll", and
  can be typed over.
- **A view whose collection was deleted** still opens. It shows All media
  with its types, and a message names the collection that went.
- **Limits** are the shell's: 30 views and a 60-character name.
- **A guest sent from Project** sees the Type row and Clear filters only. A
  guest has no collections and no views.

## Getting a file in

The **+** at the top of the panel opens a menu with four choices:

- **Upload media** opens the file picker. Several files can be picked at once,
  and each is attached to the project as it finishes. The picker's own button
  reads "Open" on a Mac: that window is the computer's, not the page's, and
  no browser lets a page rename its button (Tyler asked for "Upload" on
  5 Dec 2026, Misc 4).
- **From your phone** shows a QR code that opens a page on a phone for sending
  videos and photos from its camera roll ([phone-uploads.md](phone-uploads.md)).
- **Import from a link** downloads TikTok, Instagram and YouTube videos from
  pasted links into this project ([import-from-a-link.md](import-from-a-link.md)).
- **New collection** makes an empty collection. Filling it is the grid's
  Select flow, described in the collections doc.

The dashed "Drop or import media" box that shows while the project has no
files also opens the file picker when clicked.

## A file going up

Each file the panel is sending shows as a row at the top of the panel, above
the clips, whatever the filter (Tyler, 2 Dec 2026: "the media library also
needs some indicator that a file is uploading too"). The row has the file's
name, how far it has got ("42%", or "Paused, 42%"), a bar and an × that
cancels it, the same Cancel as on the upload line in the bottom corner. The
name gives way when the panel is narrow, so the number always shows. Once
every piece has landed the row reads "Finishing" with no ×, while the bucket
joins the pieces (the repo's `docs/shell/big-uploads.md`).

- **It survives leaving.** The rows read the app-wide upload list, so
  switching to Sounds and back, or closing the editor and opening it again,
  still shows them. When a file lands and joins the project, its row goes
  and the file appears among the clips, even in an editor opened after the
  upload started.
- **Only this project's files show.** The panel tags what it sends with the
  project (`editorUploadTag` in `src/lib/video/editor-uploads.ts`), so a file
  going up from the Media library, or for another project, stays on the
  upload line only.
- **A picture or a sound file** goes in one short request that reports
  nothing, so its row has a spinner and no number, bar or ×, as on the line.
- **Several files picked at once go up one at a time.** The one going up has
  its row, and every other one waits in line under it with its name,
  "Waiting" and an × that takes it out of line (Tyler, 5 Dec 2026: "If I
  select more than 1 file to upload ... It should list a list of files
  waiting in queue"). The line is kept outside the panel
  (`lineUpEditorUploads` in `src/lib/video/editor-uploads.ts`), so it survives
  leaving the editor as the rows do. A file that fails says so with its name
  in the error box, and one cancelled says nothing; either way the rest of
  the line still goes up. Before 5 Dec 2026 a failed or cancelled file
  silently dropped every file after it.
- **A guest sent from Project** uploads outside the upload list, so the
  dashed box reads "Uploading…" instead.

## Only dragging puts a file on the timeline

Dragging a tile onto the timeline lands the clip where it is let go. A plain
click does nothing, so browsing the panel can never drop a clip into the edit
by accident. This replaced the old behaviour where a click added the file at
the playhead.

- **The code:** `useDragToTimeline` in
  `src/components/video-editor/use-drag-to-timeline.tsx`, shared with the AI
  clip panel. A press that moved less than 5 pixels counts as a click and is
  ignored.
- **Anywhere in the timeline counts.** Letting go on a lane lands it on that
  lane. Letting go on the ruler, the lane's left-hand buttons or the empty
  space under the last lane lands it on the nearest lane, at the time under
  the pointer. Letting go outside the timeline adds nothing.
- **Why the whole timeline:** until 20 Oct 2026 only the lane strips took a
  drop. A project with one lane is a 40 pixel strip over a lot of empty space,
  so a drop a little low added nothing and said nothing.
- **A video or sound file is measured first.** The browser opens the file just
  far enough to read how long it runs (`loadMediaDurationMs` in
  `src/lib/video/timeline-utils.ts`), and the clip lands once it knows. If the
  file will not open, or has not answered after 30 seconds, nothing lands and a
  message says so. Before 19 Oct 2026 a file that never answered left the drop
  waiting forever with nothing on screen.
- **Sound files too:** a sound card's play button previews it, and its name is
  just a name. Getting the sound into the edit is the same drag.
- **Videos preview the same way.** A video tile has the sound card's round
  play button in its top-left corner, frosted: the dark circle at half
  strength with the picture behind it blurred (Tyler, 18 Nov 2026: "change the play
  icon in video to the same icon in audio and make the play icon playable so
  I can preview video", then "lower the opacity of the icon to 50%" and "make it gaussian blur"). It plays the video in the tile with its sound, and
  pressing it again pauses. One preview plays at a time across the panel,
  sounds included, and a finished video goes back to its start. Pressing the
  button never starts a drag. Pictures keep their small ▣ mark.
  `VideoMediaTile` in `src/components/video-editor/studio-panels.tsx`.
- **Each video and picture shows its file size** under its tile, such as
  "1.42 GB" (Tyler, 2 Dec 2026: "the media should show the file size"). A
  sound card already shows its length and size beside its name. While a video
  is getting ready, its step and percent sit over the foot of the video
  ([getting-media-ready.md](getting-media-ready.md)).
- **Right-click** on any tile still opens Collections and Delete.
