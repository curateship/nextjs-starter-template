# A project holds many videos

A video project holds as many videos as you like, hundreds if need be. Each
video has its own edit. What a series shares is set once on the project.
Tyler, 1 Nov 2026: "Right now every project can only have one piece of content
and its timeline but a project can have hundreads of content."

## Tyler's rules

- "the project dashboard stays the same with its table"
- "clicking a project open 3 panel dashboard with the last video selected. the
  left panel lists the videos called "Videos" as the first selected rail tab.
  If its the first time the project open then it would select the first video,
  after that it remembers the last video"
- "why would we combine them both in projects when they're completely
  different things". Video projects hold videos. Carousels are kept apart.

## What belongs to the project, and what to each video

- **Set once on the project:** its name, its look, its picked extras, its
  guests, its first frames and AI shots, and the media shelf of files uploaded
  in it.
- **Set on each video:** its edit, its name, its shape, its pin,
  its archive, its history, its picture, its exports, its AI spend limit, and
  the viral video it copies.
- **Where it is stored:** each video is a row of `video_project_videos`, with
  the project's id on it. The project row is `video_projects`
  (`src/server/video/schema.ts`). Saving is `writeVideoTimeline` in
  `src/server/video/project-videos.ts`, the one place a timeline is written.

## Opening a project

- **From the projects table or a project:** the first video a visit opens
  starts with the Media tab picked on the left rail (Tyler, 5 Dec 2026: "The
  first load should have the media rail selected and not the videos rail").
  A video switched to from the Videos tab after that opens on Videos, so the
  list stays where it was clicked (`use-opening-panel.ts`). An address with
  `?panel=` opens on that panel.
- **Which video opens:** the one you had open last in that project. The first
  time, it is the first one in the Videos tab, which is the last edited.
- **Where that is remembered:** on the server, per person and per project, in
  `video_project_last_videos`. So it holds across browsers. A guest sent from
  Project has their own last video.
- **The address:** `/admin/video-editor/<project>?video=<video>`. An address
  with no `?video=` opens the remembered one, so every old link still works.
- **Hidden videos:** opened only when named in the address, or when every
  video in the project is hidden.
- **Archived videos** never open here, as their files are deleted. Pressing
  one, or an old link to one, shows it on the project's Content
  ([archived-videos.md](archived-videos.md)).
- **A project with no video left:** opening it writes nothing. It shows "has
  no videos" with a New video button, which asks for a name first. Opening never makes a row, because a
  link can load a page just by being pointed at.

## The Videos tab

The Carousels tab in the carousel editor is the same panel, `PiecesPanel`
(`src/components/video-assets/pieces-panel.tsx`), handed carousel calls
([carousel-project-carousels.md](carousel-project-carousels.md)).

- **Each row:** the video's picture on the left, 48px square, and beside it
  its name, then its length with its status chip beside it
  ([content-status.md](content-status.md)), then its shape and last edited date (Tyler, 4 Nov
  2026: "the title should be beside the thumbnail ... and make the thumbnail
  bigger"). The Carousels tab draws its rows the same way. The open video's
  row is shaded.
- **Clicking a row:** saves the open video's last edit, then opens the other
  one in the player.
- **The heading** is the project's name and "videos", such as "Strolling
  Toronto videos" (Tyler, 20 Dec 2026: "should be changed to "Projectname
  videos""). A long name is cut with "…" and "videos" stays whole. It is
  "Videos" alone for videos in no project and in a narrow panel. As the panel
  narrows the rail's icon steps aside first, then the count. The menu button still says Videos.
- **The count** is in a grey pill (Tyler, 20 Dec 2026: "add a bg to the
  amount"), here and in the Carousels tab.
- **The header:** the rail's icon, the heading and the count, then three
  icons, 8px apart: Select, filter and +. Select (a list with ticks) turns on
  the tick boxes and is shaded while they are on; a second press turns them
  off. The list has no search (Tyler, 17 Dec 2026: "remove search function
  and replace that slot with mass select ... and remove the select text in
  the bottom"). A guest, or an empty list, gets no Select.
- **Filter:** the funnel opens a menu drawn as the Media tab's: Sort (Last
  edited, Newest, Name), Status (All statuses, Draft, Exported, Posted, Archived,
  [content-status.md](content-status.md)) and Show (Videos
  or Hidden), each with a tick on the one picked, and Clear filters under a
  line once one is set. Pinned videos stay on top whatever the sort. Under
  them, drafts come first, then exported videos, then posted, then Archived ones, each group
  in the picked sort (Tyler, 17 Dec 2026: "sort by exported in the bottom and
  draft at top"). Each group has a heading, Pinned, Draft, Exported, Posted or
  Archived (Tyler, 24 Dec 2026: "Add label divider with amount here"), with how
  many are in it beside the name, in a grey pill. There is no line, and room
  under each group's last row sets the groups apart (26 Dec 2026: "move the
  amount to be beside the label with bg", then "remove border and add some
  spacing at the end of list"). The number is the whole project's
  (`group_counts`), not only the rows loaded so far, and a pinned video
  counts under Pinned alone. The Carousels list has the same headings. The
  tab asks for it with `draftsFirst` (`orderFor` in
  `src/server/video/project-videos.ts`); everything else that reads a
  project's videos, such as the Editors block on Content, keeps last changed
  first.
- **New video:** the + opens a small window asking for a name ("Name this
  video" in the empty box) and a shape,
  then Create video makes it and opens it. Every new video starts as Draft;
  the status tabs came off on 5 Nov 2026 (Tyler: "remove the status tabs, new
  videos are alwayhs draft first"). It never makes a video by
  itself or with a made-up name (Tyler, 1 Nov 2026: "Click add should not
  automatically add a video with a random name"). A project with no videos
  asks the same from its New video button.
- **It remembers the shape and Start from:** the window opens on what this
  browser last picked in it, in every project and from every New video
  button (Tyler, 17 Dec 2026: "when i create a new video. it doesnt remember
  the shape. make it remember", then "shape and template"). The first time,
  the shape is the open video's and Start from is From scratch. A template
  that has since been deleted leaves From scratch. The keys are
  `new-video-aspect` and `new-video-template`, in
  `src/components/video-editor/new-video-popover.tsx`.
- **Start from:** From scratch, or one of your templates (Tyler, 5 Nov 2026:
  "If I create a new video, I can select a template or start from scratch").
  A template sets the shape from its platform and opens the video on the
  Templates panel with it picked ([templates.md](templates.md)). A guest is
  not offered templates.
- **A row's right-click:** Mass select, Duplicate, and Delete under a line
  (Move to the Bin on a finished video),
  as a video draft's on a project's Content (Tyler, 5 Dec 2026: "Enable
  right click to delete and mass select", of this list too). Mass select
  turns on the tick boxes, as the header's Select does. A guest gets the browser's own
  menu.
- **A row's menu:** Rename, Duplicate, Move to project, Pin, Hide (or Show
  again), Send to Promo, and Delete, or Move to the Bin on a finished video. Hide only takes the row out of the list
  and deletes nothing; it read Archive until 19 Dec 2026, when Archived became
  a status of its own. An Archived video's row has no Duplicate. It held the three hand-set statuses
  until 9 Dec 2026, when the status became worked out
  ([content-status.md](content-status.md)). Send to Promo sends
  the video's newest finished export ([send-to-promo.md](send-to-promo.md)),
  and is left off for a guest.
- **A video asked for in Promo** shows "Asked for in the project:" and the first
  line of the brief under its name, with the whole brief on hover.
- **In the editor's Videos list** the request's line is left out when it says
  no more than the video's name, and a longer one wraps to three lines
  (`src/lib/video/request-note.ts`).
- **Duplicate:** the copy goes in the same project, named "copy". It takes a
  moment before its original's last edited time, so under Last edited it sits
  right under it. Under Newest it is at the top.
- **Move to project:** lists your other projects. If they can't be read, the
  window says why, with Try again. The video's history,
  exports and briefs go with it. Its first frames and AI shots stay with the
  old project. Clips already on its timeline keep playing.
- **Mass select:** Select in the header. Ticked videos can be hidden,
  moved or deleted in one press.
- **Delete on a draft:** asks first, and says how many videos and exports go,
  and that first frames, AI shots and the media library stay. If they can't be
  counted, the window says why, with Try again, and Delete still works.
- **Move to the Bin on a finished video:** it goes to the project's Bin for 30
  days without asking, as on the project's Content page (Tyler, 16 Dec 2026:
  "Bin for 30 days"; this list since 25 Dec 2026). The Carousels tab does the
  same. If it was the open one, the editor opens another. No project has no
  Bin, so everything there is Delete and asks.
- **Drafts and finished ones ticked together** show two rows in the Select menu,
  "Move 1 video to the Bin" and "Delete 2 drafts".
- **A filter that finds nothing** says so, with Clear filters under it.
- **A long list:** 200 at a time, with Load more.
- **Guests:** a guest sees the tab and can open any video in the project.
  Making, renaming, moving and deleting videos are the owner's alone.

## AI spend

- **Per video:** each video has its own limit, set in the settings window
  opened from the editor. The Spending card names the open video.
- **What counts:** every AI call writes the project's id and the open video's
  id onto its row of the AI meter. A first frame or AI shot is paid for by the
  video that was open when it was made, though it belongs to the whole
  project.
- **The project's total:** until 5 Nov 2026 the inspector's Project card
  showed the video's AI spend, with the whole project's total on hover. Tyler
  had the card removed that day ("remove this card"), so no figure shows in
  the editor now. The meter still records every call.
- **A picture made from Assets** in a project's look names the
  project only. It counts toward the project's total and no video's limit.

## The projects table

- **Same table:** each row now shows how many videos the project has, their
  lengths added together, and the shapes they are in.
- **Its picture:** the picture of its last edited video. The "Copies" line
  shows the viral video its last edited copying video copies.
- **Duplicate:** copies every video, with its edit and spend limit,
  plus the look, extras and first frames.
- **Delete:** says how many videos go, then everything else as before.

## Languages and kept work

- **A language copy** is a new video in the same project, named "My Short
  (Spanish)", and remembers the video it came from.
- **A refused save** (another window saved first) is kept as a new video in the
  same project, named "(unsaved edits)".

## The move from one video per project

Migration `drizzle/0145_video_project_videos.sql` did it.

- **Every old project** became a project with one video. That video has the
  project's own id, so old links, guest links and handoffs still find it.
- **Its history, picture, exports, briefs and AI meter rows** were given that
  video's id.
- **Left for one release:** the old columns on `video_projects` (timeline,
  aspect, version, spend limit, copied video, language) and the old
  `video_project_thumbnails` table. Nothing reads them. The release before
  0145 still does, for the minute or two a deploy runs both.
- **The trigger `video_id_from_project`** fills in a video id when that older
  release writes a history row, export, brief or editor window during the
  deploy.
- **Deploy web and worker back to back.** Between the two, the older worker
  could render an export from the frozen old timeline. Try again on that
  export fixes it.
- **Owed:** a later release drops the old columns, the old thumbnails table
  and the trigger, once this release is live everywhere.
