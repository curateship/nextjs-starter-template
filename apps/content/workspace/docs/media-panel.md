# The Media panel

The editor's Media panel holds every file attached to the project. This doc
covers which files show, the grid and the list, how files get in, and how
they reach the timeline. A click on a file shows it in the player, which has
its own doc in [media-preview.md](media-preview.md).
Collections, the named groups the dropdown can show, have their own doc in
[media-collections.md](media-collections.md). The right panel's Media tab
shows this video's files alone, in the same tiles
([draft-panel.md](draft-panel.md)).

## The header

The header holds everything: the film icon, "Media" with how many files the
project has in a grey pill, as the Videos list's heading has (Tyler, 27 Dec
2026: "not consistence with the rest of the amount ui"), the filter icon,
Select, the list or grid icon and + (Tyler's
picture of 20 Dec 2026, "revamp the media header"). The filter was a grey
dropdown that read "This video" until 24 Dec 2026 (Tyler: "Replace this
dropdown with a filter icon instead").

- **In a narrower panel** the film icon steps aside first. At the narrowest the
  four icons are a size smaller, so "Media" stays beside them.

## Searching

The search box is at the top of the filter's menu. The words stay until they
are cleared. The icon has its dot meanwhile and its tooltip names them,
"Showing This video · “rain”", so a short list says why it is short.

## Which files show

One filter icon in the header holds every choice
(Tyler, 5 Dec 2026: "it should all be in a multi-select "All media"
dropdown. I can select by collection in the bottom of the dropdown and at
the footer of the dropdown add a "Add collection""). The code is
`MediaPicker` in `src/components/video-editor/studio-media-picker.tsx`.
Earlier the same day the type was a dropdown of its own and the collections
a footer under the files; before that, a funnel in the header opened one
menu with saved views and Clear filters, which the carousel editor's Image
panel still has ([carousel-pictures.md](carousel-pictures.md)).

- **Its tooltip says what shows:** "Showing This video", "Showing All media",
  "Showing Rain walk · Videos, Sounds". A dot on the icon says it shows
  anything but This video, which is what a video opens on. It is always
  there, so a pick with no files can be changed back.
- **The Show row comes first in those words, then the types** (Tyler,
  20 Dec 2026, of "Videos · …": "doesnt say anything useful").
- **Select** is the icon after it once there are files to tick, named in its
  tooltip, as the Videos tab's select is. While selecting, the same icon is
  Select all, "Select the 30 shown" or Clear all.
- **Type** comes first: Videos, Images and Sounds, each a tick box, any
  number at once. None ticked shows every type, and ticking all three goes
  back to none.
- **Show** comes under it, one row picked: This video, All files,
  Uncollected (once a collection exists), then each collection. Each row says
  how many files it would show with the types and search applied.
  Right-click a collection for Rename and Delete.
- **+ Add collection** sits in a footer at the foot of the dropdown that
  stays put while a long list scrolls above it.
- **This video** shows the files added while this video was open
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
- **A video opens on This video** the first time, then on the Show row
  it was left on, kept per person and video beside the timeline's place
  ([remembered-view.md](remembered-view.md)). The ticked types follow the
  person into every video (Tyler, 5 Dec 2026: "type does not get
  remembered"). A remembered collection that
  has since been deleted shows This video, as does deleting the
  collection on show.
- **Link imports on their way** show only under All files with videos
  showing and no search, as they belong to the project, not to a video.
- **Saved views are gone from this panel.** Any kept before 5 Dec 2026 stay
  in the shell's `saved_views` table under `editor-media:library`, unread.
- **A guest sent from Project** gets the types, This video and All
  files: a guest has no collections and no Add collection.
- **The rows** are the standard 32px, and the picked Show row has its tick
  and no grey behind it (Tyler, 5 Dec 2026: "too much paddings", "remove the
  selected bg"). The Videos and Carousels filter menus share these rows.
- **A video tile has no play button** since Misc 5 (5 Dec 2026): a click
  plays it in the player. Earlier that day the button had been made to show
  on hover only ("This icon should only show up on hover").
- **No hover hint on a file.** Each tile's hint, its name and "Drag onto a
  track. Right-click for collections and delete.", went on 5 Dec 2026 (Tyler:
  "remove tooltip"). A tile still reads its file name out.

## List or grid

One icon in the header switches the files between tiles and a list: it shows
the other look, and a click changes to it (Tyler's picture of 20 Dec 2026).
From 5 Dec 2026 until then it was two icons side by side, List and Grid. This
browser remembers the pick for every video (`editor-media-layout`); tiles to
begin with. The code is `MediaLayoutButton` and `MediaListRow` in
`src/components/video-editor/studio-media-list.tsx`.

- **A row** has a small picture (a video's first frame, the picture itself,
  or a note icon for a sound), the file's name on up to two lines, and under
  it the length, the size and the day: "4:12 · 1.42 GB · Recorded Mar 3, 2026".
  A file on this video's timeline has the green check on its picture's corner,
  as its tile does. A sound says "On the timeline" in words, since its picture
  is its play button.
- **A video or picture tile** has its size in the top right corner and a
  video's length in the bottom right, each a small dark label on the picture
  (Tyler, 17 Dec 2026: "put the video lenght in bottom right, size top right").
  The size steps aside while selecting, where the tick box sits. The length
  steps aside while the file is being made ready, whose note runs along the
  bottom. HDR footage says "HDR" under the tile. `TileMarks` in
  `src/components/video-editor/studio-media-list.tsx`.
- **The length** is what the worker already read making the smooth copy, the
  filmstrip or a sound's wave, so nothing new is stored for it. A picture has
  none, and so does a file none of those has been made for yet: older files
  whose copies were made before lengths were kept show the size alone.
  `lengthsByMedia` in `src/server/video/media-list.ts`.
- **A file this video uses** has a green check in a tile's top left corner
  (Tyler, 17 Dec 2026: "add a green check mark on top left ... for clip in
  use"). On a picture the check takes the corner from its ▣ mark. On a
  tile too narrow for both the size and whatever sits top left, the check or
  the ▣, the size steps aside. A row and a sound
  card say "On the timeline" under their name instead.
  Dragging the file in adds it; deleting its last clip takes it away. It is
  counted from the open timeline, not the server, so it changes as you edit.
- **A row does what a tile does.** A click shows a video or a picture in the
  player, a drag puts it on the timeline, a right-click opens Collections and
  Delete, and Select ticks it. A sound row has the sound card's play button
  on its picture. A video still getting ready says its step and percent on a
  third line, and HDR footage adds "· HDR" after the size.
- **The day is the one the file says it was recorded.** The background
  worker reads it out of each file: an iPhone video's own date, a photo's
  "taken" date (EXIF), or the time every camera writes in UTC, in that
  order. The first two are written in local time and kept as the day
  written. A UTC time, the only one a DJI drone writes, is kept as the full
  moment and shown as the day it was where you are: a clip filmed at 8pm on
  Dec 4 in Toronto is already Dec 5 in UTC, and reads Dec 4 (Tyler, 5 Dec
  2026: "fix the evening flaw"). The code is `recordedFromTags` in
  `src/lib/video/recorded-date.ts` and `mediaDayWords` in
  `src/lib/video/media-layout.ts`.
- **A file that says nothing reads "Added"** and the day it was uploaded:
  a screenshot, a drawing, most downloaded videos, and any file the worker
  has not read yet. A date before 1990 or after tomorrow is a camera with no
  clock set, and counts as nothing.
- **How the worker reads it:** each round (every 15 seconds) it takes the 8
  newest files it has not read, and ffprobe reads each from the bucket's
  public address, fetching only the parts that hold the date, so a 4 GB video
  is never downloaded. The smooth copy can't be used because it drops the
  date. It is kept in `video_media_recorded_dates`
  (`drizzle/0287_content_media_recorded_dates.sql`), as `recorded_on` for a
  local day or `recorded_at` for a UTC moment
  (`drizzle/0288_content_media_recorded_moments.sql`), both applied on live
  5 Dec 2026. A row with neither means the file was read and says nothing. A file
  ffprobe can't open, the bucket answers 404 for, or that is still not read
  after a minute is kept as read with no day, so one file never holds up the
  older ones. A refused or dropped connection, a 5xx, or a 401 or 403 (the
  bucket refusing ffprobe, which would refuse every file) stops the round and
  leaves the file for the next. `readMissingRecordedDates` in
  `src/server/video/media-workers.ts`.
- **ffprobe reads only web addresses and only the library's kinds of file**
  (`-protocol_whitelist` and `-format_whitelist`). A playlist sent in as a
  video names other addresses, which ffprobe would otherwise fetch, inside
  the server's own network too; it is refused as a file that can't be read.
  A .jpg or .png on the bucket opens as `image2`, which is on the list.
- **Live's files were read from Tyler's machine on 5 Dec 2026**, before the
  worker that reads them was deployed: 10 files, 8 with a time (the DJI
  clips filmed Dec 4, 2026). 0288 emptied the table first, because the
  earlier read had kept UTC days. Until a deploy, a new upload reads
  "Added"; from the next deploy the live worker reads each new file within a
  round or two of it landing.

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

**Files dropped from the computer** anywhere on the panel upload the same
way, empty or not. A dashed outline says "Drop to upload" while they are
over it. A file dragged from Media to the timeline draws no outline, because
it moves by pointer and is never a file to the browser.

**A file already in the project** with the same name and size asks first:
"Already in Media. Upload again?" names it. Upload again sends every file
picked; Skip, or closing the window, sends only the new ones. A check that
fails never holds an upload back. A guest's uploads are checked the same
way. `findRepeatUploads` in `src/server/video/media-list.ts`.

## Dragging several files

Tick files with Select and drag any ticked one: every ticked file goes with it
(Features/18 Part 1). The label under the pointer says "4 files". Dragging a
file that isn't ticked carries that file alone and leaves the ticks as they
are.

- **In filmed order,** whatever order they were ticked in: by the moment the
  camera wrote, a tie by name (DJI_0004 before DJI_0005), and files with no
  date last. It is the panel's own Filmed rule (`inFilmedOrder` in
  `src/lib/video/media-layout.ts`), and a test holds it and the server's list
  to the same answer.
- **End to end with no gap,** on the track they are let go on, at the nearest
  clip edge. Everything after moves later by their whole length
  ([close-gaps.md](close-gaps.md)), and so do the subtitles and Timestamps.
- **Let go on music, an Ads track or a locked track,** pictures and videos go
  on the footage track at that time instead.
- **Sounds go on a track of their own,** from the same spot. Sounds alone move
  nothing later.
- **Never inside Clip preview's clips.** Dropped there, they start where the
  preview ends.
- **One Undo step** takes them all out and moves everything back. The ticks
  clear and Select closes after the drop.
- **Nothing lands** when one file's length can't be read (the message names it),
  or when the video would pass 500 clips on a track or 50 tracks.
- **The click that ends a drag never ticks a file.**
- **The code:** `layFiles` in `src/lib/video/lay-files.ts` works out the places,
  and `LAY_FILES` in the editor store lays them.

## Coming back to the panel

The panel is drawn afresh each time its rail icon is pressed. It starts from
the files it last showed for this video and reads them again quietly, so
switching to Media and back draws the files at once. Before, it drew the
empty "Drop or import media" box until the files came back, then swapped in
the grid (Tyler, 17 Dec 2026: "there is a flicker in the media panel when i
click on the rail"). The first time in a visit, the panel stays empty until
the files arrive, and says "Drop or import media" only when there really are
none. `lastMediaShown` in `src/components/video-editor/studio-panels.tsx`;
it is kept in the browser's memory only, so a page reload starts fresh.

## More files than fit

The panel reads 30 files at a time. The next 30 load as the foot of the list
comes into view, and the foot says "30 of 84" until all of them are there.
A new Show row, type, search or order starts again from the first 30. A
refresh, such as a file finishing its smooth copy, reads every file already
on screen again, so the list never shrinks back while it is scrolled. Select
all ticks only the files loaded so far, so with more to come it reads
"Select the 30 shown".

## Adding while something uploads

The + stays on during an upload, so more files can be added; each upload has
its own row with its progress. A search or type that matches nothing says
"No file matches", and the "Drop or import media" box shows only when the list
is empty with neither.

## The order

The Order rows in the dropdown over the files pick **Newest first**, by when
each was uploaded, or **Filmed**, by the moment the camera wrote, earliest
first. A camera that numbers its files breaks a tie by name (DJI_0004 before
DJI_0005), and files with no date come last, newest first. Filmed is for a
walk's clips sent together, which land in the order they finished uploading.
This browser remembers the pick for every video (`editor-media-order`).

## Show in Media

"Show in Media" on a video, picture or sound clip's right-click
(clip-menu.md) opens the Media panel, opening the left side if it was put
away, finds the clip's file and scrolls to it with a ring round it for a
moment. Anything hiding the file goes first: the search, a type left
unticked, and a collection (the Show row goes to This video, where
every file of the video is, unless it is All files). More pages load until
the file shows. A file deleted since says so. Not on a phone, where the
Media panel is not on screen.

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

Dragging a tile onto the timeline lands the clip where it is let go. A click
never adds a clip, so browsing the panel can never drop one into the edit by
accident. A click on a video or a picture shows it in the player instead
([media-preview.md](media-preview.md)). This replaced the old behaviour where
a click added the file at the playhead.

- **The code:** `useDragToTimeline` in
  `src/components/video-editor/use-drag-to-timeline.tsx`, shared with the AI
  clip panel. A press that moved less than 5 pixels counts as a click, and
  goes to the panel's `onClick`; the AI clip panel gives none.
- **A drop sends the player back to the timeline**, so the new clip shows
  when a file was showing in the player.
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
- **Videos play in the player, not in the tile.** A click on a video tile
  shows it in the player and plays it there with its sound
  ([media-preview.md](media-preview.md)). The round play button that played
  it inside the tile went on 5 Dec 2026 (Tyler picked "Remove it": the click
  does the same thing). Pictures keep their small ▣ mark. `VideoMediaTile`
  in `src/components/video-editor/studio-panels.tsx`.
- **Each video and picture shows its file size** under its tile, such as
  "1.42 GB" (Tyler, 2 Dec 2026: "the media should show the file size"). A
  sound card already shows its length and size beside its name. While a video
  is getting ready, its step and percent sit over the foot of the video
  ([getting-media-ready.md](getting-media-ready.md)).
- **Right-click** on any tile still opens Collections and Delete. Delete's
  window says how many clips in this video use the file ("3 clips in this
  video use it."), and says nothing about clips when none do.
