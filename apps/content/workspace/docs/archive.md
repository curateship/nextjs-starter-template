# A project's Content, and the posting copies behind it

A project's Content is one list: its videos, carousels and thumbnails, and the
files uploaded to it. A finished video or carousel keeps a posting copy behind
its card, which is what the post writers post and what the Status card counts.
Until 16 Dec 2026 those copies showed as a second section, the Archive, under
the editors' cards; the word Archive is gone from every screen since then
(`workspace/tasks/Content/09-one-list-no-archive.md`). The code still says
archive, and so does this file's name, so old links keep working.

The task it came from is Video's
`workspace/tasks/promo/01-send-to-promo-and-archive.md`.

## One list

- **One card per video or carousel.** A finished one's posting copies fold
  into its card: one per shape, a wide and a tall export make one card with
  two shapes inside (`ownersOf` in `src/server/archive/owners.ts`). A copy
  belongs to a video or carousel when its export came from it and both are in
  the same project.
- **Its own card** stays for a copy with no editor video behind it: an upload,
  a picture, a copy whose video is gone or lives in another project.
- **One click** shows the card on the right, two open the editor, as before.
  A finished card's right panel is the posting copy's panel (next sections).
  An Exported video with no copy yet gets one when its panel opens: the panel
  says it is getting it ready and asks every 3 seconds, and after 90 seconds
  says "It did not get ready to post. Try again." (`posting-copy-panel.tsx`).
- **An Archived video's card** shows its own panel, with no posting copy to post
  from, as its files are deleted ([archived-videos.md](archived-videos.md)).
- **An old link** to a copy, `?archive=1&open=<copy id>`, opens its video's
  card.
- **A guest** sees finished ones only, one card per video or carousel.

## Tyler's rules

These came from Tyler on 4 Nov 2026, in his words. They outrank the code.

- **Own copy, for a carousel, a picture and a slideshow only.** On 16 Dec 2026
  Tyler asked "What purpose does this archive status serve?" when every video
  export was stored twice, then said "fix it". Since then a video export's item
  points at the export's own file ([Files the Archive shares](#files-the-archive-shares)).
  Everything else is still copied, and deleting an export still never breaks
  the archive, because its file stays while an item points at it.
- **"Set in the connection card."** Video's Settings → Promo holds Promo's address
  and the key. The key is made here and belongs to one Promo admin, and things sent
  with it land in that admin's projects.
- **"On a Write captions button."** Captions are written only when the button is
  pressed, never when something arrives.
- **"One press, all go now."** Posting from several accounts sends them all at once,
  and nothing is booked for later.
- **"Watch and post only."** A guest from Project can play and post archive items,
  and has no Download.
- **One cohesive 3 panel design.** Since 12 Nov 2026 the Archive is a section of
  the [Projects dashboard](projects-dashboard.md), not a screen under Projects in
  the left menu (Tyler: "We need to consolidate projects, voices, accounts,
  archive and messages into one cohesive 3 panel design"). The Projects block on
  that dashboard's left page picks the project, in place of the Archive's own
  list of projects of 4 Nov 2026.
- **"Size and dollars a month".** Each project shows its storage that way, for
  example "12.4 GB, about $0.19 a month".

Tyler's answers of 16 Dec 2026, after "What purpose does this archive status
serve?", also outrank the code:

- **"Fold it into the list".** No Archive section and no In the editors
  heading; one list.
- **"Right panel, like an Archive item".** A finished card opens the posting
  copy's panel. Under Posted come the video's or carousel's own cards, the
  same ones its draft panel and editor show: This video, Description,
  Thumbnail, Subtitles, Exports and the rest (Tyler, 16 Dec 2026:
  "why does exported videos right panel missing 90% of the cards? like
  subtiles, thumbnails etc.."). A video's ⋮ has Make a thumbnail and Another
  language after Open in the editor. A guest sees the posting part only.
- **"One card, shapes inside".** Wide, Tall and Square are tabs in the panel.
- **"Own cards in the list".** Uploads and copies with no editor video keep
  their own cards.
- **"Remove it"** (Add to project). An export lands on its card by itself; the
  networks a draft waits in are ticked in the Status card.
- **"Bin for 30 days".** Delete on a finished card bins the video or carousel
  with its exports and posts.
- **"Same as videos".** Carousels work the same way, except they have no Move to
  (Tyler, 27 Nov 2026: "Remove it").
- **"Finished ones only".** That is what a guest sees.
- **"Project storage".** The Overview widget once called Archive room.
- **"Keep Move to, drop Copy to".**

## Where it is

- **Each project's Content**, All content, on its page (`/admin/projects/<id>`,
  the plain address, or `?archive=1` with filters), since 27 Nov 2026 (Tyler:
  "Archive should also not have its own link either", then "middle panel first
  load will be it's content archive"). Links to an item, as Video's Open in Promo, open it there
  (`?archive=1&open=<item id>`). Until then it was the Archive section of the
  Projects dashboard, `/admin/projects?section=archive`, as described next;
  that address now lands on Projects.
  - **Left:** the dashboard's own page; its Projects block picks the project,
    each row with its item count. With no project picked, every project's items
    show, each row naming its project.
  - **Middle:** the items as a table.
  - **Right:** the open item.
  - **The address** holds the project, the open item, the tab and the filters
    (`?section=archive&project=<id>&open=<id>&kind=video&posted=no&sort=views&group=source`).
    The old `/admin/archive` address is gone since 13 Nov 2026, so Video's
    Open in Promo on items sent before 12 Nov 2026 shows "not found"
    ([Old addresses](old-addresses.md)).
  - **Storage:** Overview's Project storage widget ("Archive room" until 16 Dec
    2026) shows each project's whole size, footage, exports and uploads
    together, with what that costs, "12.4 GB, about $0.19 a month", as
    Tyler's rule says. Until 16 Dec it counted the Archive's copies alone, so
    a project of 4K walks read a few megabytes (`listArchiveProjects` in
    `src/server/archive/items.ts`).
- **Inside a project.** Content is the first of a project's three tabs, and
  shows All content first: the project's videos and carousels, newest edit
  first, then the uploads, in the middle, and the one picked on the right
  ([One list](#one-list); until 16 Dec 2026 the editors' cards sat under In
  the editors and the copies under Archive). The search box narrows them
  by name; Videos shows the video drafts alone and Carousels the carousel
  drafts alone; Pictures leaves them out, Status shows only those with the
  status picked ([content-status.md](content-status.md)), and a guest has
  finished ones only. A guest from Project reaches it from Content too
  (`?archive=1`).
- **A picture that will not load** shows the kind's icon in its place, on a
  card, in the List look, in the Bin and in the right panel, light and dark
  (`CoverImage`, as Assets' cards have). The sample's "sample-asset-4"
  showed the browser's broken-picture mark, and its panel the file's name on
  a blank box (polish batch 7, 30 Nov 2026). The right panel's picture
  tells a screen reader the item's title, or "Slide 2" on a carousel; the
  small pictures beside a title say nothing, since the title is next to
  them.
- **A draft's card** shows the video's picture, its main thumbnail or else
  its first clip's frame ([project-thumbnails.md](project-thumbnails.md)),
  "No footage yet" for a video with no clip yet, and the
  clapperboard for one whose clip has no picture. A carousel's card
  shows its first slide's first picture, and the slides icon while it has
  none. The card says how long a video is, "0:42", or how many slides a
  carousel has, "7 slides", and the List look's Length says the same. Its
  status, Draft, Exported or Posted, is the same one the editor's Videos
  list says ([content-status.md](content-status.md); it always said Draft
  until 9 Dec 2026). The card said when it was last edited, "Edited 9 hours
  ago", until 16 Dec 2026. The right panel and Overview's Drafts in progress
  still say it, in the same words (`editedWhen` in `src/lib/content-app/edited-when.ts`); until
  28 Nov 2026 the month came out lowercase ("nov 27") and Overview said
  "Yesterday". The List look shows the same picture, small, beside each
  draft's and each item's name. A picture, a carousel's drawn first slide
  and a bare icon all sit in one box, 24px wide and as tall as an upload's
  pin button, so every name starts at one place and every one-line row is
  one height. Until 22 Dec 2026 a row was 29, 32 or 36px tall and its name
  started in one of three places (Polish/18 Part 3).
- **An empty project's Content** says "Nothing in Six City yet. Press Add to
  create a video or a carousel, or to upload a file.", with an Add button
  under it that opens the header's Add menu, as an empty Status Draft's line
  does. A phone's header shows Add as "+" alone, so the line carries the
  button it names. It said "Six City's archive is empty" and pointed at the
  editor's Add to project until 28 Nov 2026.
- **Every card right-clicks with the same core** (Tyler, 16 Dec 2026: "It
  should all have the same functions", then "Same core + extras"), on a card
  and on a list's row alike: Mass select, Open in the editor, Rename,
  Duplicate, then what only that kind does, then Delete under a line
  (`src/components/content-app/draft-actions.tsx`). Before then each kind
  had its own list and an upload had none ("Image doesnt have any right
  click at all").
  - **A video** adds Make a thumbnail, Another language, Trim to what's used
    and, once it is Exported or Posted, Archived.
  - **A carousel** adds Make a video, which makes it a video draft of the
    same project at the Export window's starting choices (3 seconds a slide,
    cut, no music), and Offer as template (or Stop offering as template). It
    still has no Move to (Tyler, 27 Nov 2026: "Remove it").
  - **A thumbnail** adds nothing. Its Rename gives it a name of its own,
    kept apart from the title YouTube gets (drizzle/0313,
    [thumbnails.md](thumbnails.md), "Names"). Duplicate makes a copy for the
    same video with the same design and name, never starred.
  - **An upload** has Open in place of Open in the editor, since it has no
    editor: Open shows it on the right. It adds Pin to the top (or Unpin),
    which in List is also the pin in the row's last column, orange once
    pinned, with an orange pin after the name ([Pins](tools.md#pins)). Drafts cannot be pinned.
    Duplicate makes a second card on the same media library file
    (`duplicateArchiveItem`); a posting copy whose video is gone has no
    Duplicate, since its own file would go with the first of the two
    deleted. Delete sends it to the Bin (`useUploadActions` in
    `archive-items-panel.tsx`).
  - **Mass select** ticks every kind alike, and one Delete handles them all.
- **On arrival the right panel shows the first card on screen.** With
  nothing in the address that is the first video or carousel, else the first
  upload. Drafts lead the list, so a project with drafts opens on its newest
  one, with the same cards its editor shows with nothing picked
  ([draft-panel.md](draft-panel.md)). An address with `open=` or `draft=`
  still opens that item. Until 5 Dec 2026 the first Archive item opened over
  the first draft, though it sat further down the list
  (`src/components/archive/archive-items-panel.tsx`, `onShown`).
- **A card is its picture, its length in the corner, and its name
  underneath** ([content-app.md](content-app.md), "The grid"). Its status is
  the heading it sits under. An upload's language and views are a grey line
  under its name, and a pinned one has the orange pin after its name. Grouped
  by Video project, an upload's heading is its project, so that grey line
  says its status too. While Select is on, its tick is on the picture's top
  left. A card does not say when it was edited (Tyler, 16 Dec 2026: "remove
  this edited time") or which flow made it (Tyler: "remove this"); the right
  panel says both. From 16 to 20 Dec 2026 the name sat on the picture over a
  black gradient, with the status in its corner. The List look shows every
  row's status as the same grey badge, uploads' too (Tyler: "why is the ui
  different").
- **A card's name** takes up to two lines before "…", on drafts and items
  alike. A one-line name takes one line, with the card's line under it
  right below (Tyler, 5 Dec 2026: "remove this gap here"); before that every
  card kept two lines of room.
- **The keyboard:** Tab stops on each card with the app's one focus ring
  (`focusRing` in `src/lib/layout/focus-ring.ts`).

## The middle panel

- **The one header, left to right** ([list-header.md](list-header.md)): the
  arrow back, Content, Research and Promote; then on the right the search
  icon, the kind dropdown (All content, Videos, Shorts, Carousels, Pictures), Status
  (All statuses, Draft, Exported, Uploaded, Posted, Archived; `content-kind-menu.tsx`,
  [content-status.md](content-status.md)), Filter, Grid and
  List, Add, and the project's ⋮ (`content-app.md`, "A project's own page").
  Select is the first action on the ⋮'s General tab, and ticks the drafts,
  thumbnails included, and the uploads in either look. Ticked uploads and
  finished videos and carousels go to the Bin at once; ticked drafts are
  deleted after one window that says how
  many videos, carousels and thumbnails go: a video's exports go with it, a
  carousel's kept exports stay, and a starred thumbnail takes its picture out
  of the media library, as the Thumbnail editor's own Delete says.
  Thumbnails go in one request (`removeThumbnails`).
- **The ⋮'s Carousels tab** holds the look a new carousel in the project
  starts with, its font, text colour, largest text, line height, letter
  spacing, box, outline colour and width, and slide background, and the
  caption footer. Each is a row that opens its field; the look saves itself
  700ms after typing stops, with Saving… and Saved in the page header. A
  change shapes the next new carousel, never one already made
  (`carousel-look-tab.tsx`). A row left unset reads "Template's own": the
  new carousel keeps what its template or the AI's draft has, which differs
  from one to the next, so there is no one value to show. It read "Usual"
  until 28 Nov 2026.
- **The Bin is a tab of the project's ⋮** (Tyler, 27 Nov 2026: "The bin
  should open up a modal instead", then "move bin into the tab here
  instead"), named "Bin · 2" while it holds two. It lists the project's
  binned videos and carousels ("Video, with its exports and posts") and
  uploads, newest first, each with Put back and Delete for good (which asks
  first: its files leave storage and it can't be put back), and says they go
  for good 30 days after deleting anyway. Each row ends with how long it has
  left: "Gone in 12 days", "Gone tomorrow", then "Gone today" on its last
  day and until the upkeep pass reaches it (`binGoneWords` in
  `src/lib/archive/items.ts`). The days are counted on this computer's
  calendar and are never cut: in a narrow menu the words before them give
  way first. It is read each time the tab opens.
  Old addresses with `?bin=1` open Content. See [The Bin for videos and
  carousels](#the-bin-for-videos-and-carousels).
- **No zip.** "Download everything as a zip" went on 27 Nov 2026 (Tyler:
  "Remove the download zip feature"), with its address
  (`/api/archive/zip/<project id>`) and `src/server/archive/zip.ts`.
  - **Search** looks in titles, captions and descriptions, and in the drafts'
    names too, so it is called "Search content" ("Search the archive" until
    polish batch 16).
  - **Filter** has two choices: Sort (Most viewed, or Biggest first on a
    project's Content) and Group (By Video project). Posted or not is the
    Status dropdown's job ([content-status.md](content-status.md)), so the
    Filter's old Posted row is gone, and a link or saved view that still says
    `posted=no` opens on Status Exported.
  - **Biggest first** shows "Measuring the videos" while it reads their
    sizes, and a reason with Try again if it can't, rather than leaving the
    order as it was with no word.
  - **Views** are saved per project, so they show while a project is picked. A
    project's own page leaves them out.
  - **Add** is a menu. Upload or pick files opens the media library. **Create
    video** opens New video's popover under Add: a name, a template or from scratch, and a shape. Its Create video
    makes the video in this project and opens it in the editor (Tyler, 27 Nov 2026: "Pressing the create video button should open a popover and also after I click create video, it doesnt direct me to the video editor"). It replaced Ask
    Video for a video, which sent a brief across to Video when the two were
    separate apps, and is gone with its server routes. **Create carousel**
    opens New carousel's popover under Add: Blank (a name and a shape), A
    template (this project's first), or Write it with AI, whose topic starts
    as the project's description and whose "A video" lists this project's
    videos. The carousel it makes opens in the carousel editor.
- **The rows** show each item's cover, name, kind, project (with none picked),
  how many times it was posted and its length or size. A size reads "1 KB",
  "38 MB" or "1.2 GB", as the Overview's Project storage says it (`fileSizeText`
  in `src/lib/archive/items.ts`); a card said "1000 Bytes" (polish batch 13). They are newest first,
  with pinned items on top whatever the sort, a sorted column in List included
  (until 19 Dec 2026 sorting a column put them back among the rest). In Grid
  a pinned item leads the uploads of its own status, not the whole page.
  - **Most viewed** adds up the views Promo reads once a day for each post made from
    an item. Items never posted go last.
  - **Grouping** by Video project puts an upload with none under "No Video
    project" ("Uploaded" until 20 Dec 2026, which is now a status's heading).
    Each project's heading has a folder before it; a status's has a dot.
  - **An item still copying from Video** shows "Arriving" and the list asks again
    every 4 seconds.
  - **A newer version on its way** is not shown as a second row. It lands on the
    item it replaces.
- **Select** ticks rows for Delete, which bins them. A row's right-click menu
  has the same.
- **Every read names its project.** The Archive section's every-project
  list went with the section, and its read, `loadEveryArchiveItem`, was
  removed on 29 Nov 2026 because nothing called it.

## A finished carousel lands here by itself

A carousel's export, from the Export window's Slides or PDF for LinkedIn, is
added to its project's Archive as soon as it is made, with no window (Tyler,
27 Nov 2026: "Carousel lands in Archive"; `src/server/content-app/export-archive.ts`).

- **One item per carousel.** A later export replaces the carousel's earlier
  item while that is still out of the Bin: its drafts and posted marks stay.
- **Its own copy** (Tyler, 4 Nov 2026: "Own copy").
- **The PDF** goes with it when the export was the PDF for LinkedIn.
- **It never stops the download.** A send that does not arrive rings the bell:
  "<name> isn't ready to post", "Click its card on the project's Content to
  try again."

## A finished video export lands here by itself

A video's export goes into its project's Archive as soon as the render
worker marks it ready, with no window, as a carousel's does (Tyler, 9 Dec
2026, Features/08 Part 2; `addVideoExportToArchive` in
`src/server/content-app/export-archive.ts`, called from
`src/server/video/render-queue.ts`).

- **One item per video and shape.** A later export of the same video in the
  same shape replaces the earlier item while that is still out of the Bin.
  Ten exports of one walk leave one item; a wide and a tall export of it
  leave two. Drafts and posted marks stay on the item.
- **The export's own file.** Nothing is copied, so a 4K walk takes its room
  once, as the export. No bell rings when it lands; one rings only when it
  fails, as a carousel's does.
- **No Add to project.** Its window, and the editor's buttons that opened it,
  went on 16 Dec 2026 (Tyler: "Remove it"). The networks a draft waits in are
  ticked in the copy's Status card instead ([send-to-promo.md](send-to-promo.md)).
- **No project, no Archive.** A video in the person's No project
  ([editors-block.md](editors-block.md)) has no Archive, so its exports stay in
  the editor only.
- **A part stays out.** An export of a part of a video, made before parts
  were removed on 3 Dec 2026 ([big-files.md](big-files.md)) and tried again
  since, is not sent, because it would replace the whole video's item.
- **Never stops the export.** A send that fails is written to the server's
  log and the export stays ready.

## The right panel

- **With no item open** (an empty Archive, or Status Draft) it shows the first
  draft listed: its picture in the video's own shape at the panel's full
  width, an upright one too (it was 256px tall until Tyler, 2 Dec 2026: "this
  shoould be the width of the panel"), "Draft · 0:42 · Edited
  2 hours ago" and Open in the editor
  (`src/components/content-app/draft-panel.tsx`). The right panel
  is never empty (Tyler's rule). Pressing a draft's card still opens the
  editor on the whole screen. Only a project with no drafts and no items
  shows the line "Click a video, carousel or picture…".
- **Header:** the item's kind icon, its name and its ⋮, over the left page's
  cover as every right panel on a project's page is (`CoveredPanel` in
  `src/components/content-app/covered-panel.tsx`; the draft panel, this
  panel, YouTube's two and X's frame drew a plain header until 28 Nov 2026).
- **Body:**
  - the carousel swiped a slide at a time, or the picture shown. A video plays
    once, at the top of its Video card, and not up here too (Tyler, 19 Dec
    2026: "we already have the video in the video card");
  - **Video**, for every video. One made in the editor has the card its draft
    has ([draft-panel.md](draft-panel.md)). An upload, a copy whose editor
    video is gone, and any video a guest sees have the same card with what the
    file says (`FileVideoCard`; Tyler, 20 Dec 2026): the file playing, where
    it stands with Added at the right, and Download for whoever may have it;
    then its posts and drafts when it has any; then Size, Shape, Length, File
    size, Language, Subtitles and Came from, each only where it is known;
  - Caption from the editor, the caption sent with it;
  - **Status** ("Posted" until 19 Dec 2026), which lists every post made from
    the item and the drafts waiting for it, then its views day by day, a line
    for each post whose views are read on two days or more ([post-views-over-time.md](post-views-over-time.md)).
  - **The cards reach the panel's edges** when Settings → Styling → Panel cards
    is set to edge to edge, and sit one under the next with no space between,
    as on every other right panel. The body uses the shared 15px side space
    (`PANEL_GUTTER`), which tells the cards how far to reach; until 1 Dec 2026 it
    had a plain 12px, so the cards stopped short of the edges (Tyler: "not edge
    to edge").
- **Shapes.** A video with a wide and a tall copy shows Wide and Tall tabs at
  the top; each shows that copy, and the Video card plays it. Status lists the posts of every copy of
  the video, newest first, so a post from the tall one shows on the wide one's
  tab too.
- **Status is in the Video card** for a video, its words under the player and
  its posts, drafts and views under the buttons, and a card of its own for a carousel and a picture. "Status card" in this file means
  either.
- **Draft waiting in** sits in the Status card: a tick box for each network the
  project uses that keeps drafts (Instagram, TikTok, LinkedIn, and X for a
  picture). Ticking one leaves a draft there, unticking takes it away unless
  it was used (`setItemDrafts`). A guest reads them as a line.
- **The ⋮** is the record ⋮ a draft's is (`draft-panel.md`, "The ⋮"). What it is,
  Open in the editor, Download and the captions moved into it from the body
  (Tyler, 3 Dec 2026, of a picture's panel: "all these move to the 3 dot
  dropdown"); videos and carousels have the same panel, so the same ⋮.
  - **General:** the kind's grey group (Picture, Video or Carousel): Name and
    Description, which open a small box and save when the field is left; what
    it is as plain rows (Shape, Length, Size, Language, Subtitles, Came from);
    and Move to, a list of the other projects that moves it at one press. On a
    video's card Move to moves the video, with its language copies,
    thumbnails and posting copies; a carousel's card has none. Copy to went on
    16 Dec 2026 (Tyler: "Keep Move to, drop Copy to"). Then Open in the
    editor, Archived on a video's card
    ([archived-videos.md](archived-videos.md)), Download, Download as PDF, Pin to the top and Delete in red, with
    no lines between. In the Bin, Put back and Delete for good take the place
    of Pin and Delete.
  - **Captions**, once the item is ready and not in the Bin: one box per
    network with Write captions. Each box saves as it is typed; shutting the
    ⋮ sends a save still waiting at once.
  - **A guest** gets Download, where allowed, and Captions only, and no ⋮
    when there is neither.
  - **Delete** goes to the Bin, where Put back returns it, so it doesn't ask
    first. On a video's or carousel's card it bins the whole thing.
  - **Delete for good** asks first, because it can't be undone. A carousel's
    item takes the carousel's kept exports with it, ZIP, PDF and cover
    ([carousel-exports.md](carousel-exports.md)).

## Files the Archive shares

Since 16 Dec 2026 a video export's item points at the export's own file,
`video/exports/…`, instead of keeping a copy (Tyler: "fix it"). Before, every
export was stored twice, once as the export and once in the Archive. The rules
are in `src/server/archive/shared-files.ts`.

- **Which arrivals share.** The main file of a video item whose export is the
  person's own, ready, and the size the note said. The path is read from the
  export, never from the note. Covers, carousels' slides and PDFs, slideshows
  and thumbnails are still copied.
- **A file goes with the last thing that uses it.** Deleting an export, or the
  video it came from, keeps its file while an Archive item, in the Bin or not,
  points at it. Deleting an item for good deletes the export's file only once
  no export and no other item uses it. A media library file is never deleted
  by the Archive.
- **Archiving the video** deletes the export's file and any copy an item kept
  from before 16 Dec ([archived-videos.md](archived-videos.md)).
- **Size and dollars a month** leaves shared files out: that room is the
  export's.
- **Items made before 16 Dec** keep their own copies until a newer export
  replaces them.

## How a send from Video arrives

The code is `src/server/archive/arrivals.ts`. The addresses Video calls are under
`src/routes/api/connect/video/`.

1. **The note.** Video posts a note naming the files by address, the project, the
   words and the drafts to leave. Promo makes the item at once as "copying", answers,
   and starts the copy.
2. **The copy.** Promo fetches each file from Video and keeps its own copy under
   `promo/archive/<person>/<item>/`, except a video export's main file: the item
   points at the export's file and nothing is fetched (next section).
   - There is no size limit of its own: a file can be as big as the bucket keeps,
     about 5TB, the same as Content's video uploads (Tyler, 16 Dec 2026: "remove
     the 5gb limit"). Until then it stopped at 5GB, and a 6.16 GB walk was refused
     with "This message is not in a shape Content knows."
   - It goes up in 16MB pieces, bigger past 160GB so the bucket's 10,000 pieces
     still hold it, and only two pieces are ever in memory.
   - A file that arrives a different size than Video said fails the copy.
3. **When every file is in**, the item is ready and the send is marked sent. No
   bell rings since 16 Dec 2026: an export landing on its own card is no news.
   Bells rung before then read "Ready to post: …".
4. **When any file fails**, everything copied so far is deleted along with the item,
   and Video is told why. Video's Try again then starts clean.
5. **A newer version** (Replace in Video's window) arrives as a hidden stand-in. When
   it lands, its files, words and subtitles move onto the old item and the old files
   are deleted. The drafts and posted marks stay.
6. **The upkeep pass** (`promo-archive` in `src/app/server-options.ts`) starts a copy
   whose start was lost and fails one past three hours. It also deletes items 30
   days in a Bin.

On the live server the Video address must be https. Plain http is only for
the two apps on one computer.

Promo fetches files only from the Video address that pressed Test with the key. A
key holder can't point Promo at any other server.

On the live server that address must also be on the public internet. Test
refuses one that points inside the server's own network ("Video's address
points inside the server's own network, so Promo will not call it."), and the
same check runs again before every call to Video and every file Promo copies.
Without it, whoever held the key could make Promo fetch from a server inside
its own network, and send its key along. Away from the live server the check
is off, because Video and Promo on one computer talk over localhost. The check
is `isPublicCallbackUrl` in `src/server/browser/proxy-probe.ts`. The call
itself looks the name up again, so a name that changes its answer in that
moment is not caught.

## The key

- **Settings → Video** (`src/components/archive/video-link-settings.tsx`) makes the
  key and shows it with Copy.
- **Make a new key** asks first. The old key stops working at once.
- **What Promo keeps:** the key's hash, to find who is calling, and the key
  scrambled, so Copy can show it again and so Promo can call Video back.
- **How calls are checked:** every call either way carries the key as
  `Authorization: Bearer <key>`.
- **Limits:** a key may send or Test 600 times an hour. Asking how a send is doing
  has its own limit of 6,000 an hour, so watching a long copy never blocks a send.
- **The messages between the apps** are listed in the task file, under "The
  messages between the two apps".

## Posting from the Archive

- **From the project.** The Instagram, TikTok, Threads, LinkedIn, X and YouTube
  post writers have a From the project button ("From archive" until 16 Dec
  2026; `src/components/archive/archive-picker.tsx`). It lists each video or
  carousel once per shape, the copy with a draft waiting first, so two copies
  of one walk show once (`listArchivePicks`).
  - X lists pictures only.
  - YouTube lists videos only, and its From the project under the Thumbnail box lists pictures only
    ([YouTube](youtube/youtube-module.md)). A YouTube upload shows on the item's
    Status card with its link and views, and its views count in Most viewed.
  - Write captions writes a YouTube description too, on a video only, in the
    project's first YouTube channel's voice, from the item's words and subtitles.
  - A pick fills the file, its caption for that network (or the caption from Video)
    and any warnings.
- **Archive files count as the person's own.** Every network checks that a file is
  this person's own, and an archive file passes that check
  (`src/server/archive/files.ts`).
- **Drafts.** Networks ticked in a copy's Status card leave a draft. The post
  writer shows "A draft is waiting" with Use it. The draft is used once a
  post from that item goes out on that network.
- **Warnings** (`src/lib/archive/fit.ts`) say when a wide video goes to TikTok or
  Instagram, or a video is longer or bigger than the network takes. They never block
  a post. The sources found on 4 Nov 2026 disagreed, so the limits are cautious and
  need checking against the networks' own help pages:
  - Instagram: 15 minutes, 4 GB;
  - TikTok: 10 minutes, 4 GB;
  - LinkedIn: 15 minutes, 5 GB.
- **Also post from.** The Instagram and TikTok post writer lists the project's other
  accounts on that network. One press posts from each ticked account at once, each
  on its own phone. Each one is checked on its own, so one refusal never stops the
  rest.
- **Posted marks.** A post made from an archive file remembers its item. When it goes
  out, the item's Status card shows it, and the item and the video or carousel it was
  exported from both read Posted ([content-status.md](content-status.md)).
- **Write captions** writes one caption per network. It uses the voice of the
  project's first account on that network, within that network's limits. A network
  with no account in the project is skipped.

## Posting from the Archive on LinkedIn and as carousels

- **LinkedIn's post writer** has From archive beside its With it menu. A video
  fills the video, a picture fills the picture, and the item's caption fills the
  words when the box is empty. The pick's warnings show under the menu.
- **A carousel goes to LinkedIn as a document post.** Its PDF, the one Video sends
  when "Also as a PDF for LinkedIn" is ticked, goes up with a title, which starts as
  the item's title. LinkedIn shows the pages one at a time in the feed.
  - A carousel sent without its PDF says "This carousel came without its PDF.
    Export it again from the carousel editor with Also as a PDF for LinkedIn
    ticked." and changes nothing.
  - A document must be an archive carousel's PDF. Any other file is refused when the
    draft is saved.
- **A LinkedIn post carries one thing:** a picture, a video, a poll or a document.
- **A video's subtitles go with it.** A video sent from Video with a transcript has
  an .srt file on its item. Saving a LinkedIn draft with that video copies the
  subtitles onto the draft, so a later change in the Archive never changes a post
  already checked. The browser adds the file in LinkedIn's video settings, and
  viewers can switch captions on.
- **Documents and subtitles need a browser account.** The LinkedIn app on a phone
  can't post a document, so Post refuses it for a phone account. An account that
  moved to a phone after Post was pressed is refused again when the job runs,
  before anything reaches LinkedIn.
- **A carousel goes to Instagram and TikTok as one post** of all its pictures in
  order, from the phones. See
  [posting a photo or video](instagram/posting.md#a-carousel-of-pictures).
- **Not proven yet (4 Nov 2026).** The LinkedIn document steps, the subtitles
  steps and the phones' carousel steps were written from how the pages and apps are
  known to look. None has run against the real LinkedIn or a real phone. Each one
  that does not find its button stops with a sentence saying which step, and
  nothing is sent.

## Guests from Project

- **What a guest can do:** see their one project's finished videos,
  carousels and uploads, one card per video or carousel, play them, edit
  captions and post them from that project's accounts.
- **What a guest can't do:** Download, the Bin, uploads, Move, Pin, Delete or
  Views. The server refuses those calls whatever the screen shows.
- **The rules for each call** are in `appGuardedDeeper` in `src/app/open-endpoints.ts`.

## Deleting a project

A project that still holds finished videos, carousels or uploads, the Bin's
included, can't be deleted. The refusal says to move or delete them first, so a
project's files are never lost with it.

## The Bin for videos and carousels

Delete on a finished video or carousel bins it for 30 days (Tyler, 16 Dec
2026: "Bin for 30 days"); a draft is still deleted after one window. The code
is `src/server/content-app/bin.ts`; drizzle/0312 adds `deleted_at` to
videos and carousels.

- **From where.** Content's page, every right panel's ⋮, and since 25 Dec 2026
  the video and carousel editors' own list on the left, which deleted a
  finished one for good until then ([project-videos.md](project-videos.md)).
- **What goes.** The video or carousel and every posting copy of it, binned at
  the same moment. It leaves Content, the editors' lists, the Overview, the
  Map and the counts, and so do the thumbnails made for it, until it is put
  back.
- **A copy belongs to its video only while both are in the same place**: both
  out of the Bin, or both binned at the same moment (`ownersOf` in
  `src/server/archive/owners.ts`). A copy binned on its own shows in the Bin
  as a card of its own, and a copy that is out while its video is in the Bin
  shows on the list as a card of its own, so neither goes missing.
- **No new copy lands for a video or carousel in the Bin.** An export that
  finishes after Delete stays with the video, and its card lands it after Put
  back, as for any finished video with no copy.
- **Put back** brings back the video and only its own copies binned with it,
  even when several videos went in with one Delete. A copy binned on its own
  earlier stays in the Bin.
- **Delete for good** asks first, then deletes the video or carousel, its
  exports and its copies, and each file once nothing else uses it. A
  carousel's exports go before the carousel, since deleting it would unlink
  them.
- **After 30 days** the upkeep pass deletes it for good, 20 at a time. A copy
  that went in with its video waits for the video, so a video whose delete
  failed still comes back whole.
- **Move to** takes the copies' sends along, so the video's next export in
  its new project replaces its copy instead of landing a second.

## Uploads

- **Where the file lives.** An uploaded file stays the media library's. The item
  points at it, and deleting the item for good leaves the file in the media library.
- **What counts.** Sound files are refused.
