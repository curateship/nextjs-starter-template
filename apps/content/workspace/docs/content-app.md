# Content: Video, Promo and Viral in one app

Content is one app holding what Video, Promo and Viral did as three. A
project is one thing you promote. Its page holds the research that finds ideas
(from Viral), the videos made for it (from Video) and its posts and comments on
every network (from Promo). The task is `workspace/tasks/01-content-app.md`.

Tyler, 26 Nov 2026: "I want to create a new app called "content" that
combines viral, video and promo into one big app", then "like create one
project and inside that project 3 panel dashboard, the left panel have viral,
video editor and promo". His answers the same day:

- **Name:** "Content".
- **Start from:** "Copy Video to a new app".
- **The editor:** "Option 1: whole screen".
- **The old apps:** "Retire them", once Content works.
- **Data:** "Start with dummy data so we can have a better visual view how
  everything works".
- **Thumbnail:** "Leave it separate".
- **A project:** "One thing you promote".
- **Carousels:** "Own dashboard, as today". Replaced on 27 Nov 2026 (Tyler:
  "Merge Carousels into projects, I can create a video, now I want to be
  able to create a carousels"): a project's carousels are its own, below.

## Where it runs

- **Port 3029**, from `local-apps.json`. Its own local database is on port
  54617, named `content`, in the `content-postgres-1` container.
- **`.env.local`** was written the way the Personal IDE writes one: Promo's
  shared keys (storage, the secret encryption key), then the three lines with
  Content's own origins, database port and address.

## What came from where

Content is a copy of Video, with Promo's and Viral's own files added. All
three were copies of the same shell, so the shell's files were already the
same in each, and only each app's own files moved.

- **Video:** everything, copied first. Its code is under `video/`,
  `video-editor/`, `video-assets/`, `video-flow/` and `carousel-studio/`.
- **Promo:** under `social/`, `phones/`, `browser/`, `archive/`, `bans/` and
  `viral-link/`, with `docker/browser/` and `rack/`.
- **Viral:** under `viral/`.
- **Content's own code** is under `content-app/` in `src/server`,
  `src/components`, `src/lib` and `src/lib/api`. The shell already has a
  folder called `content` (its pages and announcements), so Content never uses
  that name for its own.
- **Tables keep their names.** `promo_*`, `viral_*` and `video_*` tables are
  the same tables as in the three apps. Content's two own tables are
  `content_sample_made` and `content_navigation_added`
  (`drizzle/0257_content_app.sql`).
- **Migrations:** Video's run first, as they were (`0000` to `0189`). Promo's
  own came next, renumbered `0190` to `0243`, and Viral's `0244` to `0256`, each
  in its old order. Code and docs name the new numbers.
- **Docs:** the three apps' docs are in this folder. Where two had a file of
  the same name, Video's project guests became `video-project-guests.md`, and
  `README.md`, `no-success-toasts.md` and `shell-integration.md` each hold all
  three.

### Who may use it

Only an admin uses Content. Tyler, 30 Nov 2026: "do 2", picking "Admins only"
over capping what a member may spend.

- **Why.** Sign-up is open and the AI keys are the whole app's. Video was
  built for members who sign up and edit their own videos, so about 180 of
  its server calls let any signed-in account in, and a stranger who
  registered could have run its AI tools on the owner's keys. Promo's and
  Research's calls were an admin's already.
- **Video's calls** use `adminGet` and `adminPost`. The calls a guest sent
  from Project may make use `editorGet` and `editorPost`, which let in an
  admin or that guest ([video-project-guests.md](video-project-guests.md)).
  The actor picture address refuses a non-admin too.
- **Still open on purpose:** a share link, which people with no account open,
  and a phone sending files through a link an admin made.
- **What keeps it so.** `src/lib/api/video/admin-only.test.ts` reads every
  server function of the video part and fails on one that lets a plain
  signed-in account in. `src/server/video/editor-door.test.ts` checks the
  editor's door.
- **Each admin still sees their own.** Projects, media, collections and
  exports belong to the admin who made them, as they did.

### One copy of what two of them brought

Video and Viral each brought their own copy of the code that asks an AI,
downloads a video and breaks it down. Content keeps one of each, so a fix
lands for the editor and for Research together.

- **Asking an AI:** `src/server/video/gemini.ts`, `openai-json.ts` and
  `anthropic-json.ts`, with every sentence they can show in
  `src/lib/video/ai-providers.ts`. The editor's writer
  (`src/server/video/writer.ts`) and Research's (`src/server/viral/writer.ts`)
  both call them. Each says where its writer is picked, so "no credit
  left" names Settings → AI for the editor and the ⋮ of Projects for Research.
- **Downloading a video:** `src/server/viral/download.ts`, the one check of a
  pasted link and the one call to yt-dlp
  ([import-from-a-link.md](import-from-a-link.md)).
- **Breaking a video down:** `src/server/viral/analysis.ts` asks Gemini, and
  `src/server/viral/saved-video-jobs.ts` is the worker. Research's saved
  videos (`viral_videos`) and the editor's older ones (`video_viral_videos`)
  are two tables with the same job columns, so each side hands the worker its
  table and what is its own: Research fills Vault copies and counts the cost
  on its project, the editor plays the lighter copy.
- **Showing a breakdown:** `src/components/viral/breakdown-panel.tsx`, as
  cards in Research and as flat sections in the editor's Copy panel (`flat`).
- **Small shared pieces:** the API key card and the save-after-typing hook in
  `src/components/video-editor/`, and `ffmpeg.ts`, `r2-response.ts`,
  `unique-violation.ts` and `asset-factories/media.ts` in `src/server/video/`.
- **Left as two on purpose:** the Project app's sign-in notes
  (`project-handoff.ts` in `src/server/social/` and `src/server/video/`) keep
  their own tables and cookies, and the two door checks (`editor-guards.ts`)
  let different people in.

### The option files

`src/app/options.ts`, `server-options.ts` and `open-endpoints.ts` hold the
three apps' answers together.

- **Settings:** the three apps' settings, except the ones that set up a link
  between two of them, are in the left ⋮ of Projects and Anti Detect, not on the
  Settings page ([where-settings-live.md](where-settings-live.md)). Video's and
  Viral's YouTube settings are one row, Research's key and units first, then the
  channel the retention curves are read from.
- **Background workers:** all 33 of the three, except Viral's menu job, which
  would add Viral's own section and make its dashboard home. Content's menu
  job runs in its place ("One left menu" below).
- **Phone share target:** Viral's, so a video shared from a phone opens Save
  to Research (`phone-save.md`).
- **Notices:** Promo's, so a proxy or comment notice opens where it belongs.

### The Project app's two links

The Project app sends people into Video ("Edit video") and into Promo ("Open
in Promo") at the same address, `/handoff/project`, and asks both for a task
card's name and picture at `/api/connect/project/record-card`. Content answers
both addresses once:

- **The handoff** reads which app the note is for (its `app` claim, `video` or
  `promo`) and hands it to that part, which checks the note's stamp as before
  (`src/server/content-app/project-handoff.ts`). A changed claim no longer
  matches its stamp, so reading it first lets nobody in.
- **The card** checks the stamp once, then looks the record up as a video
  project first, then as a project.
- To use them, Project's Video and Promo addresses both point at Content.

## One project

A project is a row in `promo_projects`, and its own Research row (kind
`home`, holding its Vault ideas, hooks and topic), its videos and its
carousels are a row in `viral_projects`, one in `video_projects` and one in
`video_carousel_projects` **under the same id**
(`src/server/content-app/projects.ts`). The same id is the link: the
project's page, its Vault, its video editor and its carousel editor all
open on it. IG Research's projects are rows of their own, kind `research`,
filed under a project by `content_project_id` ([ig-research.md](ig-research.md)),
and are never turned into projects.

- **Made together.** New project and Duplicate make all four rows. A
  duplicate's research, videos and carousels start empty, as a new
  project's do; its carousel look and caption footer are the first one's.
- **Named together.** Renaming the project renames the other three.
- **The topic is the description.** Every save of the description writes its
  plain words into `viral_projects.topic`, which every analysis of a research
  project filed under it writes its script for.
- **Deleted together.** Deleting a project deletes its videos, with their
  files, its thumbnails, with their pictures unless something else uses one,
  then its carousels, then its research, with its vault files, then
  the project. A research project filed under it stays, filed under no
  project. A video whose files would not come out keeps the whole
  project, with why. The carousels go with no question (Tyler, 27 Nov 2026:
  "Merge Carousels into projects"); their kept exports stay, as when one
  carousel is deleted. A carousel in another project that was made from this
  one's videos stays there. Its Flow runs stay (Tyler, 28 Nov 2026: "Keep the
  runs"): each keeps its steps and stays saved, with no project, and the
  video it saved goes with the project ([flow.md](flow.md#where-it-is)).
- **No row is left loose.** The editor's New project still makes a video row
  of its own. Viral's New
  project, sample, folders and notes save, and Video's Duplicate, rename, pin,
  archive and folders, had no button left in Content and were removed on 29
  and 30 Nov 2026. A project archived in the old Video app still stays out of
  every list of video projects. Each of
  those two, every read of a list of projects, and every
  opening of the carousel editor makes a project of any research, video or
  carousel row that has none, under the same id and name
  (`adoptLooseParts`). So a carousel project made before 27 Nov 2026 shows on
  the Projects dashboard as a project of the same name (Tyler: "Becomes a
  project").
- **No project is the one exception.** Each person has one video row and one
  carousel row under one id, flagged `is_no_project` and named "No project",
  with no `promo_projects` row. It holds what was made in the Editors block
  with no project ([editors-block.md](editors-block.md)). Having no promo row
  keeps it off every list of projects, Promote and the Projects dashboard
  among them. `adoptLooseParts` leaves it alone, so it never becomes a
  project. "Move to project" in the video editor's Videos list offers it
  last, so a video moves into No project and back out.

## The Projects dashboard

Promo's Projects dashboard, at `/admin/projects` (`projects-dashboard.md`).
One click on a project's row shows its summary on the right, and a double
click opens the project's page ([one-click-two-clicks.md](one-click-two-clicks.md)).

Its left panel keeps what belongs to every project at once (Tyler, 27 Nov
2026: "Right now the dashboard doesnt make a lot of sense"):

- **The Dashboards block:** Overview, Projects, Accounts, Messages, Assets,
  Flow and Viral. Assets is the actors and their extras, which were the Actors
  page in the left menu ([Assets](assets.md); Tyler, 28 Nov 2026: "Merge
  actor to project. CHange "Actor" to "Assets" and put that link in the
  project's dashboard").
  Flow is the flows and their runs, Flows and Runs as tabs, which were Flow's
  own dashboard in the left menu (Tyler, 28 Nov 2026: "I want to merge flow
  to projects", "One Flow row, two tabs"; [flow.md](flow.md#where-it-is)).
  Accounts stays every project's accounts with a tab per network (Tyler: "Just
  leave the unified accounts dashboard the way it is now").
- **Viral:** one row whose middle has Vault, Hooks and Formats as tabs
  (Tyler, 27 Nov 2026: "remove the viral block and add a "Viral" link in the dashboard. Clicking on that link will show 3 middle tabs "Vault, hooks and format""). It replaced the Viral block of the same day.
- **The Editors block:** under Dashboards, Video editor, Carousel editor and
  Thumbnail editor, each opening a table of projects with No project last
  (Tyler, 3 Dec 2026: "2 blocks. One called "Editors" the other renamed to
  "Research""; [editors-block.md](editors-block.md)).
- **The Research block:** under Editors, a row per small tool, YT Channel
  Tracker the first, each opening in the middle and right of this dashboard
  (Tyler, 28 Nov 2026: "Create a new block called "Tools"", renamed Research
  on 3 Dec 2026; [tools.md](tools.md)).
- **Voices and the Archive are not sections.** Each is a project's own:
  Voices in the Assets tab's dropdown on a project's page, and the project's
  Content block (Tyler: "The voice should not be its own sidebar link", "Archive
  should also not have its own link either"). An old address to either lands
  on Projects, and a person's saved order or hidden rows naming them are read
  without them.

Viral's three are Research's lists that belong to no one project (Tyler,
27 Nov 2026, of Research's own dashboard: "I thought we merge that into the
project itself"):

- **Vault:** every project's saved ideas, each opening on the right, as
  Research's dashboard showed them.
- **Hooks:** the hooks from every project's analysed videos, and your own,
  with Write hooks like this.
- **Formats:** saved formats that write scripts for any project.

They are Research's own section screens, read when they show
(`src/lib/content-app/research-search.ts`), showing every project's. The
Projects block narrowed them to one project; since it went, only a saved view
that holds a project does.

The left panel has no Projects block (Tyler, 27 Nov 2026: "Remove projects
block. List row only"): a row of the Projects list opens the project, and the
same left panel stays while it shows (`useProjectsLeft` in
`src/components/content-app/projects-left.tsx`). Their rows carry no count. Research's
separate dashboard, at `/admin/viral`, is gone: its Overview and Projects rows
repeated this dashboard's.

Overview has three widgets more, one for each of Content's other jobs
(`src/server/content-app/widgets.ts`):

- **Found today:** each IG Research project's finds of the last 24 hours,
  with how many are new, each opening the research project in IG Research
  ([ig-research.md](ig-research.md)).
- **Drafts in progress** (Videos in progress until 27 Nov 2026, when
  carousels joined; its stored id stays `videos-in-progress`): the video and
  carousel drafts, last edited first, each naming its kind and project and
  opening in its editor. A draft is every video and carousel not archived in
  its editor, whatever its status ([content-status.md](content-status.md)),
  as on a project's Content, so the two list the same drafts. It
  read only the editor's Draft tag until 2 Dec 2026 and left out a flow's
  finished video, the sample's "3 moves for people who sit all day".

- **Runs waiting on you** (Tyler, 28 Nov 2026: "Runs waiting on you"): the
  Flow runs stopped at Wait for my OK, at a price's OK, at a step waiting
  for its boxes and its button, at Save, or at a failed step, last changed
  first, each saying why and at which step, and its project. A press opens
  the run's steps on its project's Flow tab, or on the Flow row for a run
  with no project. A run is never a draft before it is saved (flow.md:
  "Flow should not create draft until it is saved"), so it is never in
  Drafts in progress.

A person who never arranged Overview starts with Found today, Drafts in
progress, Runs waiting on you and Posts that need you on top, four across
("Yes, on top"), and Messages waiting, Accounts by status and Project storage
("Archive room" until 16 Dec 2026) under them. Somebody who arranged Overview before adds Runs waiting on you
from Manage widgets. Bans and Results are a Manage widgets
away.

## A project's own page

`/admin/projects/<id>`, opened from its row on the Projects list. Tyler,
27 Nov 2026: "When clicking on a project. I dont want the left panel to change
so that means we can remove the project's overview and its widgets. The
networks tab can go in the middle panel content sub header tabs. The flow
would look like this: click project > middle and right panel change > middle
panel first load will be it's content archive. The middle panel header would
have these tabs [Content] [Research] [Promote] The idea is we move all the
blocks per project to the middle panel". His answers the same day: "Remove
projects block. List row only", the project's videos "Inside Content", "A
Posts / Commenting switch", and "A ⋮ on the project's tabs". After the first
build: "remove the name", "I dont like the 2 extra subheader. Lets put them
all in the top header so we have just one header. The tabs can now be either
dropdowns or filter", the ⋮ after the list's New button, the Archive's Bin and
zip "should be buttons on the right", Research's two ⋮ "should be merged",
and "move discritption to general. it dfoesnt need its own tab". The task is
`workspace/tasks/Content/03-project-in-the-middle-panel.md`.

- **The left panel** is the Projects dashboard's, unchanged, with Projects
  picked in its Dashboards block.
- **The middle has one header** per list: the arrow back, Content and
  Promote, the tab's own dropdown, the list's own dropdown and buttons,
  then the project's ⋮. `projects-dashboard.md`, "The one header", has the
  order and how it gives way on a narrow window.
- **The arrow back is the shell's `HeaderBack`** in every middle header: a
  project's page, an editor's list, a tracker's project and tally, Compare, IG
  Research and Same idea. It starts where the table's words start
  (`docs/shell/three-panel-pieces.md`, "The way back in a header"). The arrow
  in a tracked video's or post's right panel, and the editors' own, are still
  Content's: the shell's arrow has no place in a record's header and takes no
  address with a search part yet.
- **Content** is the page's home and its plain address: one list of the
  project's videos and carousels, a finished one's posting copies folded into
  its card, then its uploads, with the first on the right (`archive.md`, "One
  list"; Tyler, 27 Nov 2026: "All content should show draft too", then 16 Dec
  2026: "Fold it into the list"). Until 16 Dec the editors' cards sat under In
  the editors and the copies under Archive. After Filter it has two dropdowns
  (`content-kind-menu.tsx`):
  - **What kind:** All content, Videos, Shorts, Carousels, Images. Shorts
    are the videos made 9:16, and since 16 Dec 2026 a video with a tall
    export too; Videos the rest, finished or not, uploads alike (Tyler, 5 Dec 2026: "create a new filter for shorts"). A
    short is still stored as a video, told apart by its shape alone; an
    uploaded video has no shape on record, so it is under Videos. The
    address says `?kind=short`. A draft is a video or a carousel, so it shows
    on All content and its own kind. A
    thumbnail for no video shows on All content and Images; one for a
    video shows in that video's right panel instead ([thumbnails.md](thumbnails.md)).
  - **Status:** All statuses, Draft, Exported and Posted, the one status the
    editor's lists say too ([content-status.md](content-status.md); Tyler,
    9 Dec 2026: "one unified status in the video editor and the content
    dashboard"). It was Draft and Published from 27 Nov ("There should be
    another drop down for "Status" and move draft there, we also need
    Published"). A guest has no drafts and no Status. The address keeps it
    as `?archive=1&stage=exported`,
    since a network's Accounts tab has a `status` of its own.
  - **Both are remembered** ("make app remember its last filter"): the What
    kind and Status last picked hold on every project, in this browser,
    until another is picked (`content-what-kind` and `content-status` in
    `workspace.tsx`). One in the address, as a pasted link or the editor's
    way back to Draft has, wins. A guest keeps only What kind.

  After Filter, **Grid and List** ("Shouldnt there be 2 icon for list and grid ?") show it as cards or as one table with the same
  columns for drafts and every kind: Item, Kind, Length, Status, Last change
  (`content-layout.tsx`). This browser remembers the pick, a grid to begin
  with; a header narrower than 32rem, as on a phone, leaves the two icons out.
  Once one of the project's walks has a route, a third icon, **Map**, shows
  every walk on one Google map ([route-map.md](route-map.md)).
  One click on a draft shows it on the right, marked open, and keeps it in
  the address as `?draft=`; a double click opens its editor on the whole
  screen ([one-click-two-clicks.md](one-click-two-clicks.md)). The panel on
  the right is the same one the draft's editor shows with nothing picked
  ([draft-panel.md](draft-panel.md)).
  **The grid** (Tyler, 20 Dec 2026: "revamp the grid", with a picture;
  `content-grid.tsx`, shared with the Editors lists):
  - **Grouped by status,** Draft, Exported, Uploaded, Posted, Archived, each
    under its name, a coloured dot (`STATUS_DOT_COLOURS`) and how many cards
    it shows in a grey pill (Tyler, 26 Dec 2026: "Add amount number with bg
    here"). The count follows the search and Filter, and Group's own headings
    have it too. A status with nothing in it has no heading. The order picked
    in Filter holds inside
    each group, and a group's videos and carousels come before its uploads.
  - **Five across** on a wide middle panel, fewer once a card would be under
    13rem, one on a phone. The columns are taken a little short of a fifth of
    the row, because a browser rounds widths up: with no room to spare the
    last card jumped to the next row and back while the panel was dragged,
    and the whole list flashed (Tyler, 20 Dec 2026).
  - **The picture is plain,** with only its length in the bottom right
    corner. A carousel's corner says its slides, a thumbnail's Wide or Tall,
    and a picture's its size, each with its icon; an uploaded video with no
    length read says its size. The name is underneath, on up to two lines.
  - **A video with nothing on its timeline** says "No footage yet" in a grey
    box, with no length.
  - **Every box is wide.** An upright or square item sits whole in the middle
    of its box, so its shape still shows (Tyler, 28 Nov 2026: "so that we can
    identify vertical, horizontal or square better") and the names line up.
    Shapes are held between 9:16 and 16:9 (`card-shape.ts`).
  Until then every card was one height and as wide as its shape, four wide
  ones across, with its status, length and name on the picture.

  The Drafts list that was a
  choice of the dropdown is gone into Status.
- **Research** left a project's page on 30 Nov 2026 for IG Research, the
  Research block's second tool, which reads Instagram alone (Tyler: "I want to
  take out the research feature from project into a tool";
  [ig-research.md](ig-research.md)). The old address,
  `/admin/projects/<id>/research`, opens IG Research on the research project
  filed under the project, or on its list.
- **Promote**'s dropdown picks a network, named alone, and shows its own
  posts. Commenting on other people's posts is the Commenting block on the
  Projects dashboard's left page since 28 Nov 2026, every project's posts in
  one list (Tyler, 27 Nov 2026: "Reddit has its own block and x commenting
  has its own block"; [Commenting: one block, a row per network](commenting.md)).
- **The project's ⋮**, last in every header, holds General (Name,
  Description, AI spend cap, Pin, Pause, Lock description, New
  project, Duplicate, Delete) and Networks. The description is what the AI
  is told and the topic scripts are written for. The name, cover, topic,
  duplicate and delete are the whole project's.
- **What went:** the project's own left panel with its Dashboards, Viral,
  Content, Research, Videos and Promote blocks, and the project's Overview
  with its widgets. The Projects dashboard's Overview stays; its Found today
  opens a research project in IG Research, Drafts in progress the editor, and Project storage
  the project's Content.
- **A guest sent from Project** has no left panel, since it lists every
  project, no arrow back, no Research block and no commenting (Tyler, 27 Nov 2026:
  "No commenting"). A guest's plain address opens
  Promote's first network, as it always did, and Content is `?archive=1`,
  All content alone. The ⋮ holds General with the Description row alone. Viral's
  and Video's screens have no way in for a Promo guest. This was a reading,
  not one of Tyler's answers.

## Accounts, Assets and Flow, tabs of a project

Accounts is a tab of a project's page, after Content and Promote (Tyler,
28 Nov 2026: "voice and accounts moved here as tabs"). Assets follows
Accounts the same day ("put the assets tab here"), and Flow follows Assets
("I want to merge flow to projects"). Voices was a tab of its own beside
Accounts until 30 Nov 2026, when it became the last choice in Assets'
dropdown (Tyler: "for projects. move voice into assets"). Until
then each was a choice at the end of every network's list dropdown on Promote
(Tyler, 27 Nov 2026: "The voices goes into the middle tab for its own
network", and of accounts, "A tab on each netowrk"); those choices are gone.
`ProjectPaneColumns` in `src/components/content-app/network-panes.tsx` draws
them.

- **Accounts:** this project's accounts, every network's, with a **Which
  network** dropdown after Filter (All networks, then the
  project's networks), the Accounts section's Filter, In use and Retired, and
  the account on the right. New account puts the account in this project,
  and its form says "It goes into this project." (it told you to put it in
  a project afterwards until 28 Nov 2026).
  The unified Accounts on the Projects dashboard stays as it is.
- **Assets:** every actor and extra, the same list as the Projects
  dashboard's Assets row, with a **Which assets** dropdown after Filter
  (Actors, Clothing, Backdrop, Props, Hair and makeup, then Voices) and
  the picked one on the right ([Assets](assets.md)).
- **Voices**, in Assets' dropdown: every voice, the list, New voice, and the
  voice on the right saving as it is typed. A voice is shared, so a change
  shows wherever it is used; the line under its name says which accounts use
  it. The Projects dashboard's Assets row has no Voices.
- **Flow:** this project's runs, the ones started from it or saved into it
  (Tyler, 28 Nov 2026: "This project's runs"), with **Run a flow** in the
  header, a popover of the flows that starts a run here at once. A run's
  steps open in place of the table, and their arrow comes back to it
  ([flow.md](flow.md#where-it-is)). A video a run saved here has
  its Video card name the flow that made it, the name opening the run
  ([draft-panel.md](draft-panel.md)). Its card had a "From <flow>" link
  under it until 16 Dec 2026 (Tyler: "remove this").
- **One header:** the project's controls with the tabs, then the list's own
  search, dropdown, Filter and New, and the project's ⋮ last.
- **The address** holds `pane=accounts`, `pane=assets` or `pane=flow`, with
  Accounts' network in `platform`, Assets' kind in `asset` (`asset=voices`
  for Voices),
  Flow's open run and step in `run` and `step`, the open voice, account,
  asset or run on the right in `open` and the Filter's keys. Another tab leaves them. An old link naming a network with
  a pane opens the tab.
- **Below 1500px** the five tabs are the project's tab dropdown, as Content
  and Promote were. From 1500px they are also the dropdown wherever they
  would run under the header's buttons, so Content shows the dropdown up to a
  window 1,560px wide and its tabs from 1,580px (`TabsOrDropdown` in
  `project-top.tsx`; measured 1 Dec 2026 with five tabs, where six needed
  1,670px and seven about 1,780px).
- **On a phone** that dropdown says the page's name, with New and the ⋮ beside it.
  Every other button is on a second row with the search box. Commenting's
  buttons and its search box are on one row under its tabs.
- **A guest** sent from Project has none of the three: voices, accounts,
  assets and runs are the owner's.

## The video editor and the carousel editor

A video opened from Content, a draft or a video just made with Add → Create
video, opens the editor on the whole screen, and so does a carousel in the
carousel editor
beside the left menu, as Video's editor always was (Tyler, 26 Nov 2026:
"Option 1: whole screen").

- **The back button**, first in its header, is an arrow that goes back to
  the page the editor was opened from, whatever it was, and its tooltip
  names that page (Tyler, 3 Dec 2026: "the back function should go back to
  where it came from NOT to content tab";
  [editors-block.md](editors-block.md#back-goes-where-you-came-from)). Opened
  with no page before it, from a link or a new tab, it goes to the project's
  Content, its tooltip "Back to <project name>": Status Draft when the
  address says `?from=drafts`, All content otherwise (Tyler, 27 Nov 2026:
  "clicking back to content archive shows a list ... but it was a grid before
  that?"; `src/components/content-app/editor-back.tsx`). No project then goes
  to that editor's No project list in the Editors block, and a video project
  outside any project to the Projects dashboard. It carried the project's
  name until polish batch 14, which beside the video's name read "Sa…" at
  1440.
- **Thumbnail** in the video editor's header opens the Thumbnail editor on
  this video's thumbnails ([thumbnails.md](thumbnails.md)). The editor's own
  Thumbnail section left on 3 Dec 2026 (Tyler: "a thumbnail is not a video so
  an image editor deosnt belong in something called video editor").
- **The carousel editor's back button** is the same button, with the same
  `?from=drafts` (`src/lib/video/carousel-search.ts`), in place of the old
  arrow back to the Carousels list.
- **The top bar shows what the Projects dashboard's does** at its top left:
  Projects, marked, then the links under it in the left menu, Anti Detect
  among them (Tyler, 27 Nov 2026: "why doesnt the editor have the top nav",
  and 3 Dec 2026: "the editors is missing anti-detect left nav"), with any
  spacers between them. The same
  goes for the Thumbnail editor. No editor is a link of the left menu, so the
  shell drew nothing there; Content draws
  its own top left through `header.leftContent`
  (`src/components/content-app/content-header-left.tsx`), the shell's own
  everywhere else, and only while Settings → Top left shows is Left menu links.
  The left menu itself does not mark Projects on the editor: that is the
  shell's sidebar. The old Actors address under the editor's,
  `/admin/video-editor/actors`, only sends you on to Assets.

## Carousels

A project's carousels are its own (Tyler, 27 Nov 2026: "Merge Carousels into
projects, I can create a video, now I want to be able to create a
carousels"). There is no Carousels list or left menu link any more.

- **Making one:** Add → Create carousel on Content, a popover under Add:
  Blank (a name and a shape), A template (this project's first), or Write it
  with AI, whose topic starts as the project's description. It opens the
  carousel editor on the whole screen ([archive.md](archive.md)). The
  popover is 320px wide, near New project's (Tyler, 28 Nov 2026: "reduce
  popover width"), so Write it with AI's sources read Topic, Notes, Video and
  Web link there; the editor's own window keeps "A topic" and the rest. Its
  form keeps 4px of room inside its scrolling edge, so a focused field's
  ring is never cut ("fix the field cut off").
- **In Content:** carousels still in the editor are drafts, on All content,
  Carousels and Status Draft, beside the videos.
- **The carousel editor** goes back to the project as the video editor does
  (below), and its top left names Projects.
- **Made from each other:** a carousel made into a video is a draft of the
  same project, and a carousel made from a video's first frames or a
  template's script goes in the same project, with no question.
- **The look a new carousel starts with** and its caption footer are the
  project ⋮'s Carousels tab on Content.
- **A finished export** lands on its card on the project's Content by itself.
- **Old addresses:** `/admin/video-carousels` and
  `/admin/video-carousel-exports` land on the Projects dashboard;
  `/admin/video-carousels/<project>?carousel=<id>` still opens the carousel.

The carousels' own docs, `carousel-*.md`, say the rest.

## One left menu

Content's menu job (`src/server/content-app/navigation.ts`) puts one section,
Content, at the top of each left menu once, and makes the Projects dashboard
the home page once, while nobody has chosen another. An admin who removes a
link afterwards keeps it removed. The section's links
(`src/lib/content-app/menu.ts`):

- **Projects**, Promo's Projects dashboard.
- **Anti Detect**, Promo's: browser profiles, proxies, phones and bans.

The shell adds its own CRM link to the top of the first section and Admin to
its end, so the menu reads CRM, then Content's links, then Admin.

There is no entry for a network, a project's research or videos, which live
inside a project, or commenting, which is a block on the Projects
dashboard's left page, and none for a link between the three.
Research and Carousels had their own links until 27 Nov 2026, and Actors
until 28 Nov 2026, when it became Assets on the Projects dashboard and in
every project, and Flow the same day, when it became the Flow row and a tab
of every project; the menu job
takes them out of every menu once (`CONTENT_OLD_ITEM_IDS`, in the round
`CONTENT_OLD_ITEMS_ROUND`, which changes whenever a link joins the list).
Video's templates are a panel inside the editor, so they have no entry either.

## The sample project

A new account gets one sample project the first time its Projects list is
read, and never again once it has a project (`src/server/content-app/sample.ts`).
Its name starts "Sample:".

- **Research:** IG Research's sample research project, "Sample: Desk
  workouts", filed under it, with made-up reels, carousels, sounds and
  hashtags, one broken-down reel and its Vault idea. It refuses to read
  Instagram (`src/server/content-app/ig-research/sample.ts`;
  [ig-research.md](ig-research.md)). The sample project's own row holds the
  sample saved format.
- **Videos:** two videos with empty timelines, a draft and one ready.
- **Carousels:** one draft of three slides with words and no pictures.
- **Flow:** one run of Transcript to video, every step done and saved into
  the sample, with the ready video as the one it made, so its right panel names
  Transcript to video (Tyler, 28 Nov 2026: "Saved, all steps done").
  Its words are made up and nothing was paid for. Make it again on one of
  its steps asks the real AI, as on any run.
- **Promote:** YouTube, Reddit and X, and in Reddit's lists from the Commenting block three made-up
  posts under a keyword that is switched off.
- **Nothing in it can reach a network.** It has no account, no browser
  profile, no phone and no job, which are what Promo's workers pick up. A
  switched-off keyword is never searched, and a post is only commented on from
  an account. So the sample has no posts of its own either: a post needs an
  account to go from.

## Workers and the build

- **The website build** (`npm run build`) and **the worker build**
  (`npm run build:worker`) both pass. The worker's image needs FFmpeg and
  yt-dlp (`WORKER_PACKAGES`, the repo's `docs/deployment.md`), as Video's did.
  Promo's browser runs in its own `promo-browser` image, from `docker/browser/`
  (`npm run build:social-browser`).
- **The rack files** in `rack/` are written into
  `src/server/phones/rack-sources.gen.ts` by `npm run rack:sources`, which
  both builds read. Promo read them with Vite's `?raw`, which the worker's
  build can't read, so Promo's own worker build has failed since its phone
  work on 14 Oct 2026; Content's no longer does. After editing anything in
  `rack/`, run `npm run rack:sources`. `rack-sources.test.ts` fails until
  you do.
- **Nothing is deployed.** Content is not on any server yet.

## The links between Video, Promo and Viral

The three apps passed work to each other over the web, each with the other's
address and a key typed into Settings. In Content nothing is typed and nothing
leaves the app (`src/server/content-app/links.ts`, task Part 4):

- **Each part's address** is Content's own, under `/content-link/promo`,
  `/content-link/video` or `/content-link/viral`. The router serves nothing
  there; the path only says which part a call is for. Only an address at
  Content's own origin (`CUSTOM_SHELL_APP_URL`) counts: the same path on any
  other site is an ordinary outside address. So the worker, where Promo's
  copying runs, needs the website's `CUSTOM_SHELL_APP_URL`
  (`docs/deployment.md`).
- **A call is handed straight to the part's function** in the same process by
  `linkFetch`, never sent over the network. So is a file one part fetches from
  another at Content's own address: an export Promo copies into its Archive,
  or a find Video copies onto a project's Media shelf. Each still gets a copy
  of its own, so emptying one side's bin never takes the other's file.
- **The answers are the three apps' own route handlers**, unchanged, grouped by
  the part that answers (`link-routes.ts`). Two parts answered the same path
  before (Video and Promo both answered Viral's `/api/connect/viral/hello`),
  so each part has its own list.
- **The keys are made by Content** for the app's owner, the first admin, and
  saved where each side kept them (`ensureContentLinks`). Every key check the
  three apps made still runs. The setup happens when a person starts
  something across two parts: Send to Promo, Send to Video, Write a post for
  Promo, and Promo asking the
  editor for a video. If Content's own address changes, the next of those
  sets the links up again.
- **Gone:** the 18 routes under `/api/connect/` the three apps answered on the
  web (the Project app's record card stays), the six Settings tabs that set
  an address and key, and the server functions only they used.
- **What a person sees:** Send to Promo lists the projects and puts a copy of
  the export in the project's Archive, and Send to Video lists the editor's
  projects, with no link to set up first. The only message about
  setup left is for an app with no admin yet: "Content links its parts for its
  first admin. Sign in with an admin account and try again."

## Every dashboard shares the shell's pieces

Since 1 Jan 2027 a dashboard hands over its records, their words and what can be done to
them, and the shell draws the rest (`docs/shell/three-panel-pieces.md`). So a change to one
piece reaches every dashboard.

- **The list** is [list-header.md](list-header.md), **the open record**
  [record-menu.md](record-menu.md), and **one click or two**
  [one-click-two-clicks.md](one-click-two-clicks.md).
- **Forms and questions are dropdowns,** opened from what was clicked. What was typed
  stays after a click outside. Three large viewers stay windows: a flow's image or clip, a
  channel's video and a phone's bigger screen. The editors keep their own windows.
- **A column comes in where it fits** beside the record's name and its icons, so no list
  is wider than its panel. The widths are on each list's `columns`.
- **Image, never Picture,** on screen (Tyler, 31 Dec 2026: "It actually should be Image not
  picture for rest of the app"). "Picture in picture" and "photo" stay.
- **What keeps it so:** `src/components/content-app/dashboards-share-their-ui.test.ts`
  fails when a dashboard draws its own frame, table, footer or window.

## Words on screen name Content, never the old apps

Content is one app, so nothing on screen names Video, Promo or Viral as a
place (Polish task, part 4; Tyler, 27 Nov 2026):

- **Send to Promo was Add to project** ("Add to project"), until it went on
  16 Dec 2026 (Tyler: "Remove it"; [send-to-promo.md](send-to-promo.md)).
- **Send to Video is Make a draft, and Open in Video is Open draft** ("Make a
  draft / Open draft") ([send-to-video.md](send-to-video.md)).
- **Posts written for a video:** Write a post, "It's a draft in the project's
  Promote", and Save to a project.
- **A button is clicked.** A sentence that names a button says Click, and a key
  is pressed ("Press Enter"). On a phone's own screen it is tapped.
- **A failure names its thing:** "Something went wrong with the proxy. Check
  your connection and try again.", never "That did not work."
- **Delete says where it goes:** a finished video's or carousel's row reads Move
  to the Bin, and a draft's reads Delete, since a draft goes for good.
- **A finished card's panel** says "Caption from the editor", "from <video> in the editor"
  and Open in the editor.
- **Messages that named Promo as the app doing the work name Content**: "Content
  stopped the account", "Content keeps its record", "as Content read them". A
  message about the Promote side of the links, which is Promo's code, says
  Promote ("Promote has no Threads, so a Threads post is for Copy").
- **Left as they are:** a guest's "press Open in Promo", which is the Project
  app's own button (`apps/project/src/lib/project/linked-records.ts`); the
  phone rack's program, a generated file; code names, addresses and stored
  fields.

## Video, Promo and Viral retired

On 27 Nov 2026 the three came off the active list in the repo's `CLAUDE.md`
(Tyler, 26 Nov 2026: "Retire them", then "finish all parts"). Their folders
stay in the repo, read and never changed, and no shell merge goes into them.
Their live sites keep running until Tyler switches them off once Content is
live.

