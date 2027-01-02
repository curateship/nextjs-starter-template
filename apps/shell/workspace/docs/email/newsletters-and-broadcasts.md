# Newsletters and broadcasts

A newsletter is a saved broadcast sent to contacts. Since 7 Nov 2026 it lives
in the CRM's Broadcasts tab and is written on the CRM's right panel, never on
a page of its own (Tyler: "consolidate this into the CRM dashboard too and
not linked it outside"; his answer that day: the editor is "a '/' page in the
right panel. Each block's settings are in its own ⋮. Subject, audience,
schedule and test send are in the broadcast's ⋮. The send state and the
counts are in the footer"). Since 30 Dec 2026 a broadcast has no ⋮ in its header:
its fields are lines under Details, over the email, and its actions are in the
footer ([a record's panel](../ui/dropdowns-that-replaced-windows.md)).

## The Broadcasts tab

The section's header has two tabs, Broadcasts and Sequences (Tyler, 16 Nov
2026). This file is about the first. A sequence, a set of emails sent days
apart that an automation starts for a person, is in [Sequences](sequences.md).

- **The view dropdown:** Drafts, Scheduled, Sent and Templates, each with a
  count. Sent
  holds a send still going or paused too, and the row says which
  (`BROADCAST_STATUS_GROUPS` in `src/server/email/broadcasts.ts`).
- **A broadcast has only its subject.** The list, the right panel's title,
  search and the delete question all show the subject, and nothing else stands
  in when it is empty (Tyler, 13 Dec 2026: "No subject IS the name. No such
  thing as own name", then "there should not be any fallbacks when its
  empty. there is no such thing as broadcast name. only subject"). The
  `name` column is still in the table, so no stored text was dropped, but
  the app neither reads nor writes it. Migration 0123 gave every broadcast
  with an empty subject its old name as its subject, once.
- **New broadcast** (Tyler, 13 Dec 2026: "The '+ new newsletter' should be
  renamed to + new broadcast") asks for the Subject and the Template, then
  opens the broadcast on the right. Template starts on the default template,
  marked Default, or on Starter blocks (a header, a text block and a footer)
  when there is none; every template is listed, Starter blocks last ("when I
  add a new broadcast I should be able to choose a template"). A name longer
  than 32 letters is cut short with "…" and shows whole on hover. The left
  panel's + → Add broadcast is the same form (`useBroadcastForm` in
  `src/components/crm/crm-add-forms.tsx`). The list is read again before
  the new one opens, so the new row is there at once; deleting reads the
  list before letting go, likewise.
- **The table:** Broadcast (its subject), Status, Progress, and when it
  changed, goes or went, laid out as Project's tables are.
- **A row's right-click** has Mass select, Make a copy and Delete. Mass
  select deletes several at once. Make a copy keeps the subject word for
  word, with no "(copy)" on it, because the subject is what gets sent.

## Writing one, on the right

`BroadcastRecord` in `src/components/crm/broadcast-records.tsx`:

- **The email** is drawn as it will arrive (`EmailPage` in
  `src/components/crm/email-page.tsx`, built on `BroadcastCanvas`). It draws
  at the panel's width, up to the 600px it is sent at, the way the old
  editor's Mobile view did. Drag the panel wider to see it wider. The panel
  stays white and the email is a faint grey box on it (Tyler, 7 Nov 2026:
  "its supposed to be faint light gray").
- **"/" blocks:** a right-click on the email opens the six email blocks
  (Header, Rich text, Button, Divider, Spacer, Footer) at the pointer, and
  the one picked goes under the block clicked. The + between blocks does the
  same.
- **A Spacer is empty space** of a set height, 4 to 200px, 24px to start,
  painted in its own Background colour, white to start, so it can match the
  blocks either side (Tyler, 14 Dec 2026: "Add a new "Spacer" block for the
  email block"). It is a Divider with no line. In the sent email it is one
  table cell with its height and line height both pinned, because Outlook
  draws an empty cell at its text's height otherwise (`render.ts`).
- **Typing "/" in a Rich text block** opens the list at the cursor (Tyler,
  30 Nov 2026: 'typing "/" does not bring up the editor blocks to add things
  like image or links block'). It is the list a page's "/" opens, under the
  heading Email blocks: Image, then the six email blocks. The "/" has to
  start a line or follow a space, letters typed after it narrow the list, the
  arrow keys and Enter pick, and Escape shuts it and leaves the "/" as typed
  (`EmailRichText` in `src/components/broadcasts/email-rich-text.tsx`).
  - **Image** opens the media library, the window the Header block's logo
    opens, showing pictures only (Tyler, 30 Nov 2026: "the image block only
    works as url input, it should allow media picker"). The picture chosen or
    uploaded there goes in the words where the "/" was, and the cursor moves
    to the line under it. The picture carries the description the library
    holds for it. With none, the sent email describes it as "Email image".
    Escape shuts the window and puts nothing in.
  - **A pressed picture** gets a ring and a bar over it with Replace, Link
    and Remove (Tyler, 30 Nov 2026: "I cant click on the image to remove it or
    replace it"). Replace opens the media library and swaps the picture where
    it stands. Remove takes it out, as Backspace does (`ImageBar` in
    `src/components/shared/rich-text-editor.tsx`).
  - **A picture can be a link** (Tyler, 14 Dec 2026: "the image block in the
    email editor should be linkable"). The bar's Link opens the same address
    box a text link uses. Set link puts the address on the picture, and a
    reader who taps the picture in the email goes there. While the picture
    has a link, Link is shaded and its box has Remove, which takes the link
    off and keeps the picture. The email holds it as `<a href><img></a>`,
    because a text link only marks words and the editor keeps a picture as a
    block of its own (`LinkedImage` in the same file). The server's cleaner
    keeps the link and drops any address that is not http, https or mailto,
    as it does for words.
  - **The line under a last picture.** The editor keeps an empty line under a
    picture that ends the block, to type on. A sent email drops empty lines,
    so the line takes no room until the cursor is in the block (Tyler, 30 Nov
    2026: "there is a gap here"). It was 33px of the 53px under the picture.
    The 20px left is the block's own Space around it. A press on that space
    puts the cursor on the line.
  - **An email block** goes where the "/" was typed. The words above it stay
    in the block. The words below it move into a Rich text block of their
    own, with the first block's background and spacing. A block that held
    only the "/" becomes the picked block (`placeBlockInRichText` in
    `src/lib/broadcasts/blocks.ts`, `splitAtSlash` in
    `src/lib/broadcasts/rich-text-split.ts`).
  - **A page's other blocks** (Video, Checklist, Callout, Fold section, Web
    page, Links) are not in the list. An email has no block of those kinds.
- **Written in place** (Tyler, 7 Nov 2026: "I should be able to edit the
  subject inline", "preview as well", and of Rich text: "This block should
  let me inline writes with tiptap"): the subject, the preview line and every
  Rich text block are typed straight onto the email. Bold, headings and lists
  come from the keyboard (Cmd+B, "## ", "- "); the block's options still hold
  the full editor with links, pictures and the name tags.
- **A block's ⋮ holds its options straight in the box** (Tyler, 14 Dec
  2026: "fix the gutter", "there should be no gutter", then "remove all the
  cards and spacing and email and just put the options outside"). There are
  no cards, no card titles (Copy, Spacing, Appearance, Logo, The button and
  the rest) and no lines explaining them: one list of fields, 16px from the
  box's edges and 20px apart. The header names the block with no icon. A
  Rich text block's editor runs edge to edge at the top, square, with one
  line under it (Tyler, same day: remove "Write the words here. Drop in one
  of the tags underneath to make it read like it was written to that
  person." and "the text editor should be edge to edge"). The tags strip
  under the editor still says what the tags do (`BlockInspector` in
  `src/components/broadcasts/block-inspector.tsx`).
- **Selecting words in a Rich text block** shows the toolbar over them, the
  one a written page has: Bold, Italic, Heading 2 to 4, the two lists, Quote
  and Link (Tyler, 30 Nov 2026: "Selecting a text does not make the toolbar
  appear"). A click with nothing selected shows no toolbar. The toolbar keeps
  8px clear of the edge of the screen (`SelectionToolbar` in
  `src/components/shared/rich-text-editor.tsx`). The toolbar and the
  picture's bar go away when the cursor leaves the block, and stay while
  Link's box is open (`useLeftEditor`, same file).
- **A block's options** open only from the cog in its bar, beside the drag
  handle, copy and bin (Tyler: "only clicking it opens the dropdown"). The box
  is as tall as the options, up to 70% of the screen and never past its edge.
  It opens on the side of the click with room for it. Options taller than the box
  scroll inside it, under its fixed heading. Pressing a block picks
  it; pressing anywhere outside the email's blocks lets it go.
- **A Button block's Appearance** has three colours. Background paints the
  strip the button sits on, edge to edge, the same as a Rich text block's
  Background, and is white unless changed. Button colour and Text colour are
  the button itself. Buttons saved before Background existed read as white,
  which is how they already looked in the inbox.
- **Colour fields** offer the swatches, "Any other colour", and a box for a
  colour code (#1a73e8, or #18e for short) that takes effect on Enter or on
  leaving it. A code that isn't one is marked red and said. A Button's colour
  also offers "Brand colour", the site's own (`ColorField` in
  `src/components/broadcasts/inspector-fields.tsx`).
- **A Header's logo, "Set the height too"** sets the height that keeps the
  logo's own shape at the width chosen, read from the picture itself, not the
  width copied into the height.
- **Image in a Rich text block's options** opens the media library, pictures
  only, the same window "/" opens. With a picture selected it replaces that
  one (Tyler, 30 Nov 2026: "it should allow media picker"; `ImageButton` in
  `src/components/shared/rich-text-editor.tsx`).
- **Spacing:** the email sits 24px from the panel's top and sides alike.
- **Block lists** show each block's icon beside its name, from one map
  (`src/lib/broadcasts/block-icons.ts`). The Header's icon is a page with
  its top band marked, the Footer's twin, so only the Image row shows a
  picture (Tyler, 30 Nov 2026: "the header icon is also an image").
- **Details**, over the email, has the From name, who it goes to, and Template,
  which switches the blocks. The subject and the preview line are the email's own
  first two lines, typed there. There is no Name: the subject is the name. Who it
  goes to is picked on the way out, in Review and send, and the "i" says so.
  Where the send has got to sits between Details and the email (Send states
  below).
- **Once it is sending or sent**, the From name can't be clicked and
  Template is gone, because what went out can't change. The server refuses every change once it is sending or sent, the
  subject and so the name included (`updateWorkspaceBroadcast` in
  `src/server/email/broadcasts.ts`). Its blocks have no pointer, no outline
  and no name badge, and pressing one does nothing. The empty-email hint
  ("Right-click the email, or press Add a block.") shows only while it can be
  changed.
- **Template** swaps the blocks for a template's, by its name. It
  says why it can't be used yet: "Reading your templates." while the list
  loads, or "No templates yet. Save a broadcast as a template first." When
  the email already has blocks, picking one asks first: "Replace this
  email?", with Replace it.
- **Details** says its status, when a scheduled one goes out, and how far a
  sending one has got.
- **The footer** has Review and send, which saves what is typed and then opens
  the last check (who, how many, when, a test). Review and send is always a button
  and has no eye in the ⋮, so nobody can hide it. The ⋮ has Send a test, Save as a
  template, Make a copy and Delete.
- **Send a test** (Tyler, 4 Dec 2026: "broadcast is missing a test send feature",
  then "The send myself a test should open a popover that i can put any email
  to test, not just whats in the setting") asks for one address in the same
  dropdown. The box starts on the signed-in admin's own address, so a test to
  yourself is one click; any address can be typed.
  Send, or Enter in the box, saves what is typed, then sends the email with
  "[TEST]" before the subject. A mistyped address is marked red and said
  ("That address doesn't look right."), and nothing goes. A good send says
  nothing more; a failure says why in a toast and the box stays open. It works
  in every state, a sent broadcast included
  (`src/components/broadcasts/send-test-view.tsx`, `sendTestEmail` in
  `src/lib/api/email/broadcasts.ts`).
- **It saves** 700ms after the last change, the same blocks list as before,
  so every newsletter written in the old editor opens and sends the same.
- **A template** opens on the right and is edited there, block by block, as
  a broadcast is (Tyler, 13 Dec 2026: "Im not able to edit the template"). It
  saves 700ms after the last change (`updateWorkspaceTemplate` in
  `src/server/email/broadcasts.ts`). Broadcasts already started from it keep
  their own copy. A template has no subject, so its subject card is drawn and
  can't be typed in (`subjectReadOnly` on `EmailPage`).
  - **Details** has its Name and when it last changed.
  - **Its footer** has New broadcast from it. That saves what is typed, moves the
    list to All, and opens New broadcast with this template picked, to type the
    subject. The ⋮ adds Send a test, Make default (or Stop being the default) and
    Delete. Send a test sends the template with "[TEST]" and its name as the
    subject (`sendTestTemplate` in `src/server/email/broadcast-send.ts`). A
    template row's right-click has New broadcast from it, Make default, Mass
    select and Delete.
  - **Two templates can't share a name**, case ignored: New broadcast lists
    them by name. Save as a template, New template and the Name row all say
    "Another template already has that name. Pick another one."
  - **The default** has a Default label after its name in the Templates
    list, at every width. Deleting it says that new broadcasts start from the
    starter blocks until another template is the default.
  - **New template** is the header's button while the view is Templates. It
    asks for a name and opens the template on the starter blocks. A search
    that finds no template has Clear filters, as the broadcast list does.
- **The list** is "broadcast" throughout (Tyler, 13 Dec 2026, picked "Say
  broadcast everywhere"): the header's ⋮ is "More for broadcasts", and the
  column that says how far a send got is Progress, not Sent. The pace
  settings in the left panel keep their own name. Each view is in the order of the date it shows: Drafts by last
  change, Scheduled soonest first, Sent newest first, All by sent, then
  scheduled, then last change (`broadcastOrder` in
  `src/server/email/broadcasts.ts`). The list opens on 200 rows; Load more
  brings 200 more.

## Review and send

This dropdown is the last step before real inboxes, and these rules hold in it
(`src/components/broadcasts/send-broadcast-dialog.tsx`):

- **Only the footer button sends.** Enter in "Your address" sends the test
  copy, the same as the Send test button beside it. Enter in any other box
  (Tags, Send at, the pace fields) does nothing. A browser would otherwise treat
  Enter in a box as pressing "Send it now".
- **Nothing goes out without a count.** While it is counting the
  audience it says "Counting…". A count that fails says "We could not count who
  gets this." with Try again. Pressing "Send it now" or "Schedule it" before a
  number has arrived sends nothing and says "Wait for the count, or press Try
  again." The buttons stay pressable, because a greyed-out button gives no
  reason.
- **Send test is pressable until a send starts.** A mistyped address is
  marked red and said there, not as a failed save. "Schedule it" with
  no day picked says "Pick a day and time to send it first."
- **Who and the pace save themselves.** Tyler, 4 Dec 2026: "the modal should
  automatically saved". A change to the audience, the tags, the segment or
  the pace saves 1.2 seconds after the last edit, and Close saves one still
  waiting, so it never asks about throwing changes away. Its footer
  button reads Close, not Cancel. A half-chosen audience (Only certain tags
  with an empty box, a deleted segment) and pace fields that contradict each
  other are not saved.
- **Timing and "Send at" are not kept.** Storing them is scheduling the send,
  which only the "Schedule it" button does. Closing it drops a changed
  time, and a scheduled newsletter keeps the time it already had.
- **A button with no address is named before Send.** The "What goes out" card
  says, in red, which button has a blank address or one that does not start
  with https://, by the words on it: `The "Shop now" button has no usable
  address.` Pressing Send says the same and sends nothing. It and the
  send both read `buttonsWithoutLink` in `src/lib/broadcasts/blocks.ts`, so
  they always agree.
- **Every card folds.** Tyler, 4 Dec 2026: "make all cards foldable". What
  goes out, Who gets it, Send yourself one first, When and How fast it goes
  out are the shell's folding card (`CollapsibleSettingsCard`). Pressing a
  title folds it, and this browser remembers each one. The button warning is
  the What goes out card's note, so it still shows while that card is folded.
- **The middle scrolls and the footer stays.** The `<form>` round the body and
  footer carries `flex min-h-0 flex-1 flex-col`. Without it the box ran
  off the bottom of a short screen and took Close and Send with it.
- **Pace fields that contradict each other are marked** red once a send is
  refused for them, and the mark goes when they agree again.

## How fast newsletters go out

The pace every new newsletter starts from is in the CRM's left header ⋮,
Emails tab, under the addresses mail arrives at (Tyler, 23 Nov 2026: "move
the drip sending settings to the 3 dot dropdown"). It was a card in
Settings → Email, which no longer has it. It is in the Emails tab rather than
a tab of its own because a fourth tab does not fit the menu.

- **The fields:** batches on or off, "People per batch, fewest" and "People
  per batch, most", "Minutes between batches, fewest" and "Minutes between
  batches, most" (each named in full, so a screen reader and a narrow menu
  both say which "most" it is), the bounce limit out of 100,
  weekends off, and up to two stretches of sending hours with a timezone.
  They are the same fields as the pace in Review and send
  (`src/components/shared/drip-settings-fields.tsx`), which still changes one
  newsletter on its own.
- **Saving:** 1.2s after typing stops, at once when focus leaves the fields,
  and once more if the menu shuts with a change still waiting
  (`src/components/broadcasts/newsletter-pace-settings.tsx`). Settings that
  contradict each other, such as a fewest above the most, are not saved, and
  leaving the fields says why and marks the two fields red.
- **The pairs stack when narrow.** The fields size to their own space, not the
  window's, so in the menu each field is on its own line and in Review and
  send they sit in pairs.

The old addresses `/admin/newsletter` and `/admin/newsletter/<id>` forward
into the Broadcasts tab, the second with that newsletter open.

The message sheet stays white in light and dark themes because it previews the
email a recipient gets. The move, copy, remove, and add-block controls are app
controls, so they use the active app theme and the shared button and tooltip
components even while they float over that sheet.

Ticked newsletters clear when the search, sort, page, or rows-per-page changes.
The bulk delete count therefore refers only to rows that remained on screen
after they were selected.

The audience can be a contact segment rather than a copied list. The server
takes the audience snapshot needed for the send, then creates delivery records.
That keeps a changing segment from quietly changing work that has already
started.

Each batch asks the database only for people this newsletter has not reached
yet, oldest first, and stops at the batch size. It used to read the whole
audience and every delivery so far on every batch of 50. Measured on one test
send to 1,001 contacts (21 batches), the rows read went from 53,711 to 23,253.
About 21,000 of what is left is the contact sync before each batch, which still
runs and still reads every contact, on purpose.
The total recipients figure is the largest of the stored total, the live
audience count and the deliveries already made, so somebody who was mailed and
then opted out still counts.

## Send states

A broadcast moves through these states:

- Draft, scheduled, and paused messages remain editable.
- Pausing stops new deliveries. Resume, beside the subject in the send
  summary above the email, lets the
  background pass continue. A Pause or Resume refused by the server says the
  right reason: the error list matches the longest code first, so
  `NOT_SENDING` is never read as `SENDING` (`createErrorMessage` in
  `src/lib/api/error-message.ts`).
- Sending and sent messages are no longer editable.

Once a newsletter has started going out (sending, paused or sent), a send
summary sits above its email in the right panel, at the email's width, and
scrolls with it (Tyler, 10 Dec 2026: "Take the sending tab out and just put
that whole Ui and replace the sending summary in the right panel"). It was a
Sending tab in the newsletter's ⋮ before that. A draft or scheduled newsletter
shows only its Details and its email. The summary follows Tyler's design of 10 Dec 2026
(`workspace/docs/assets/pasted-image-1796916388091960000.png`), top to bottom
(`src/components/broadcasts/broadcast-status-panel.tsx`, drawn through
`above` on `EmailPage` and `BroadcastCanvas`; its tiles, bars and Recent
sends are in `send-summary-parts.tsx` beside it, shared with a sequence
email's summary, [Sequences](sequences.md)):

- The subject (the name when there is none yet), and under it a dot with the
  state and who it goes to: the segment's name ("Sending · VIP"), the tags, or
  "Everyone subscribed". The dot is green while sending or sent, red when
  paused.
- Pause or Resume is a square icon button beside the subject. It shows only while the newsletter is sending or paused.
- "6,959 of 15,060 sent", then one line saying when: "Next batch Dec 7,
  8:00 AM" while sending, "Finished" once sent. A paused send shows no line,
  because no batch is coming, and neither does a send whose batch is going
  out right now. The next batch carries no year,
  here and in the newsletter list, because it is days away at most.
- Everything in the summary is a size smaller than the rest of the panel
  (Tyler, 10 Dec 2026: "reduce the fonts in the sending tab").
- The bar, then four tiles: Failed, Remaining, Total and Batch (how many
  batches have gone). Each tile is as wide as its words, so "Remaining" and
  "15,060" fit the menu whole.
- Open, Click and Bounce, each a bar with its count and the share of the
  emails that went: "Open 2,871 41%" means 41 of every 100 sent were opened
  (Tyler, 10 Dec 2026: "We dont have stats summary for opens and clicked").
  The bars are drawn as the sequence Statistics card draws them, and the
  counts mean the same: the first open or click Resend reported
  (`broadcastDeliveryStats` in `src/server/email/deliveries.ts`). An open is a
  hidden image, so a mail client that blocks pictures counts a read email as
  unopened. The numbers are read again whenever the list is. Unsubscribes are
  not shown: a newsletter's email does not record who unsubscribed from it.
- Recent sends, newest first. Each row shows the address and the time it
  went. The rows sit under a heading for each day, on the left, with how many
  went that whole day, not only the rows loaded so far: "DEC 9 · 5,754 SENT"
  (Tyler, 10 Dec 2026: "The dates should be to the left ... and show how many
  it sent on that date"). The day is the viewer's own, split at their
  midnight, so the count and the heading always agree. A failed row keeps its time
  and puts the reason, whole and in red, on a line under the address.

The summary has no scroll box of its own; the email's scroll area scrolls it.
Its numbers move as the panel reads the send again: every 5 seconds, or every
30 while it waits more than a minute for the next batch. It fits any panel
width: in the narrowest panel the four tiles stack, the Open, Click and Bounce
counts hide and only their shares show, and long addresses end in "...".


Delivery records keep provider states such as:

- Delivered.
- Bounced.
- Complained.
- Failed.

A provider accepting a message does not mean the recipient read it.
Long delivery lists use the shared Load more button. A second click while the
next page is loading does not start another request. While a newsletter is
sending, the summary reads its newest page after every batch and puts it on top;
rows already brought in with Load more stay (`mergeNewestPage` in
`src/lib/broadcasts/delivery-list.ts`). When more went out since the last
read than one page holds, the list starts again from the newest page, so no
address is skipped in between. Load more leaves out rows a new batch pushed
back onto its page, so none shows twice.

## Templates and unsubscribe

Templates save reusable broadcast content without creating a send. A broadcast
copies its template content, so later template edits do not rewrite the message.

Contact mail contains a signed unsubscribe link. The public unsubscribe route
checks that signature before changing the contact. A person can unsubscribe
without signing in, but cannot use the link to change somebody else's address.

- **Opening the link only asks.** The page says "Unsubscribe from
  <name>?" with one Unsubscribe button. Email scanners open every link in a
  message before anybody reads it, and a page that unsubscribed on opening
  took people off lists they never left. <name> is the workspace's name, or
  the app's, the one the emails go out under.
- **The inbox's own Unsubscribe** (Gmail's and Outlook's button by the
  sender, the `List-Unsubscribe-Post` one-click) still unsubscribes at once.
- **After unsubscribing** the page says "You are off the <name> list" with
  Subscribe again, which puts them back and takes the unsubscribe off the
  email it was counted on. An address that bounced or complained is not put
  back. An account's link works the same way, with "Turn them off" and "Turn
  them back on".
- The page works with no JavaScript (each button is a plain form posting to
  the same signed link), is marked English, and asks search engines not to
  list it (`handleUnsubscribeRequest` in `src/server/email/unsubscribe.ts`).

Scheduled sends and unfinished deliveries run through the shared background
pass. See [Background work](../operations/background-work.md) for that process.

## An app's own emails

An app can keep emails of its own beside the CRM's and send them with the same
sender. Directory's Newsletters are the first (Tyler, 30 Dec 2026: "Shared
underneath", then "Only in Newsletters" when asked where they show).

- **`app_area` says whose an email is.** It is a column on `broadcasts` and on
  `broadcast_templates`. Empty is the CRM's own. Directory writes
  "newsletters".
- **The CRM leaves an app's emails out** of Broadcasts, its counts, its search
  and its Templates view. Each area has its own default template, and two
  templates can share a name when they are in different areas.
- **Nothing else looks at it.** Review and send, the sender, the send summary,
  opens, clicks, bounces and the unsubscribe link treat every broadcast alike.
  Make a copy keeps the area.
- **The app makes them with the CRM's own functions:** `createWorkspaceBroadcast`,
  `createWorkspaceTemplate` and `listWorkspaceTemplates` take the area. On
  screen it uses `EmailPage`, `useOpenBroadcast`
  (`src/components/crm/use-open-broadcast.ts`), `SendBroadcastDialog` and
  `SaveTemplateView`, all of which the CRM uses too.
- **An app can add email blocks,** with `email.blockKinds` and `email.blocks`
  in [app options](../../../../../docs/shell/shell-and-apps.md#app-options).
  Its entries come first in every list that adds a block, under the app's own
  headings, and the six come after them under "Email blocks". The CRM offers
  only the six. In the right-click and + lists every heading but the first has
  12px of room above it, so the sections stand apart (Tyler, 31 Dec 2026: "add
  spacing here to seperate the sections"; `EmailBlockItems`).
- **An app's block is stored as one shape:** the kind "app", the app's key and
  its content. The app checks the content on its way in. A block whose app no
  longer has its kind stays in storage, says so in the editor, can be removed
  there, and never reaches an inbox.

## The email in the CRM follows the theme

In the CRM's right panel the email sits on a faint grey of the theme's own.
In dark mode its white grounds and dark words give way to the theme's, so it
reads as part of the dashboard (Tyler, 7 Nov 2026: "this is not theme
sensative"). What is sent is unchanged: a reader still gets the white email.
The space round the email is the panel's own colour, the same grey as the
list beside it, never the page's near black (Tyler, 7 Nov 2026: "why is this
bg black").
