# Export storage

Clear out old lets you delete every export older than a date you pick. It is
the filled button in the header of a video's Exports panel in the editor,
since Content dropped the Exports page on 1 Dec 2026 (polish batch 14), and
it still clears every video's old exports, not only the open one's. It
used to show a line such as "47 finished exports take 5.94 GB of storage."
Tyler asked for that line to go on 19 Oct 2026, and the sum behind it went
with it. The Size column still shows each export's file size.

Deleting an export, by hand or by clearing out, removes its file and its cover
from storage, not just its line in the list. A kept carousel is an export like
any other here: its ZIP is the file and its first slide is the cover. Kept
carousels have their own dashboard, Carousel exports, with its own Clear out
old (see [carousel-exports.md](carousel-exports.md)). Everything below holds
on both pages, and each page only ever counts, lists or deletes its own kind.

## What a delete removes

- **Deleting an export:** removes the video file, then the cover, then the
  row. The export's share link goes with the row, so the link stops working on
  its next request.
- **Deleting a project:** removes the file and cover of every export made from
  it, then the project. The project's delete window says its exports go too.
  Before 24 Sep 2026 a project delete left its export files in storage with
  nothing pointing at them. Any file left that way is still there.
- **Deleting a carousel:** removes none of its exports. Its kept
  exports stay, file, cover and share link, and their rows say "Carousel
  deleted". That is the opposite of a project, because the task asked for it.
- **Archived:** deletes the file of every export of the video and keeps the
  rows, which then have no `storage_path` and a `file_removed_at`
  ([archived-videos.md](archived-videos.md)). Such a row is in no list, can't
  be shared, and is passed over by Clearing out.
- **What is never removed:** pictures saved from an export with Save as a
  picture. Each one is a separate copy in your media library and stays until
  you delete it there.
- **When storage refuses:** an export whose file will not come out of storage
  keeps its row, and the page says how many were kept. Deleting it again later
  finishes the job. The rule is that a row with no file can always be deleted
  again, while a file with no row can never be found again.
- **What still leaves files behind:** deleting a whole account. That belongs to
  the shell, which removes the account's rows and none of its stored files, so
  its exports stay in storage.

## Clearing out

- **Where it is:** the button in the header of a video's Exports panel,
  filled since 27 Dec 2026 (Tyler: "This should be a primary button"). It says
  "Clear out old", or shows its calendar icon alone while the panel is under
  272 pixels wide. Its tooltip says "Clear out old exports from all your
  videos", because
  it sits in one video's panel but clears them all.
- **What it picks:** finished exports whose Made date is before the date you
  choose: a month, 3 months, 6 months or a year ago. Six months is where it
  starts. Failed exports and ones still being made are never picked.
- **What the window says before anything goes:** how many exports will be
  deleted, the date they were finished before, and how much space that frees.
  "2 exports from all your videos finished before Mar 24, 2026 go for good,
  file and cover, which frees 800 KB." With none that old it says "Nothing
  from any of your videos was finished before Mar 24, 2026, so there is
  nothing to clear out."
- **Who counts:** the server, across all your exports of that page's kind:
  video exports on Exports, carousel exports on Carousel exports. The list on the page
  only ever holds the first hundred, so it cannot do the sum.
- **What is deleted:** exactly what was counted. The window sends back the date
  the count was made against, so an export that turns six months old while
  the window is open is not swept up with the rest.

## What protects an export from a clear-out

- **A live share link.** An old export that somebody can open by link right now
  is counted apart and kept. The window says how many there are, for example
  "1 more with a live share link is kept."
- **Taking them too:** a box under the date says "Also delete the 1 with a live
  share link", with its size. Ticking it adds them to the count and the space,
  and the window then says how many links will stop working.
- **What counts as live:** a link that is not turned off and not past its
  expiry. An expired or turned-off link protects nothing.
- **A link made while the window is open** still protects its export. The
  server reads the links again at the moment of the delete.
- **Deleting one by hand:** a shared export can always be deleted from its own
  row. That window says "Its share link stops working too", and when several
  are selected it says how many of them are shared.

## Checking nothing is left in storage

The media library's orphan scan does not look at export files. It only reads
files stored under a person's id, and export files are stored under
`video/exports/` and `video/export-covers/`, so a leftover export file never
shows up there. A video is `<id>.mp4` with a `.jpg` cover, and a kept carousel
is `<id>.zip` with a `.png` cover. To check a delete, ask the bucket for the two keys the row
held, `storage_path` and `thumbnail_storage_path`. Both should come back as
not found.
