# A draft's right panel

A video draft has one right panel. It is the same cards, in the same order,
whether the video is picked on its project's Content tab, picked in the
Editors block's list, or open in the video editor with no clip picked.
Carousels and thumbnails follow the same idea with fewer cards.

Tyler, 3 Dec 2026: "The editor right panel and the project's content right
panel should be as one. We need to merge them and add more relevant content."
The parts he picked are in `workspace/tasks/Content/06-one-draft-panel.md`.

## Where it shows

- **Content tab:** pick a draft once and it shows on the right. With nothing
  in the address, the first draft shows on arrival, because drafts are the
  first cards on screen; a project with no videos or carousels opens its
  first upload instead.
- **A finished one** (Exported or Posted) shows its posting copy's panel in
  place of this one since 16 Dec 2026, with Open in the editor, Make a
  thumbnail and Another language in its ⋮ ([archive.md](archive.md), "One
  list"). A finished video keeps every card a draft has
  (`FinishedDraftPanel`), and what its posting copy says of its posts is
  in the Video card (Tyler, 20 Dec 2026: "Move the
  status card into the video card"): where it stands under the player, and its
  posts, Draft waiting in and views in a part of their own under the buttons,
  left out when it has none. An uploaded video has a Video card with
  Status too ([archive.md](archive.md), "The right panel"). A carousel and a
  picture have none, so theirs is still a Status card.
  Where it went out leaves out the copy whose Status is above it, so
  that copy is not said twice, and still lists the video's other copies; with
  no other copy the card is not shown (Polish/15 Part 13, `postedCopyId`). A
  draft and the editor show every copy. This panel is for drafts and
  thumbnails.
- **Editors block** (`editors-block.md`): a video, carousel or thumbnail
  picked in one project's list, or in No project's, shows the same panel as
  on the Content tab (Tyler, 3 Dec 2026: "just have 2 panel share the same
  new one"). On the Projects dashboard its header ends in the hide button.
- **Video editor:** with no clip picked, the right panel is the video's own,
  in two tabs where its name was: Media and Summary (Tyler, 20 Dec 2026:
  "remove the title and add 2 tabs here"). These cards are Summary. With a
  clip picked the panel is the clip's settings, under the clip's name.
  - **Media** shows the open video's own files: the same list as This video in
    the left Media panel, in the same tiles ([media-panel.md](media-panel.md)).
    A click shows one in the player, a drag puts it on the timeline. Uploading,
    collections and deleting stay in the left panel.
  - **Media shows first,** then whichever tab was picked last, in every video.
  - **The video's name** is in the editor's own header. The ⋮ stays at the end
    of both tabs. The button that folds every card shows on Summary only.
- **Carousel editor:** with no layer picked, the carousel's cards follow the
  Slide card.
- **Thumbnail editor:** with no layer picked, This thumbnail follows the Board
  card.

The box each card sits in follows the UI standard: a panel card on Content
and in the Thumbnail editor, an inspector card in the video and carousel
editors. Only the box differs. A card folded in one place is folded in the
other, because both boxes remember a fold under the same name.

## A video's panel

An Archived video has a panel of its own, with no player, Video card, Exports
or share link ([archived-videos.md](archived-videos.md), "Its right panel").

**Above the cards, on Content and the Editors block:** nothing of its own.
The newest export plays at the top of the Video card (on a finished video, the
Wide or Tall copy picked at the top when it has both, or its posting copy when
the export itself has been deleted), the thumbnail is the
Thumbnail card, and Open in the editor and Export are in the ⋮ (Tyler, 7 Dec
2026, moving both into the cards). With nothing to say above them either, the
cards start right under the panel's title, with no empty band (Tyler, 7 Dec
2026: "remopve the extra padding here").

**How the cards sit in the video editor:** as on Content, on both sides of
the editor and with a clip picked or not. They start right under the
panel's title, one against the next, and reach the panel's edges when
Settings → Styling → Panel cards is edge to edge (Tyler, 9 Dec 2026: "remove
the gaps here in video editor right panel", then "left panels too"). On the
left that is Templates, AI clip and every open tool, such as
Captions or Subtitles; Tools' own list is one list instead
([tools-panel.md](tools-panel.md)). The carousel editor's right panel sits
the same way (Tyler: "carousel editors need fixing too"). Until then they
sat 12 pixels in from every side, and 12 apart.

**One line under the panel's title, not two.** With Styling's lines around
the headings on, the first card draws a line above its own heading, right
against the title's line (Tyler, 20 Dec 2026: "there's a double border
here"). The shell hides the card's line there, in every side panel (the
shell's `workspace/docs/settings/block-styling.md`). Over a cover photo, as
on Content, the title has no line and the card's is the one that shows.

**Every card has an icon** before its name, in both editors and on every
other page of the app (Tyler, 9 Dec 2026: "left panel cards is missing
icons", then "there are a lot of cards that does not have icons, make sure
they all have icons"). A tool's card cannot be written without one: its
`icon` is required (`ToolCard`, `tool-panel-frame.tsx`), and so is the
phones' section card's, the Viral breakdown's and the phone screen's.

**What it says of itself:**

- **Where it stands:** "Exported, not posted" or "Posted to TikTok and
  YouTube", after a green tick under the Video card's player (Tyler's picture,
  21 Dec 2026). A carousel says it above its cards, with the day. Posted wins over exported. An export counts once it has a file,
  even when newer tries failed. Nothing is said before the first export
  (Tyler, 3 Dec 2026, of "Not exported yet": "remove this label"); the
  Exports card says it. A guest, who is not shown where it went out, reads
  "Exported" alone.
  - **In the video editor it sits in the header,** after the video's name,
    with the day, and not in the Video card (Tyler, 9 Dec 2026: "move this label here beside the
    title"), so it stays on screen while a clip is picked. It gives way to
    the name, and a header under 36rem, a phone's, leaves it out. The header
    and the right panel share one read of the video's details
    (`EditorDraftDetailsProvider`, `editor-draft-cards.tsx`), read again
    after each save as the panel always was.
- **Clips getting ready:** above the cards, "2 clips are still getting ready to scrub." while
  any video file on the saved timeline is still being prepared. The panel
  reads again every ten seconds until none are.

**The cards, in order:**

1. **Video** (named "This video" until Tyler, 7 Dec 2026: "Renaeme "This
   video" label to "Video""; a fold kept from before still holds). Its layout
   is Tyler's picture of 21 Dec 2026 ("revamp video card again"): the player,
   its line and its buttons, then a very light grey box for each part that has something
   to say (`CardTile` in `draft-details/draft-card.tsx`):
   - **The newest finished export** plays at the top, with a round Play button
     and the file's own length over it. A click on it plays the video and
     brings the browser's controls. It carries on from where it was stopped,
     per export, in this browser, and starts again from 0:00 once played to
     the end. A file that can't be played says so. With no finished export
     there is no player and no Download, since there is no file yet, and
     **Edit** sits under the Edited line by itself, so a draft opens in its
     editor from the card as a finished video does. Until 22 Dec 2026 a draft
     had no button, and opened only by a double click or its ⋮ (Polish/18
     Part 1). The editor has no player and no buttons, since it plays the
     video itself (`CardPlayer` in `draft-details/video-thumbnail-card.tsx`).
   - **Where it stands,** and **Edited** at the right ("Edited 2 hours ago by
     Sam" when someone else made the last change). The second goes under the
     first when both don't fit. The editor shows Edited alone.
   - **Edit,** which opens this video in the video editor, and **Download**,
     the filled one, that export's file under its name (Tyler, 7 Dec 2026:
     "Same for videos").
   - **Its posts and drafts,** on a finished video that has any.
   - **Facts,** three across, or two under Size in a panel at its narrowest: Size, Shape,
     Clips, Frame rate ("60 fps"; off the editor only, since the editor's
     Frame rate card sits below), Length and Tracks. **Size** is the biggest
     file the video can be exported at: 3840 × 2160 for a wide video when a
     clip on its saved timeline was filmed in 4K, Best's 1920 × 1080
     otherwise, and each shape's own pair the same way (`videoSizeText`,
     [4k-export.md](4k-export.md)). Tyler, 6 Dec 2026, on a walk filmed in 4K:
     "why is the size 1080p when the real size is 4k?". In the editor it
     follows the last save.
   - **Flow** and **Template,** as rows under the facts, when there is one.
     Flow is the flow whose run made the video, and its name opens the run on
     the project's Flow tab; a guest gets the name only (Tyler, 20 Dec 2026:
     "put this in the video card"). A template's name opens the editor's
     Templates panel.
   - **Music and voices:** how many are in the video, or "None in this
     video", then the songs, sound effects and voiceovers on the timeline by
     name, each name once, in the order they play. In the editor a name picks its clip.
   - **AI:** the newest finished export's list of what AI made, with Copy as
     one paragraph ([say-what-ai-made.md](say-what-ai-made.md)), then, under
     a line, Video spend, Project spend and Limit, and the video's spend by
     tool. A guest sees the list and no spend. Before the first finished
     export there is no list, so a guest has no AI part then.
2. **Description:** the video's YouTube description (Tyler, 7 Dec 2026:
   "add a new block for the discription under this video block"). The words
   fold after six lines with Show all; with none it says "No description
   yet." Past YouTube's 5,000 characters a red line under the words says so,
   as Tools does ("5,240 of 5,000 characters. YouTube will refuse it until it
   is shorter."); under it there is none. **Copy** copies them and reads
   "Copied" for a moment, as every Copy on these cards does
   (`CopyLabel` in `content-app/copy-label.tsx`), and **Edit** (Write it, with none) opens the
   editor's Tools on its Description, in place in the editor and through
   `?panel=description` from Content. In the editor the words follow what
   Tools saves as it is typed (`useKeptDescription`). The words are still
   typed only in Tools ([youtube-description.md](youtube-description.md)).
3. **Thumbnail:** the video's main thumbnail, the starred one or else the
   newest, in its own shape, with **Edit**, which opens it in the Thumbnail
   editor, and **Download**, filled since Tyler's picture of 21 Dec 2026, the same YouTube-ready JPEG the Thumbnail
   editor's Download gives (named "Edit thumbnail" and "Download thumbnail"
   until Tyler, 7 Dec 2026, asked for just "Edit" and "Download") (Tyler, 7 Dec 2026: "add another
   block called "Thumbnail" under the discription block"; he picked the main
   thumbnail and its buttons, on Content, the Editors block and in the
   editor). One not yet drawn to a picture is drawn from its layers. The two
   buttons sit side by side whenever each gets 128px, so from about 264px,
   and one above the other below that, as at the panel's narrowest (Tyler, 7
   Dec 2026: "why does it need 2 row", of a card about 317px wide). With
   no thumbnail it says "No thumbnail yet." with **Make a thumbnail**, which
   opens the Thumbnail editor with this video as its For video (Tyler, 3 Dec
   2026: "if there's no thumbnail then it should say here and add a button to
   create it"). `ThumbnailCard` in `draft-details/video-thumbnail-card.tsx`.
4. **Subtitles:** how many lines the video has, and **Download subtitles**,
   Tools → Subtitles' own menu of .srt, .vtt, .sbv and plain words, timed
   the same way (Tyler, 7 Dec 2026: "add another block for downloading
   subtitle file"; [subtitles.md](subtitles.md)). With none it says "No
   subtitles yet." and **Add subtitles** opens Tools → Subtitles. In the
   editor the count and the file follow the open video, and a waiting save
   is sent first.
5. **Came from:** (named "Where it came from" until 5 Dec 2026, which wrapped
   at 1440 and was cut at 1280 in the editor) what was asked for in the project, or the script
   and notes sent from Research with a link to the idea in the Vault. Long
   text folds after four lines with Show all. Hidden when there is none.
6. **Exports:** the newest three, each with its picture whole in a wide box,
   its name on up to two lines, its shape, size and day, and Download as an
   icon button (Tyler's picture, 21 Dec 2026: "revamp export card"). One waiting or being made is the running-export card, with
   its bar, how much is exported and Stop ([export-progress.md](export-progress.md)). A failed one says
   why in red, with Try again beside it; a failed one with no reason is one
   red line, "Failed · 16:9 · 3 Dec" (it took three lines of "Failed: The
   export could not be made" until 5 Dec 2026). **All exports** opens the editor's
   Exports panel. With none it says "Not exported yet." with **Open Exports**,
   the same panel, where Export is at the top. A running export's picture is
   the video's main thumbnail until it has a cover of its own.
   - **Post to YouTube** (Features/08 Part 6, 9 Dec 2026), the filled button,
     sits beside All exports once the newest export's copy is in the video's project's
     Archive ([archive.md](archive.md), "A finished video export lands here
     by itself"). It opens the project's YouTube with New post open and that
     Archive item picked as the video, its starred wide thumbnail filled as
     From the project does. Nothing is uploaded until Upload is pressed there.
     The address is `/admin/projects/<id>?network=youtube&newPost=<item>`.
   - **Which item:** a video exported wide and tall has an Archive item for
     each shape. The one holding the export made last is picked, by that
     export's own day, because a later export replaces an item and keeps the
     day the item first went in.
   - **While the copy is still arriving** a waiting button reads "Getting it
     into the Archive" in its place, and the panel reads again every 10
     seconds until the copy is in.
   - **A project with no YouTube channel** still says **Post to YouTube**,
     named for what it opens, under a grey box: "No YouTube channel yet. Add
     one from the channel list in New post."
     The button opens the same New post, whose foot lists the channels not in
     a project yet, each with Add to this project.
   - **An export with no posting copy,** such as one finished before
     exports landed by themselves, shows no Post to YouTube. Its card on
     Content makes the copy when it is clicked, or export again.
   - **A re-export still arriving** counts as arriving: while a newer export
     is being copied onto the item, the button waits ("Getting it ready to
     post") instead of opening New post on the old file
     (`listItemsBeingReplaced` in `src/server/archive/items.ts`).
   - **The newest copy in** is the one picked: each shape keeps its own
     item, so a wide and a tall export each have one, and the latest
     finished wins (`youtubeCopy` in `src/lib/content-app/draft-details.ts`).
     A guest and a carousel have no Post to YouTube.
7. **Where it went out:** each Archive copy of its exports, as a link to the
   copy on its project's Content, with each network it was posted to, the
   account, the day, the views and Open. A copy not posted yet says
   "Exported, not posted.", and
   names the networks with a post waiting.
   With no posting copy yet, the card says "Nothing from it is ready to post
   yet. A finished export gets ready by itself.", for a video and a carousel
   alike.
8. **Watched on YouTube:** for the newest export with a YouTube link pasted,
   its views, the average view and the curve of where people stopped
   watching (`retention-curve.md`). Hidden until a YouTube link is pasted on
   an export. Admins only, as everywhere else.

An Effort card, a Share link card and a Route card sat here until Tyler, 20
Dec 2026: "Remove this effort feature", "Move this share link card into the 3
dot dropdown" and "Move the route card into a tab here". YT Channel Tracker
keeps its own Effort ([tools.md](tools.md#effort)).

The subtitles are written in the editor's Tools → Subtitles and the
description in its Tools panel ([tools-panel.md](tools-panel.md)); these cards
only show and download them. There is no YouTube chapters card: its lines
are the Description's timestamps (Tyler, 5 Dec 2026: "Isnt timestamp the same
thing?"). There is no list of every thumbnail (Tyler, 3 Dec 2026: "remove the
thumbnails card"); the Thumbnail card shows the main one only, and the rest
open in the Thumbnail editor. The languages are the ⋮'s Languages tab.

**After the cards, in the editor only,** since they change the open video:
Frame rate, AI budget and, once the Elements panel has put one on, Progress
bar.

**In the editor**, the numbers the editor knows ahead of the next save, such
as Length, Clips and the sounds, come from the open timeline. The rest is read
again each time a save lands. The cards are blank until the first read
arrives, as every editor side panel is.

## The ⋮

Last in the header, in every place, for a video or a carousel. It is the
Admin 3 panel design's record ⋮, the same `TabbedMenu` and grouped rows, with
no lines between its parts and no room under Delete (Tyler, 3 Dec 2026:
"remove these borders and there's an extra spacing in the bottom below
delete").

**General:**

- **Video** (or **Carousel**), a grey grouped list (Tyler, 3 Dec 2026: "ui
  toggle suppopsed to look like this"):
  - **Name:** opens a small box with the name, saved when the field is left
    or Enter is pressed. A blank name is refused.
  - **Move to** (video only): the other projects, one press moves the video
    with its language copies, thumbnails and posting copies. It took the
    place of Add to project on 16 Dec 2026 (Tyler: "Remove it", "Keep Move
    to, drop Copy to"). A carousel has none (Tyler, 27 Nov 2026: "Remove
    it").
- The ways to work on it (Tyler, 3 Dec 2026: "these 4 things belong in the 3
  dot dropdown"), each only where it means something:
  - **Open in the editor**, off the editor.
  - **Export**, off the editor, once the read says what was saved. It opens
    the editor's own Export popover against the ⋮ and makes the video as it
    was last saved. While an export runs it reads "Exporting".
  - **Make a thumbnail** (video), which opens the Thumbnail editor with this
    video as its For video. In the editor the last edit is saved first.
  - **Another language** (video), which opens Tools → Languages in
    the editor, as the Tools panel's tile does (a window on a phone). From
    the Content tab or the Editors block it opens the editor on it
    (`?panel=translate`), since it works on the open timeline. It belongs to
    the editor, not its right panel, so it also opens on a phone.
- **The share link** of the newest finished export (video;
  [share-links.md](share-links.md)): **Copy share link**, which reads "Copied"
  and leaves the ⋮ open, and **Turn off share link** while one is live, **Make
  a share link** while none is. Making one and turning it off happen in the
  window the Exports panel uses. No row before the first finished export
  (`use-share-link.tsx`, `share-link-rows.tsx`).
- **Trim to what's used** (video), which cuts its files down to the parts
  the video uses after a window says how much it frees and asks
  ([trim-to-used.md](trim-to-used.md)). Once pressed it reads "Trimming".
- **Duplicate**, which shows the copy: on the right off the editor, in the
  editor in the editor.
- **Archived** (an Exported or Posted video), which deletes all its video files
  after a day and keeps its words ([archived-videos.md](archived-videos.md)).
- **Delete** in red, for a Draft, which asks first and says how many exports go with it, when it has any.
- **Move to the Bin** in red, in Delete's place for a finished video or
  carousel: it goes to the project's Bin for 30 days without asking, as its
  row's menu does ([archive.md](archive.md)). In No project, which has no Bin,
  it stays Delete, which asks and is for good.
- **Where you land:** either one, clicked in the editor, goes back to the
  project's Content, or to the editor's next video for one with no project.

**Languages** (video only; Tyler, 3 Dec 2026: "move the langages card as a
tab here"): the video this is a copy of, or its copies, each a link. Off the
editor a link shows that video on the right; in the editor it opens it.

**Route** (video only), after Languages: the walk's places on Google's map,
Find places, Move, the corner and opening switches, and in the editor Put on
the video ([route-map.md](route-map.md)). The tab is there only when the
subtitles have a 📍 line. A finished video's and an Archived one's ⋮ have it
too.

In the editor the ⋮ has no Open in the editor or Export, which the editor has
of its own. A thumbnail's ⋮ holds Open in the editor alone; a thumbnail is
renamed and deleted in the Thumbnail editor.

## A carousel's panel

On Content and the Editors block its slides show one at a time at the
panel's full width, the rest a swipe away (Tyler, 3 Dec 2026: "carousel
should fill the width"), then the same lines above the cards and the ⋮. Its cards, the same in the carousel editor:

- **This carousel:** Format, Slides, Edited, and Template when new carousels
  can start from it.
- **Exports**, with no All exports, since a carousel's exports go into the
  project's Content by themselves.
- **Where it went out.**

## A thumbnail's panel

On Content and the Editors block its picture shows, and its ⋮ holds Open in
the editor. **This thumbnail** says
the video it is for, its size (1280 × 720 or 1080 × 1920) and when it
changed. On Content it has **Edit**, which opens it in the Thumbnail editor,
and **Download**, the filled one, the same YouTube-ready JPEG as the Thumbnail
editor's header button. They are the pair a video's Thumbnail card has, side
by side when both fit and one above the other in a narrow panel. Until
22 Dec 2026 the card had a small outline Download and no Edit (Polish/18
Part 7). In the Thumbnail editor the card has no buttons: it is the editor,
and its header button is the download.

## Guests sent from Project

A guest opens the video editor only. They see the same cards except Where it
went out, Watched on YouTube and AI spent. They get no ⋮, so no
Make a thumbnail, Another language, share link, Languages or Route tab, and a template's name
without a link.

## Code

- The read: `src/server/content-app/draft-details.ts`, called through
  `src/lib/api/content-app/draft-details.ts`. One read gives a panel
  everything. A guest's access is checked the way the editor's own reads
  check it. Types and the Where it stands rule are in
  `src/lib/content-app/draft-details.ts`.
- The cards: `src/components/content-app/draft-details/`. `draft-place.ts`
  says where a panel is drawn, and `DraftCard` picks the box from it.
- Content and the Editors block: `src/components/content-app/draft-panel.tsx`.
  The Editors block reads a project's drafts through `loadEditorDrafts` in
  `src/lib/api/content-app/editors.ts`, which also serves No project, and
  both turn that read into drafts with `projectDrafts` in `content-layout.tsx`.
- The ⋮: `draft-details/draft-menu.tsx`. The video editor:
  `ProjectProps` and the header in `studio-inspector.tsx`. The carousel
  editor: `CarouselInspector`. The Thumbnail editor: `thumbnail-inspector.tsx`.
