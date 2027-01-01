# Notes and the "/" blocks

Every note in Travel takes blocks as well as words: an activity's notes, the
trip's description, each trip note, and a saved place's notes. Typing "/"
opens a list of them.

## Tyler's rules, 5 Nov 2026

- "Add blocks to tiptap. I want to enter "/" and it list a list of blocks.
  FIrst block is an image block to add images".
- Built "Travel only": the list and the blocks are Travel's own, handed to the
  shell's editor. The shell's own "/" menu for every app is planned in
  `apps/shell/workspace/tasks/features/contacts/block-panels.md` and may
  replace this one later.
- Image takes "Upload from computer, Unsplash search, Paste a web address".
- Place is a "Small card with photo".
- Video takes "YouTube, TikTok, Instagram".
- Map is "Pick cards".
- Link, added 6 Nov 2026 (Travel features 4, part 5), is "Title, picture,
  site".

## The "/" list

- **Where it opens:** a "/" typed at the start of a line or after a space.
  A "/" inside a web address, like `https://kyoto.example/`, never opens it.
- **Two groups,** as in Project's notes (Tyler, 6 Nov 2026: "travel is
  missing some basic blocks. This is project blocks"). Basic blocks: Image,
  Video, Checklist, Callout, Divider, Fold section, Web page and Links.
  Advanced blocks: Place and Map, which point at a trip's cards, Budget,
  which shows the trip's money, and Notes, which lists the trip's notes. A saved
  place's notes have none of the four, and only a trip's description has Notes.
- **Each row** is the block's icon and name, with no line under it (Tyler,
  6 Nov 2026: "remove the sub label").
- **Narrowing it:** letters after the "/" keep only the blocks whose name
  starts with them, so "/ma" leaves Map.
- **Keys:** the up and down arrows move through it, and Enter or Tab picks.
  Esc closes it and leaves the "/" as typed. So does a click anywhere else.
- **The cursor stays in the note** the whole time. Clicking a row in the list
  doesn't take it out.
- **With no signal** the note can't be written in, so there is no list.
- **Right-click** in a note opens the same list at the pointer, and the block
  picked goes where the click was (the Admin 3 panel design, 6 Nov 2026, as in
  Project's notes). With words selected, or on a block itself, the browser's
  own menu stays, for Copy. A click elsewhere or Esc closes it.

## The blocks

Checklist, Callout, Divider, Fold section and Links came from Project's notes
on 6 Nov 2026 and work as they do there:

- **Checklist:** ticked lines; a ticked line is struck through. A tick is
  only a tick.
- **Callout:** a tinted box of words. Its icon changes it between Note,
  Warning and Decision. Enter on an empty last line leaves the box.
- **Divider:** a thin line across the note.
- **Fold section:** a heading with an arrow that hides what's under it, up
  to the next Fold section. Folding is yours alone, kept in this browser,
  never saved in the note.
- **Links:** labelled web addresses, one a line, each opening in a new tab,
  up to 30. The pencil adds, changes and removes them. With it open, a click on a link puts its
  name and address in the two boxes and Add reads Save;
  saving keeps the link's place in the list. A second click on it, or Done,
  empties the boxes and changes nothing. A bare address such as
  `example.com` is fine, as it is in Link.
- **Web page** is the block that was called Link: a page as a small card
  with its title, picture and site. It is still stored as `noteLink`.

- **Budget and Notes are the standard block card** since 19 Dec 2026 (Tyler: "the
  blocks for the right panel trip should use the standard block ui", of these
  two in the trip's left panel): the grey heading band, the ⋮ and the white tile
  that the Trips dashboard's own blocks have. They were a rounded grey box with a bin.
  - Their look is Settings → Styling → Blocks, edge to edge included.
    The lines above and below a heading are the exception: they are Settings →
    Styling → Panel cards → Lines around the heading, for every side panel at once.
  - The ⋮ has Move up, Move down and Delete block, with Budget above them on the
    Budget block. It shows while the heading is
    pointed at, and always on a phone. It goes while the note can't be written in.
  - Two blocks in a row sit flush, with 15px beside written text.
  - The tile is at most 28rem tall. A longer list scrolls inside it, with New
    note staying in view under the notes.
- **Budget** (Tyler, 7 Nov 2026: "turn this bottom card into a budget
  block") is the Money card that sat in the trip's left panel's footer. It
  is offered in every note on a trip: the description, the trip's notes and
  each card's notes.
  - **Its heading** is "Budget" alone (Tyler, 19 Dec 2026: "remove the
    amounts"). From 7 Nov 2026 until then it also held the total and the budget.
  - **It folds** from a click on its heading, with no arrow (Tyler, 7 Nov
    2026: "Add collapsible to budget", then "clicking on header to toggle is
    enough"). The fold is remembered
    in this browser, for every Budget block at once, and works in a note that
    can't be written in too.
  - **At the trip's left panel's narrowest** the tabs read "Day" and "Type",
    and each day's name sits over its money. With room, they go back to one line
    and "By day", "By type".
  - **Opened, it shows** a bar with its amounts under it, "$1,240 of $2,000, $760
    left". Over budget the bar turns red, the line ends at the budget, and a red
    line says how far over.
    With no budget typed and at least one cost, a line reads "Total" with the sum
    in the bar's place, since the heading holds no amounts. With no costs either,
    neither shows. Under that are the By day and By type tabs, underlined (Tyler, 19 Dec 2026: "turn this
    into underline tab"; pills until then). By day is a line per day; during the trip today's
    ends with "Today" and the block opens with it in the middle. By type is a line per activity type
    with its icon, biggest first; cards with no type, or a removed one, count
    under Other. Costs in Ideas are listed apart and not counted. A stay
    counts once, on its first day.
  - **The budget is typed from its ⋮** (Tyler, 19 Dec 2026: "the budget option
    should be moved here"). The Budget row shows the amount saved, or None, and
    opens a small box to type it in. Enter or leaving the box saves; Escape
    doesn't. It was a field in the block until then.
  - **One trip, one budget.** The budget typed in any Budget block is the
    trip's, so every Budget block on the trip shows the same numbers. The tab
    picked is remembered in this browser for all of them.
  - **One per note.** Picking Budget in a note that already has one takes
    the "/" away and scrolls to the one there.
  - **A note that can't be written in** shows the block with no Budget row, and
    with no signal there isn't one either.
  - **Pressing a line** shows what it adds up (Travel features 6, part 14). A
    type shows only its cards with a cost, on the List if that is the tab
    showing, otherwise on the Board. It clears any other filter first, and Clear
    in Filter brings the rest back. Other shows the cards of your Other type and
    the ones with no type. Ideas of that type with a cost show too, in their own
    column, though the line's amount leaves them out. A day goes to that day on
    the Board. On the Trips dashboard, where there is no board, the lines are
    plain.
- **Notes** (Tyler, 19 Dec 2026: "Remove the notes in the left panel top header
  and conver that to a block instead") lists the trip's notes in its
  description, one per description, "Only where I add it". See
  [The trip's left panel](the-trip-panel.md).
- **Image.** An empty Image block opens in the note with three ways in: an
  upload box (the shell's media library), the Unsplash button, which starts with
  photos of the trip's destination, or its name, or of the saved place the note
  is on, and a "Web
  address" field, which takes a bare address such as `example.com/photo.jpg` the
  way Link does. An Unsplash
  picture always shows its credit line under it, as Unsplash's rules ask, and
  picking one tells Unsplash it was used. A photo whose address stops loading shows "This photo no
  longer loads." with Choose another, which
  opens the same three ways in. A new picture takes the old one's place, and
  Cancel keeps the old address. A note that can't be written in shows only the
  line.
- **Place.** Picking Place opens a dropdown listing the trip's activities day by day,
  with Ideas last, and a search. Picking a card puts a small card in the
  note: its picture (or its type icon, when it has none or the picture no
  longer loads), its name, its day and its time.
  Clicking it opens the card in the right panel. A card renamed later shows
  its new name. An activity deleted or in the Bin shows "Removed: this activity is no longer on
  the trip" and opens nothing.
- **The list opens near today.** While the trip is on, it opens at today's
  cards, or at the next day with cards, for Place and for Map, new or changed. It
  opens at the top otherwise. Once something is typed in its search, the list
  stays where it is.
- **Video.** An empty Video block asks for a link. It takes YouTube links
  (including Shorts), full TikTok links (`tiktok.com/@name/video/…`), and
  Instagram reels and posts. Any other link gets "Paste a YouTube, TikTok or
  Instagram link." A short TikTok link (`vm.tiktok.com`) gets told to open it
  and paste the full one, because the short one can't be read without going
  to TikTok first. The block shows a still with a Play button, and the player
  only loads once it is clicked, so a note with several videos opens fast.
  YouTube gets a real still; TikTok and Instagram give none without a key, so
  theirs is a plain box with the site's name. Pointing at a video shows an
  "Open on YouTube" (or TikTok, or Instagram) button in its corner, beside the
  bin, for when a player won't load. Tyler, 5 Nov 2026: "the open on youtube
  text link should be a hover over".
- **Map.** Picking Map opens the same dropdown with tick boxes, "Add a map". One with no place on
  the map sits greyed, and a click on it says why. A map holds up to 25. The block
  draws them on a small Google map, numbered in the board's order and
  coloured by day like the Map tab, with Ideas in grey, and lists them under
  the map. Its pencil reopens the list to change them. During the trip, it names today's activities
  "Day 3 · Today". Closing it with ticks changed asks
  "Discard changes?" first, and not when they are back as they were. Clicking a pin
  opens that card. With no browser map key the map says so, as the Map tab
  does ([Outside services](outside-services.md)).
- **Link.** An empty Link block asks for a web address. A bare one such as
  `example.com` is fine (Tyler, 6 Nov 2026: "I shouldnt need to type
  https:// to enter a link. just whatever.com is fine"): `https://` goes in
  front of it, and an `http://` address is read as `https://`. A word with no
  dot, such as "ramen", isn't taken as an address. Links and Image read an
  address the same way (`src/lib/travel/web-address.ts`).
  Add asks the server to read the page once: its title, picture and site
  name, from the page's own `og:title`, `og:image` and `og:site_name`, or its
  `<title>` and the site's address when it gives none. The block keeps what
  was found, so opening the note never fetches the page again. It draws as a
  small card, the picture on the left like a Place block, then the title and
  the site, and opens the page in a new tab. A page that doesn't answer in 5
  seconds, isn't a web page, or says nothing about itself still makes a card,
  with the site's name and the address.
  - **What it refuses:** an address that isn't a web page's (such as
    `ftp://`), and one that
    points inside a private network, such as `localhost` or `192.168.1.1`,
    or a name that looks up to one. The server checks every address a name
    looks up to, then connects to the one it checked, so a second lookup
    can't send it elsewhere. Redirects are followed one at a time, each
    checked again, at most 3; one into a private network leaves the card as
    pasted. Only the first 256 KB of a page is read. These are the shell's
    webhook checks (`src/server/automations/net-guard.ts`).
  - **One person reads at most 60 pages in 10 minutes.**
- **The Place block can point at a saved place** that isn't on the trip (Travel features 11, part
  36). "Link a place" lists the trip's activities and then "Your Places", the trip's
  cities first, and the search covers both.
  - The block shows the photo, name, type and city as they are now, so a rename shows. A click
    opens All places with the place on the right, or its card once it is on the trip.
  - Deleted, it says "This place is no longer in Places." Put back, it shows again.
  - The server drops one that belongs to somebody else when a note is saved
    (`src/server/travel/note-places.ts`).
  - The Map block takes the trip's cards only.
- **A note on no trip** (a saved place's) offers no Place, Map or Budget,
  since they point at a trip's cards or its money.
- **A selected block** (clicked once, ready for Backspace) gets a faint ring
  round its picture, player, card or map only, following its corners. There's
  no box round the whole block and its links: Tyler, 5 Nov 2026, "this ui
  outline here is really ugly".
- **Links inside a block,** like an Unsplash credit, stay small and grey. The note's own link colour is for links in the writing.
- **Removing a block:** each block has a bin, "Delete block", that shows while it's pointed at,
  focused or selected (always on a phone). Budget and Notes have Delete block
  in their ⋮ instead. Selecting a block and pressing
  Backspace removes it too.
- **A refused address or link turns its box red,** and the next letter typed
  clears it, in the Image, Video, Web page and Links blocks.
- **A block not filled in is never saved.** An Image with no picture or a
  Video with no link stays only until the note is closed, and a note with no
  signal never shows one.

## Copying a note

- **Duplicating a trip** points the Place and Map blocks in the trip's description and
  in each card's notes at the copies, not at the old trip's cards. The trip's
  own notes aren't copied, as before. A Place block on a saved place stays as it is.
- **Duplicating a trip** keeps the Budget blocks, which then show the copy's money, and
  the Notes block, which starts empty since the notes aren't copied.
- **Saving a place, adding a saved place to a trip, and Go again** copy a
  card's notes too. Its Place blocks go, and so do its Map blocks, because
  they point at cards on the old trip. Words, pictures and videos stay.
  Saving a place also drops its Budget block, since a saved place has no
  trip.

## What a saved note may hold

- **Words:** what a shell written page may: paragraphs, headings, lists,
  quotes, bold, italic, strikethrough and links. The shell's rule cleans these.
- **Blocks:** only the ones above, each with only its own few values. A
  Callout keeps its kind and only paragraphs and lists inside; a Checklist
  line keeps whether it is ticked; a Fold section keeps its id and its
  heading's words; Links keeps up to 30 `https://` addresses with up to 80
  characters of words each; a Divider keeps nothing. An
  Image keeps its address (`https://` only), its description and its
  Unsplash credit. A Place keeps one card id. A Video keeps its plain link,
  rewritten from what was pasted, and the player's address is always built
  from that link, so a note can only ever play those three sites. A Map keeps
  up to 25 card ids. A Link keeps its address and picture (`https://`
  only), a title of up to 200 characters and a site name of up to 100. A
  Budget and a Notes keep nothing, because they read the trip. A Notes is
  dropped anywhere but a trip's description.
  Anything else is dropped.
- **The same cleaning runs twice:** in the editor on every change, and on the
  server before every save, so a note sent by hand can't hold more.

A pasted web address means the note loads a picture from that address when
it opens, and so does a Link block's picture. Only the note's own writer ever sees a trip's notes, so it's their
own choice of address.

## Where it lives

**The shell has most of it** (since 1 Jan 2027, Travel trips 4, part 11), so a fix there reaches Travel's notes: the "/" and
its list, Video, Checklist, Callout, Divider, Fold section and Web page, and reading a web page or a video's link. They are
in `src/components/shared/notes/`, `src/lib/notes/` and `src/server/notes/` ([the shell's page blocks](../../../../docs/shell/page-blocks.md)).
Travel had a copy of each until then. Notes saved before open as they were, and sections folded before stay folded
(`old-folds.ts` moves them to the shell's list once).

**Travel's own,** because the shell's can't do it:

- **Image** (`note-block-views.tsx`): Unsplash with its credit, a bare address such as `example.com/photo.jpg`, and Choose
  another. The shell's takes an upload or an address that starts with `https://`.
- **Links** (the same file): a link already there can be changed, and a bare address is fine. In the shell's a link can only
  be added or removed.
- **A checklist's line** (`note-line-marks.ts`) carries a mark, which a repeat's daily ticks go by.
- **Place, Map, Budget, Notes and Places** (`note-block-nodes.ts`, handed to the shell's list as its `AppBlock`s). Place and
  Map ask which activity first and can be in a note many times. The shell puts an app's block in once and asks nothing.
  `note-card-picker.tsx` is what they ask with, `trip-budget-card.tsx` and `trip-notes-list.tsx` what Budget and Notes draw.
- **Saving** (`saving-document.tsx`): a save that was refused is held and sent again, words changed elsewhere are drawn in
  an open note, the cursor can start at the end, and a repeat's ticks are saved by the day. The shell's only saves.
- **What a note may hold** (`src/lib/travel/note-blocks.ts`), and reading photos out of a note for the Photos tab.
