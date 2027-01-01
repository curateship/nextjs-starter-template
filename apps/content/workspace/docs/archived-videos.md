# Archived videos

A finished video that is already on YouTube does not need its files here. Mark
it **Archived** and its video files are deleted, all of them, while its
subtitles, description, thumbnail and posts stay.

Tyler, 19 Dec 2026: "Add a new status called "Archived" this feature is for
videos that is already added to youtube outside of the app, to save space be
removing all the videos. I want to right click and select "Archived" and this
remove all the video files and only keep things like subtitle, discriptions
and thumbnail. The right panel should reflect a video with its clips removed
so it should not show the videos, export and share links card. Add a new card
for me to input a youtube url where this video was posted and another url for
cloud drive where I stored the video". Task:
`workspace/tasks/Features/13-archived-videos.md`.

## Tyler's rules

Settled on 19 Dec 2026, in the plan he read and started:

- **Archived is set by hand**, the one exception to "nobody sets a status"
  ([content-status.md](content-status.md)). It wins over Exported and Posted.
- **The files go after 24 hours.** Undo works until then. After that the app
  can't bring them back.
- **AI clips go too**, and the question says that making them again costs money.
- **It is the one way to save space on a finished video.** "Yes, remove free
  up space and add Archived to mass select" ([free-up-space.md](free-up-space.md)).
- **An Archived video does not open in the video editor.** Copying its
  description, downloading its subtitles and editing its thumbnail still work.
  Its description and subtitles can't be changed.
- **Guests don't see Archived videos.**
- **The old Archive button reads Hide.** It only ever hid a row in the
  editor's Videos and Carousels lists ([project-videos.md](project-videos.md)).

## Where it is

- **Right-click a video** on a project's Content.
- **A finished video's right panel**, in its footer's ⋮, and the editor's ⋮. In the
  editor the last edit is saved first, and the page goes to the video on
  Content, since there is nothing left to edit.
- **Ticked videos**: Select, tick them, and the "N selected" menu has
  "Archived · 4 videos". It counts the ticked videos that are Exported or
  Posted. Select goes off once they are Archived, so their new status shows.
  Up to 200 at once.

A Draft has no Archived row. The server refuses a Draft, a video with an
export being made, one being trimmed and one with a post waiting to go out, a
scheduled one included, since that post needs the file. It says which.

**Biggest first**, in the Content list's Filter → Sort, puts the videos that
would free the most at the top, each measured on its own.

## The question

It says what goes and how much that frees, that nothing goes for a day, that
the video can't be edited, exported or posted from here any more, how many
share links stop, and how many of its files were made with AI. It lists each
file that goes with its size, and each that stays with why.

Over several videos it adds them up. A file two of them share is listed and
counted once. A ticked Draft, or one that can't be archived now, is under "Not
archived" with why, and the rest go without it. If one of the rest can't be
archived any more when the button is pressed, none are, and the red note says
to pick Archived again.

## What goes and what stays

**Goes:**

- every video file on the timeline, with its 720p copy, filmstrip, cleaned
  sound and steadied copies;
- the file of every export, and of every posting copy made from one.

**Stays:**

- subtitles, description, thumbnails, posts, views and the YouTube numbers;
- a video file used anywhere else, or by an email. A walk and the Shorts cut
  from it share their footage: archive them together and the file goes with
  the first, or one by one and it goes with the last;
- an intro or outro, which belongs to the project or a template;
- footage in the project's Media that is not on this video's timeline.

The export rows stay without their files (`file_removed_at` on
`video_render_jobs`), because the posts, the YouTube numbers and the subtitle
file's times are read through them.

## The day's wait

- **At once:** the status, the panel and the share links. A share link stops
  working the moment it is pressed, and works again after Undo.
- **For a day:** the panel says when the files go, with Undo Archived under it.
  Undo is on the right-click and in the panel's footer too. Videos archived together are undone one by
  one, and footage an undone one uses stays. The bell says it once for all of
  them.
- **After the day:** the worker checks again what is used elsewhere, deletes
  the files, and the bell says what went, what stayed and why.
- **When storage refuses a file,** it keeps its row and the bell names it.
  "Delete the rest of its files" is then under the line on the panel, on the
  right-click and in the footer, and deletes it with no second wait.
- **Deleting the video for good inside the day** stops the wait. Its footage
  then stays in Media.

## Its right panel

No player, Video card, Exports or share link. Details is first, with what it came from and
where it went out as its tabs ([record-menu.md](record-menu.md)). Then Addresses, Description,
Thumbnail, Subtitles, What AI made (when the export kept a list) and Watched on YouTube.

- **Addresses** has two boxes, "YouTube address" and "Cloud drive address".
  The card was titled "YouTube and cloud drive" until 22 Dec 2026, which read
  "YouTube and clou…" in the panel at its narrowest (Polish/18 Part 8). A
  card folded before then is still folded. Each saves itself 700ms after
  typing stops, and at once on Enter or when the box is left. The first takes
  only the link to a YouTube video. The second takes any https link, and adds
  https:// to one typed without it. Open is under each once it is saved.
  Emptying a box clears it. The addresses are kept through Undo, so archiving
  the video again shows them again.
- **Status** lists the posts of all its posting copies, or says "Archived, not
  posted from this app."
- **The name** is renamed in the header. **The footer** has Undo Archived while the day lasts,
  and Delete, which goes to the Bin. Subtitles with a 📍 line add a Route card.

A thumbnail can still be made and edited. A frame from the video, and ideas
from it, are refused, as they read its footage.

A click, a double click, Enter and an old link to the editor all show this
panel. A video in No project shows it on the Editors block's list.

## Code

- `src/lib/video/archived-videos.ts`: the words, the refusals and the check on
  each address.
- `src/server/video/archived-videos.ts`: the plans, the press, Undo, the two
  addresses, and the worker's pass that deletes (`content-archived-videos` in
  `server-options.ts`).
- `src/server/video/archived-guard.ts`: refuses an edit, an export or a share
  of an Archived video.
- `src/server/video/space-press.ts`: how a press stands. A press is a row of
  `video_space_frees` of the kind "archive", and one runs per video at a time.
- `src/components/content-app/use-archive-video.tsx`: the question and Undo.
- `src/components/content-app/archived-video-panel.tsx`: the right panel.
- `drizzle/0315_content_archived_videos.sql`: `marked_archived_at`,
  `youtube_url` and `cloud_drive_url` on the video. `archived_at` is the older
  column behind Hide.
