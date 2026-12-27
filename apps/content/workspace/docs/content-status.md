# Content status: Draft, Exported, Uploaded, Posted, Archived

Every video and carousel has one status, and the video editor and a
project's Content both say the same one. Nobody sets it by hand: it follows
from what happened to the video. Archived is the one exception.

Tyler, 9 Dec 2026: "WHat it needs is one unified status in the video editor
and the content dashboard". His picks the same day: the words Draft, Exported
and Posted; an Archive copy says the same words as its video; the hand-set
tag is removed from the menu, the code and the database.

## The rule

- **Draft** until the video has a finished export.
- **Exported** once any export of it has finished.
- **Posted** once any posting copy of any of its exports (an "Archive copy"
  until 16 Dec 2026, [archive.md](archive.md)) has a post that went out, on
  any network. A post that was written and not sent yet does not
  count, and neither does a copy in the Bin. This is the same count the
  Archive's "Posted" list uses.

- **Archived** is set by hand on an Exported or Posted video, and deletes its
  video files a day later ([archived-videos.md](archived-videos.md)). It wins
  over the other three. Undo, inside the day, gives back the one it had.

A carousel follows the same rule through its own exports, and can't be
Archived. A thumbnail has no
export of its own, so it is always Draft.

An Archive copy is an export, so it is never Draft: it says **Exported** until
one of its posts goes out, then **Posted**.

**Uploaded** is for a file put into a project's Content as it was, a video or
a picture, until one of its posts goes out. Nothing here exported it (Tyler,
20 Dec 2026: "If its from uploaded then it shoudlnt say "Exported"?"; it said
Exported until then). Its dot is purple. The video editor's lists hold no
uploads, so they have no Uploaded.

The rule is one SQL expression in `src/server/content-app/draft-status.ts`,
so a list can filter on it and every screen reads the same answer.
`archiveItemStatus` in `src/lib/video/project-videos.ts` is the Archive
copy's version, and an upload's.

## Where it shows

- **The video editor's Videos list:** each row says its length, then its
  status as a chip: Draft on yellow, Exported on green, Posted on grey, Archived
  on blue (Tyler,
  17 Dec 2026: "put the status into chip ui. draft with yellow bg. exported
  with green bg."). `StatusChip` is in `src/components/video-assets/status-chip.tsx`, its
  colours, `STATUS_CHIP_COLOURS`, in `src/lib/video/status-chip-colours.ts`.
  The rows sit under a heading per status with how many it has
  ([project-videos.md](project-videos.md)), `StatusHeading` in
  `src/components/video-assets/status-heading.tsx`, which Content's grid uses
  too. The list's Filter has Status: All statuses, Draft,
  Exported, Posted, Archived. The Carousels list does the same, without
  Archived. The open video's row
  changes from Draft to Exported the moment its export finishes: the list
  reads itself again whenever the header's words beside the name change.
- **The editor's header**, beside the video's name, gives the detail:
  "Exported Dec 9, 2026, not posted" or "Posted to YouTube"
  ([draft-panel.md](draft-panel.md)).
- **A project's Content:** the grid groups the cards by status, each group under
  its name, how many it shows and a dot, Draft amber, Exported green,
  Uploaded purple, Posted
  grey, Archived blue (Tyler, 20 Dec 2026: "revamp the grid";
  [content-app.md](content-app.md), "The grid"). The Editors block's video
  and carousel grids are grouped the same way. The List look says the status
  in its Status column. A finished video's posting copies fold into its one
  card since 16 Dec 2026 ([archive.md](archive.md), "One list"), and an
  upload's own card is under Uploaded or Posted. The same goes for From the
  project in New post (a copy waiting there says "Draft for here"), and the
  card's panel and the editor's Where it went out card say "Exported, not
  posted.", an upload's panel "Uploaded, not posted." A draft's card also changes
  while its panel is open: when the panel sees the video's standing change,
  such as an export finishing, the list beside it reads again. The
  Status dropdown has All statuses, Draft, Exported, Uploaded, Posted and Archived. Picking one
  shows the cards with that status, so Draft shows no uploads. It is kept in the address as `stage` and remembered
  in this browser, as before. A link kept with the old `stage=published`
  opens on All statuses.
- **The Projects dashboard's Content card** counts Drafts, Exported and
  Uploaded ([projects-dashboard.md](projects-dashboard.md)).

## What went

- **The menu's Status** (Draft, Ready, Posted) on a video's and a carousel's
  ⋮ in the editor lists. It only labelled the row and fed the Filter; Ready
  meant whatever the person setting it meant.
- **The automatic Posted mark.** When a post went out, Content used to set
  the hand-set tag to Posted. The worked-out status already says Posted, so
  that step went too; a post going out still marks its draft as used.
- **The `status` column** on `video_project_videos` and `video_carousels`,
  dropped by `drizzle/0306_drop_video_status.sql`. It ships with the deploy
  that carries this code, since the code before it still reads the column.
