# The Archive

The Archive keeps each project's videos, carousels and pictures in one place.
Things arrive from the Video app's Send to Promo, or are uploaded from the media
library. Promo's post writers can post straight from it. The task it came from is
Video's `workspace/tasks/promo/01-send-to-promo-and-archive.md`.

## Tyler's rules

These came from Tyler on 4 Nov 2026, in his words. They outrank the code.

- **Own copy.** Promo keeps its own copy of every file sent from Video, so deleting
  the export in Video never breaks the archive.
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
  - **Storage:** Overview's Archive room widget shows each project's items and
    the room they take with what that costs, "12.4 GB, about $0.19 a month",
    as Tyler's rule says.
- **Inside a project.** Content is the first of a project's three tabs, and
  shows All content first: the project's items in the middle and the open
  one on the right. Above them, under In the editors ("Drafts" until 11 Dec
  2026, when Tyler picked the new name, since an exported or posted video
  sits there too), are the project's videos and
  carousels still in their editors, newest edit first, each opening its
  editor ("All content should show draft too"; carousels since Tyler,
  27 Nov 2026: "Merge Carousels into projects"). The search box narrows them
  by name; Videos shows the video drafts alone and Carousels the carousel
  drafts alone; Pictures leaves them out, Status shows only those with the
  status picked ([content-status.md](content-status.md)), and a guest has
  none. A guest from Project reaches it from Content too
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
  and the clapperboard only for a video with no clip yet. A carousel's card
  shows its first slide's first picture, and the slides icon while it has
  none. The card says how long a video is, "0:42", or how many slides a
  carousel has, "7 slides", and the List look's Length says the same. Its
  words start with its status, Draft, Exported or Posted, the same one the
  editor's Videos list says ([content-status.md](content-status.md); it
  always said Draft until 9 Dec 2026). After the status it says
  when it was last edited, "Edited 9 hours ago" inside a day and then the
  date, "Edited Nov 27, 2026", on up to two lines so a narrow upright card
  never cuts it. The right panel and Overview's Drafts in progress use the
  same words (`editedWhen` in `src/lib/content-app/edited-when.ts`); until
  28 Nov 2026 the month came out lowercase ("nov 27") and Overview said
  "Yesterday". The List look shows the same picture, small, beside each
  draft's and each item's name.
- **An empty project's Content** says "Nothing in Six City yet. Press Add to
  create a video or a carousel, or to upload a file.", with an Add button
  under it that opens the header's Add menu, as an empty Status Draft's line
  does. A phone's header shows Add as "+" alone, so the line carries the
  button it names. It said "Six City's archive is empty" and pointed at the
  editor's Add to project until 28 Nov 2026.
- **A carousel draft's right-click menu** has Mass select, Rename, Duplicate,
  Make a video, Offer as template (or Stop offering as template) and Delete
  under a line, in a list's row too (`src/components/content-app/draft-actions.tsx`).
  Make a video makes it a video draft of the same project at the Export
  window's starting choices, 3 seconds a slide and cut, with no music, and
  says "Making a video of …" above the list while it works. There is no Move
  to project: a carousel stays in the project it was made in (Tyler,
  27 Nov 2026: "Remove it").
- **Every draft right-clicks like a row of any other table** (Tyler, 5 Dec
  2026: "I should be able to right click to delete, duplicate and mass
  select like i can with other tables"), on a card and on a list's row
  alike (`src/components/content-app/draft-actions.tsx`):
  - **A video draft:** Mass select, Edit video (opens it in the video
    editor; Tyler, 5 Dec 2026: "Add a link to edit video"), then what its ⋮
    does: Make a thumbnail, Another language, Trim to what's used and
    Duplicate, and Delete under a line. Renaming, exporting and the
    Languages tab stay on the ⋮ of its right panel
    ([draft-panel.md](draft-panel.md)).
  - **A thumbnail draft:** Mass select, Duplicate, and Delete under a line.
    Duplicate makes a copy in the same project for the same video, with the
    same design and the same YouTube title, never starred and with no
    picture of its own until it is starred (`duplicateThumbnail` in
    `src/server/video/thumbnails.ts`). An untitled copy is told apart by its
    number, "Wide thumbnail 2" ([thumbnails.md](thumbnails.md), "Names").
  - **A carousel draft** keeps its own menu, above.
  - **Mass select** ticks videos, carousels and thumbnails alike, and one
    Delete asks once and removes them all.
- **On arrival the right panel shows the first card on screen.** With
  nothing in the address that is the first draft, else the first Archive
  item. Drafts lead the list, so a project with drafts opens on its newest
  one, with the same cards its editor shows with nothing picked
  ([draft-panel.md](draft-panel.md)). An address with `open=` or `draft=`
  still opens that item. Until 5 Dec 2026 the first Archive item opened over
  the first draft, though it sat further down the list
  (`src/components/archive/archive-items-panel.tsx`, `onShown`).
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
  (All statuses, Draft, Exported, Posted; `content-kind-menu.tsx`,
  [content-status.md](content-status.md)), Filter, Grid and
  List, Add, and the project's ⋮ (`content-app.md`, "A project's own page").
  Select is the first action on the ⋮'s General tab, and ticks the drafts,
  thumbnails included, and the Archive's items in either look. Ticked items
  go to the Bin; ticked drafts are deleted after one window that says how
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
  deleted items, newest first, each with Put back and Delete for good (which
  asks first: its files leave storage and it can't be put back), and says
  they go for good 30 days after deleting anyway. It is read each time the tab opens. Old addresses
  with `?bin=1` open the archive.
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
  "38 MB" or "1.2 GB", as the Overview's Archive room says it (`fileSizeText`
  in `src/lib/archive/items.ts`); a card said "1000 Bytes" (polish batch 13). They are newest first,
  with pinned items on top whatever the sort, until a column is sorted.
  - **Most viewed** adds up the views Promo reads once a day for each post made from
    an item. Items never posted go last.
  - **Grouping** puts uploads under "Uploaded".
  - **An item still copying from Video** shows "Arriving" and the list asks again
    every 4 seconds.
  - **A newer version on its way** is not shown as a second row. It lands on the
    item it replaces.
- **Select** ticks rows for Move to the Bin, or Put back in the Bin. A row's
  right-click menu has the same.
- **Every read names its project.** The Archive section's every-project
  list went with the section, and its read, `loadEveryArchiveItem`, was
  removed on 29 Nov 2026 because nothing called it.

## A finished carousel lands here by itself

A carousel's export, from the Export window's Slides or PDF for LinkedIn, is
added to its project's Archive as soon as it is made, with no window (Tyler,
27 Nov 2026: "Carousel lands in Archive"; `src/server/content-app/export-archive.ts`).

- **One item per carousel.** A later export replaces the carousel's earlier
  item while that is still out of the Bin, as Add to project's "Replace the
  one in the archive" does: its drafts and posted marks stay.
- **Its own copy,** as every Add to project keeps (Tyler, 4 Nov 2026: "Own
  copy").
- **The PDF** goes with it when the export was the PDF for LinkedIn.
- **It never stops the download.** A send that does not arrive rings the bell
  with why, as Add to project's do.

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
- **Its own copy,** through Add to project's own send, so the copy, the
  "Arrived in the archive" bell and a failed copy's bell all work as they do
  for Add to project. A 4K walk is several GB, and its copy counts in the
  project's "size and dollars a month".
- **Add to project stays.** Its window is still how words and network drafts
  go with a video. Sending an export that already landed can replace that
  item.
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
  - the video played, the carousel swiped a slide at a time, or the picture shown;
  - Caption from the editor, the caption sent with it;
  - **Posted**, which lists every post made from the item and the drafts waiting
    for it, then its views day by day, a line for each post whose views are
    read ([post-views-over-time.md](post-views-over-time.md)).
  - **The cards reach the panel's edges** when Settings → Styling → Panel cards
    is set to edge to edge, and sit one under the next with no space between,
    as on every other right panel. The body uses the shared 15px side space
    (`PANEL_GUTTER`), which tells the cards how far to reach; until 1 Dec 2026 it
    had a plain 12px, so the cards stopped short of the edges (Tyler: "not edge
    to edge").
- **The ⋮** is the record ⋮ a draft's is (`draft-panel.md`, "The ⋮"). What it is,
  Open in the editor, Download and the captions moved into it from the body
  (Tyler, 3 Dec 2026, of a picture's panel: "all these move to the 3 dot
  dropdown"); videos and carousels have the same panel, so the same ⋮.
  - **General:** the kind's grey group (Picture, Video or Carousel): Name and
    Description, which open a small box and save when the field is left; what
    it is as plain rows (Shape, Length, Size, Language, Subtitles, Came from);
    and Copy to and Move to, each a list of the other projects that does it at
    one press. Then Open in the editor, Download, Download as PDF, Pin to the
    top and Delete in red, with no lines between. In the Bin, Put back and
    Delete for good take the place of Pin and Delete.
  - **Captions**, once the item is ready and not in the Bin: one box per
    network with Write captions. Each box saves as it is typed; shutting the
    ⋮ sends a save still waiting at once.
  - **A guest** gets Download, where allowed, and Captions only, and no ⋮
    when there is neither.
  - **Delete** goes to the Bin, where Put back returns it, so it doesn't ask
    first.
  - **Delete for good** asks first, because it can't be undone. A carousel's
    item takes the carousel's kept exports with it, ZIP, PDF and cover
    ([carousel-exports.md](carousel-exports.md)).

## How a send from Video arrives

The code is `src/server/archive/arrivals.ts`. The addresses Video calls are under
`src/routes/api/connect/video/`.

1. **The note.** Video posts a note naming the files by address, the project, the
   words and the drafts to leave. Promo makes the item at once as "copying", answers,
   and starts the copy.
2. **The copy.** Promo fetches each file from Video and keeps its own copy under
   `promo/archive/<person>/<item>/`.
   - There is no size limit of its own: a file can be as big as the bucket keeps,
     about 5TB, the same as Content's video uploads (Tyler, 16 Dec 2026: "remove
     the 5gb limit"). Until then it stopped at 5GB, and a 6.16 GB walk was refused
     with "This message is not in a shape Content knows."
   - It goes up in 16MB pieces, bigger past 160GB so the bucket's 10,000 pieces
     still hold it, and only two pieces are ever in memory.
   - A file that arrives a different size than Video said fails the copy.
3. **When every file is in**, the item is ready, the bell rings ("Arrived in the
   archive: …"), and Video is told, so its Exports row says Sent to Promo.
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

- **From archive.** The Instagram, TikTok, Threads, LinkedIn, X and YouTube post
  writers have a From archive button (`src/components/archive/archive-picker.tsx`).
  - X lists pictures only.
  - YouTube lists videos only, and its From archive under the Thumbnail box lists pictures only
    ([YouTube](youtube/youtube-module.md)). A YouTube upload shows on the item's
    Posted list with its link and views, and its views count in Most viewed.
  - Write captions writes a YouTube description too, on a video only, in the
    project's first YouTube channel's voice, from the item's words and subtitles.
  - A pick fills the file, its caption for that network (or the caption from Video)
    and any warnings.
- **Archive files count as the person's own.** Every network checks that a file is
  this person's own, and an archive file passes that check
  (`src/server/archive/files.ts`).
- **Drafts.** Networks ticked in Video's send window leave a draft. The post writer
  shows "A draft from the archive is waiting" with Use it. The draft is used once a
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
  out, the item's Posted list shows it, and the item and the video or carousel it was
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
  - A carousel sent without its PDF says "This carousel came without its PDF. Send
    it again from Video with Also as a PDF for LinkedIn ticked." and changes nothing.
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

- **What a guest can do:** see their one project's archive, play items, edit
  captions and post archive files from that project's accounts.
- **What a guest can't do:** Download, the Bin, uploads, Copy, Move, Pin, Delete or
  Views. The server refuses those calls whatever the screen shows.
- **The rules for each call** are in `appGuardedDeeper` in `src/app/open-endpoints.ts`.

## Deleting a project

A project that still holds archive items, the Bin's included, can't be deleted.
The refusal says to move or delete them first, so a project's files are never
lost with it.

## Uploads

- **Where the file lives.** An uploaded file stays the media library's. The item
  points at it, and deleting the item for good leaves the file in the media library.
- **What counts.** Sound files are refused.
