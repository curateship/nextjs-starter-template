# The Media panel

The editor's Media panel holds every file attached to the project. This doc
covers which files show, how files get in, and how they reach the timeline.
Collections, the named groups the dropdown can show, have their own doc in
[media-collections.md](media-collections.md).

## The header

The header names the panel, "Media", with how many files there are, then
search and + at its end (Tyler, 3 Dec 2026: "these 2 icons are in the wrong
place", pointing from the line under the header to the +). In the panel at
its narrowest, at 1440, the buttons leave no room for the word, so the header
shows the film icon alone; a wider panel shows "Media" and the count. The
word and the count each show whole or not at all, as every editor side
panel's heading does ([editor-chrome.md](editor-chrome.md)).

## Searching

The magnifier at the top of the panel opens a search box in a pop-out, the
same as the Voiceovers panel's. A pop-out moves itself clear of the left menu
when the panel is narrow, which the box drawn under the button never did.
Escape or a click anywhere else closes it, and the words stay until they are
cleared.

## Which files show

One dropdown over the files, where "Clips · 8" once was, holds every choice
(Tyler, 5 Dec 2026: "it should all be in a multi-select "All media"
dropdown. I can select by collection in the bottom of the dropdown and at
the footer of the dropdown add a "Add collection""). The code is
`MediaPicker` in `src/components/video-editor/studio-media-picker.tsx`.
Earlier the same day the type was a dropdown of its own and the collections
a footer under the files; before that, a funnel in the header opened one
menu with saved views and Clear filters, which the carousel editor's Image
panel still has ([carousel-pictures.md](carousel-pictures.md)).

- **Its button says what shows:** "All media", "This video only", "Videos",
  "Videos, Sounds · Rain walk". Select sits at the other end of its line once
  there are files to tick. It is always there, so a pick with no files can
  be changed back.
- **Type** comes first: Videos, Images and Sounds, each a tick box, any
  number at once. None ticked shows every type, and ticking all three goes
  back to none.
- **Show** comes under it, one row picked: This video only, All files,
  Uncollected (once a collection exists), then each collection. Each row says
  how many files it would show with the types and search applied.
  Right-click a collection for Rename and Delete.
- **+ Add collection** sits in a footer at the foot of the dropdown that
  stays put while a long list scrolls above it.
- **This video only** shows the files added while this video was open
  (uploaded in its editor, a frame kept from it, a thumbnail's picture or
  frame, an AI edit or cut-out made for it) and every file on its
  timeline (Tyler, 5 Dec 2026: "another default folder for "This video only"
  so that it filter videos only for that video instead of the whole
  project", then picking "uploaded here + on it"). A link import, a phone
  upload and a file added before 5 Dec 2026 only show there once on the
  timeline, because none of them says which video it came from. Which video
  added a file is kept in `video_media_video_origins`
  (`drizzle/0286_content_media_video_origins.sql`): `attachMediaToScope`
  writes it when the upload names the open video and that video is in the
  project; `listVideoMedia` reads it with `thisVideoOnly`.
- **A video opens on This video only** the first time, then on the Show row
  it was left on, kept per person and video beside the timeline's place
  ([remembered-view.md](remembered-view.md)). The ticked types follow the
  person into every video (Tyler, 5 Dec 2026: "type does not get
  remembered"). A remembered collection that
  has since been deleted shows This video only, as does deleting the
  collection on show.
- **Link imports on their way** show only under All files with videos
  showing and no search, as they belong to the project, not to a video.
- **Saved views are gone from this panel.** Any kept before 5 Dec 2026 stay
  in the shell's `saved_views` table under `editor-media:library`, unread.
- **A guest sent from Project** gets the types, This video only and All
  files: a guest has no collections and no Add collection.
- **The rows** are the standard 32px, and the picked Show row has its tick
  and no grey behind it (Tyler, 5 Dec 2026: "too much paddings", "remove the
  selected bg"). The Videos and Carousels filter menus share these rows.
- **A video's play button** shows only while the pointer is over its tile,
  or while it plays so it can be paused (Tyler, 5 Dec 2026: "This icon should
  only show up on hover").
- **No hover hint on a file.** Each tile's hint, its name and "Drag onto a
  track. Right-click for collections and delete.", went on 5 Dec 2026 (Tyler:
  "remove tooltip"). A tile still reads its file name out.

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
