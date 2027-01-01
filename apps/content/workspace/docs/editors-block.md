# The Editors block

The Editors block on the Projects dashboard's left page has three rows: Video
editor, Carousel editor and Thumbnail editor. Each row opens a table of the
projects that hold what that editor makes, with **No project** last, so a
video, a carousel or a thumbnail can be made without a project.

Tyler, 3 Dec 2026:

- "I actually think the video and courasel editor should be a tool as wel.
  Everything about them stay as is. We're just adding an extra wrinkle to it
  so that users can generate video or carousel thats off projects"
- "A thumbnail can just be a tool people can use to generate a thumbnail for
  something off project"
- "2 blocks. One called "Editors" the other renamed to "Research""

The task and his answers are in
`workspace/tasks/Tools/05-editors-and-research-blocks.md`. The Research block
is the old Tools block ([tools.md](tools.md)).

## The block

- **Where:** under the Dashboards block, above Research. A page nobody has
  written on starts Dashboards, Editors, Research.
- **Put on once.** The server adds the block to every person's page the first
  time the page is read after 3 Dec 2026, a page written before too
  (`withEditorsBlock` in `src/lib/social/projects-dashboard-page.ts`,
  `getProjectsPageAndSections` in `src/server/social/projects-dashboard.ts`).
  The page row remembers it (`sections.editorsBlockAdded`), so a block deleted
  afterwards stays deleted. "/" offers "Editors" to put it back.
- **Its rows** open `/admin/projects?editor=video`, `?editor=carousel` and
  `?editor=thumbnail` in the middle and right of the dashboard. While one
  shows, the Dashboards block has no row picked, as with a Research tool.
- **A row reopens where it was left:** pressed again later, a row opens
  inside the project it last showed, with its search. Pressed while it
  already shows, it goes back to its table of projects
  ([coming-back.md](coming-back.md), `row-places.ts`).
- **Guests** sent from the Project app have no Projects dashboard, so no
  Editors block.
- **Code:** `src/components/content-app/editors-block.tsx` (the block),
  `editors-page.tsx` (the lists), `src/lib/content-app/editors.ts` (the
  address and row types), `src/server/content-app/editors/` (the reads and No
  project) and `src/lib/api/content-app/editors.ts` (the calls).

## The Projects table

- **One row per project** that holds at least one video, carousel or
  thumbnail, then No project last whatever the sort.
- **Columns:** the project's own picture and name; Videos (Carousels,
  Thumbnails), the pictures of its last four, each over the one before, then
  a fifth tile with how many it holds, as the trackers' Channels column (Tyler,
  3 Dec 2026: "move these avatars into the video col too", "same for the other
  2 editiors"); and Last edited. The count's column sorts by that total. Every heading sorts, and the sort is
  remembered in this browser for each editor.
- **One click** shows the project on the right: its own picture beside its
  name in the header (the folder for No project), with no count under the
  name, then its last five, each opening its editor. Every project's right
  panel has that header: the Projects list's, the Editors block's and the
  trackers' (Tyler, 3 Dec 2026: "make sure they all follow the same ui";
  [project-and-flow-pictures.md](project-and-flow-pictures.md)). **A double click**, the folder button or
  Open videos (carousels, thumbnails) opens the project's list.
- **The header** has the search and one button: New video, New carousel or New
  thumbnail. From the table it makes the new one in No project.

## One project's list

- **The address** is `&project=<id>`, or `&project=none` for No project.
- **One click** shows the item on the right in the same panel a project's
  Content tab draws for it (`draft-panel.md`; Tyler, 3 Dec 2026: "just have
  2 panel share the same new one"), No project's included, with the hide
  button at its edge. **A double click**, the arrow button or the ⋮'s Open in
  the editor opens it in its editor.
- **The back arrow** says "Back to projects" and goes back to the table with
  the project picked.
- **An empty list's right panel** keeps the project's header: its picture and
  name, or the folder and "No project", the same with items or without. Its
  body says "No videos in it yet." (carousels, thumbnails); the middle says
  how to make one, so the right side does not say it again. Until 5 Dec 2026
  its header read "Video" and repeated the middle's sentence.
- **Grid and List on every editor's list** (Tyler, 9 Dec 2026: "THumbnail
  dashboard needs grid view", then of the Video editor's list: "this is
  missing grid view"): the two icons after the search in the header, as on
  a project's Content tab (`content-layout.tsx`). Grid shows each video,
  carousel or thumbnail as its card on a project's Content, in the list's
  order and search, the videos and carousels grouped by status as there
  ([content-app.md](content-app.md), "The grid"); a thumbnail has no status
  of its own, so its grid has no headings. List is the table. Each starts on Grid, and this
  browser remembers the choice for each editor on its own
  (`content-editor-video-layout`, `content-editor-carousel-layout`,
  `content-editor-thumbnail-layout`).
- **The videos' list has a project's Content controls** (Tyler, 20 Dec 2026:
  "The project content dashboard control panel has a lot of features we can
  duplicate to the video editor content dashboard", then picking all four).
  They work as they do there ([archive.md](archive.md)):
  - **What kind:** All videos, Videos or Shorts. A video with a posting copy
    of the other shape is under both.
  - **Status:** All statuses, Draft, Exported, Posted or Archived. Both
    remember the last pick on every project, apart from Content's own
    (`content-editor-video-kind`, `content-editor-video-status`).
  - **Filter** holds Sort alone: the order the table was left in, or
    **Biggest first**, which weighs each video's files and says "Measuring
    the videos" meanwhile. A click on a column heading ends it.
  - **Select,** in the header, ticks videos in Grid and List. "2 selected" then
    has Archived and Delete. Only ticked videos still on screen count. A click
    ticks, and a double click does not open the editor.
  - **Right-click** has Content's own menu (`useDraftActions`).
  - **Left out:** Carousels and Images, Most viewed and Group. The Carousel
    and Thumbnail lists keep search, Grid and List.
  - **In No project,** Delete on a finished video asks and then deletes it for
    good, as there is no page with a Bin to put it back from.
  - **The address** holds them as `only`, `stage` and `first`; Content's
    `kind` and `sort` are the Research tools' words here
    (`readEditorSearch`, `fitsVideoList`).
- **On a phone** the list's name shortens and the controls keep their width,
  so the ⋮ stays on screen.
- **New video** and **New carousel** open the same popovers as a project's
  Add, a name and a shape or a template, and the new one opens in its
  editor. **New thumbnail** makes a blank wide one and opens it.

## Pictures and names

- **Each draft's picture is the one its card on a project's Content shows.**
  A video's own thumbnail (the starred one, else the newest made), else its
  main thumbnail or its first clip's frame; a carousel's first picture, else
  its first slide drawn small; a thumbnail's picture, else its design. The
  table's stack, the right panel's last five, a project's list and
  Overview's Drafts in progress all draw it
  (`src/server/content-app/draft-pictures.ts`,
  `src/components/content-app/small-draft-picture.tsx`). Until 5 Dec 2026 a
  video with no main thumbnail and a carousel with no picture showed a grey
  icon here while Content showed a picture. A video whose first clip has no
  frame yet still shows the icon.
- **Overview's Drafts in progress** leads each row with the draft's own
  picture, and its line names the project.
- **A thin line edges each picture**, so a black thumbnail still shows where
  it ends on a dark panel. In the stack it sits inside the card coloured ring
  that parts the tiles, and the count's tile at the end sits on top of the
  last picture (Tyler, 5 Dec 2026: "this should be above"; the edge had put
  the pictures over it).
- **Names:** an untitled thumbnail is named after its video or numbered
  ([thumbnails.md](thumbnails.md), "Names"). The line under it is its shape,
  "Wide", with the video it is for ("Wide · For Eaton Centre") only when the
  name does not already say it (Tyler, 27 Dec 2026: "Remove duplication";
  `thumbnailLine`). The right panel's last five
  give a name two lines before "…", as a card on Content does.
- **A video's line** under its name is its length and shape, "0:34 · 16:9",
  and "Empty · 9:16" for a video with no clips, as its card on Content says;
  it read "0:00" until 18 Dec 2026 (Polish/15 Part 4).

## No project

- **How it is held:** one video project and one carousel project under one
  id, flagged `is_no_project` (migration 0274) and named "No project", made
  the first time something is made with No project
  (`src/server/content-app/editors/no-project.ts`). A person has at most one.
- **No `promo_projects` row.** The plan was a flagged promo row; a holder
  with none keeps it off every list of projects (the Projects dashboard,
  Promote, Overview's counts, Delete and Duplicate) with no list having to
  leave it out. The video editor and the carousel editor open on it as on any
  project, with its own style, intro and outro and media shelf.
- **Back buttons:** an editor opened in No project with no page before it
  says "Back to No project" and goes back to that editor's No project list
  here.
- **Moving:** "Move to project" in the video editor's Videos list offers No
  project last, so a video moves into it and back out.
- **Drafts in progress** on Overview names it "No project".
- **One meaning in each place.** Here No project is this holder. In YT
  Channel Tracker and IG Account Tracker, No project still means a tally
  filed under no project at all.

## Back goes where you came from

Each editor's back arrow goes back to the page that opened it (Tyler, 3 Dec
2026: "the back function should go back to where it came from NOT to content
tab"), and its tooltip names that page.

- **The pages:** the Editors block's table or a project's list ("Back to
  Video editor"), with the row still picked; Overview ("Back to Overview");
  a project's page ("Back to <project>"), with its Content filters as they
  were; and for the Thumbnail editor opened from a video, the video editor
  ("Back to the video").
- **Kept while you work:** switching videos or carousels inside an editor
  keeps the page it was opened from. Moving a video to another project
  carries it over. Going back from the Thumbnail editor to the video, and
  then back again, reaches the page the video was opened from.
- **What does not count:** the browser's Back and Forward buttons, and the
  arrow itself, never set the page an editor came from.
- **How it is kept:** per editor and per project, in this tab's session
  storage, so a reload keeps it and another tab has its own. Content's top
  left, drawn on every admin page, notes every forward move
  (`useNoteEditorMoves` in `src/components/content-app/editor-back.tsx`; the
  rules in `src/lib/content-app/editor-came-from.ts`).
- **With no page before it**, a link or a new tab, the arrow goes where it
  always did: the project's Content, No project's list, or Projects.

