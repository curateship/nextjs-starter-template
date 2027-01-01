# Coming back where you were

Content opens every page, list, window and box where you left it: Projects
goes back to the exact page last open, each left panel row and project tab
reopens on its own place, and half-typed words wait until they are sent.

Tyler asked for it on 7 Dec 2026: "Make project remember the last project page
I was in instead of the projects listing. ANd do the same for every pages in
projects dashboard like video editors, thumbnail editors etc..", then "Some
pages are a couple of levels deep like the video editor so make sure it
repopen the exact page it was closed at". He then ticked all 60 polish picks
in `workspace/tasks/Polish/09-reopen-where-you-were-and-60-picks.md`.

## Projects goes back to the last page

- **Which pages count:** the Projects dashboard, a project's page, and the
  video, carousel and Thumbnail editors (`last-projects-page.ts`).
- **The whole address is kept:** a video editor several steps deep comes back
  on the same project and video. The editor's own memory then puts the
  timeline back (`remembered-view.md`).
- **Keys that act once are dropped:** `frame` and `shape` (a new thumbnail
  from a frame), `panel` (a window the editor opens on arrival), `newPost`
  and `account`. Coming back never makes a second thumbnail or opens a window
  nobody asked for.
- **Only from outside:** pressing Projects in the left menu, or opening the
  app, goes back to the kept page. Pressing Projects while a page of Projects
  shows still goes to the dashboard (Tyler, 28 Nov 2026: "clicking on project
  should link back to projects page").
- **The left panel's order** is kept in this browser too, so its rows don't swap places while
  the saved order is read.
- **The Dashboards block's Projects row** reopens the project page that
  showed last, on the tab it was on, once you have gone to another row
  (Tyler, 7 Dec 2026: "project doesnt get rememeered. a level in (where
  content tab is)"). A project since deleted gives the list instead. Pressing
  the Projects row inside a project goes to the list with that project picked,
  and the row then opens the list until another project page shows
  (`row-places.ts`, `useKeepProjectPage`).
- **A link with its own search wins:** an address that already says where to
  go, such as `?pane=flow`, is never redirected.
- **Kept twice:** each window keeps its own page, so two windows each come
  back to their own. The server keeps the newest one too
  (`promo_projects_pages.sections.lastPage`), for a new window on this
  computer or another. Inside a window, the window's own page wins.
- **A page that is gone:** a deleted project, video, carousel or thumbnail
  forgets both records and opens the dashboard, never an error page
  (`coming-back.ts`, `leaveIfReturnFailed`).
- **The editor's back arrow:** an editor reopened this way goes back to its
  own project, never to the page the left menu was pressed on
  (`editor-came-from.ts`, `restoreCameFrom`).
- **Rules that still hold:** a project opened from its row opens on Content
  (Tyler, 27 Nov 2026), and the editor's left rail panel is not remembered
  (Tyler, 5 Dec 2026).

## Rows, tabs, lists

- **Left panel rows:** a Dashboards row reopens with its tab, search, filters
  and open row. An Editors row reopens inside the project it showed, a
  Research row on its tally, a Commenting row on its list
  (`row-places.ts`). Pressing a row that already shows still goes to its
  first page.
- **A project's tabs:** each tab keeps its own place while you move between
  them. Promote keeps its network, list and post, and each network its own.
  Accounts, Assets and Flow keep their search and open row
  (`project-tab-places.ts`).
- **Scroll:** the middle lists come back scrolled where they were, per
  address, in this window (`kept-scroll.tsx`). Opening a record on the right
  keeps the list's place. A scroll or key from you first wins.
- **The narrow screen's panel:** under 1280px the panel last shown (left,
  middle or right) comes back, per page, in this window
  (`project-columns.tsx`).

## The editors

- **Video editor:** the zoom, the scroll, every clip picked and the playhead
  come back. The server keeps a copy, so another computer opens the video the
  same way (`remembered-view.md`). The right panel's tab, Media or Summary,
  comes back too, the same one in every video.
- **Carousel editor:** the slide and the layer picked come back, and the zoom,
  per carousel (`carousel-studio.tsx`).
- **Thumbnail editor:** the layers picked come back, per thumbnail
  (`thumbnail-provider.tsx`).

## Picks and half-typed words

- **A table's sort** stays as you left it, by heading and direction, on every
  table with sortable headings (`useRememberedTableSort`). Where one table
  serves several networks or tabs, each keeps its own.

Everything below is kept in this browser, per person, through
`src/lib/content-app/kept-in-browser.ts` (`useKept`). A value that no longer
reads, such as a voice deleted since, falls back to the usual start.

- **Typed words wait until they go:** a half-typed thing is forgotten once it
  is sent, made or saved. Closing a window past its "throw away your
  changes?" question forgets it too, so the kept words never fight that
  question.
- **Messages:** your edits to a reply, per message, until sent or skipped.
- **Replies to other people's posts:** a half-typed Reddit comment, X reply or
  quote, LinkedIn comment or Medium response, per post, until it is sent or
  the post is skipped. The reply it answers (X and LinkedIn) and the line it
  answers (Medium) are kept with it. The words a failed Reddit comment hands
  back with Try again win over kept ones.
- **New post and New YouTube video:** the half-written post, per project and
  network, with what kind of post it is and every box of a Threads thread; on
  Reddit every box of the form. The YouTube title, description, tags and what
  it is about are kept per project and video, so a different video starts with
  empty boxes. Words kept before 24 Dec 2026 name no video and are not brought
  back. An empty title starts as the video's name, cut at 100 characters.
- **Carousel export:** the tab, and the video's seconds, change between slides
  and music, per carousel. A track deleted since falls back to No music.
- **Search boxes:** Reddit finds, Reddit posts, Comments, Commenting keywords
  and IG Research keywords, per page; the editor's Media and saved voiceovers,
  per project; the Transcript, per video; Stock photos and Replace media.
- **Video editor windows:** Export's quality, even sound and intro and outro,
  per video (a new video starts on 4K when a clip was filmed in 4K, else Best); Tighten's mode, strength, words and
  "Just do it"; the voice, its settings and the half-written script; the
  Captions writer; Make a sound's words; the ad read's words, length and
  voice; Picture clean-up's words; Languages'
  languages; Music's Blend the repeats; the ads panel's look and where ads
  go; the AI clip's actor, scene and directions; the extras kind; Import from
  a link's pasted links; a colour look's and a cloned voice's half-typed name.
- **Description:** the template picked, per video, after a reload too
  (`tools-panel.md`).
- **Elsewhere:** New carousel's way of starting, its source and a half-typed
  topic; New project's networks and commenting, as ticked for the last new
  project; Add layers' actor and the picture edit picked in the Thumbnail
  editor; Flow's "Change the image" words, per step, and the project its
  Save step saved to last; New IG research's name and keywords; a pasted
  tracker link; the Results widget's period.
- **The right panel's player:** the newest export carries on from where it was
  stopped, per export (`draft-panel.md`).

## Not here

- **The left menu marking Projects inside an editor** is a shell change, so it
  is a task in the shell's worktree, not built in Content.
