# Newsletters and broadcasts

A newsletter is a saved broadcast sent to contacts. Since 7 Nov 2026 it lives
in the CRM's Broadcasts tab and is written on the CRM's right panel, never on
a page of its own (Tyler: "consolidate this into the CRM dashboard too and
not linked it outside"; his answer that day: the editor is "a '/' page in the
right panel. Each block's settings are in its own ⋮. Subject, audience,
schedule and test send are in the broadcast's ⋮. The send state and the
counts are in the footer").

## The Broadcasts tab

The section's header has two tabs, Broadcasts and Sequences (Tyler, 16 Nov
2026). This file is about the first. A sequence, a set of emails sent days
apart that an automation starts for a person, is in [Sequences](sequences.md).

- **The view dropdown:** Drafts, Scheduled, Sent and Templates, each with a
  count. Sent
  holds a send still going or paused too, and the row says which
  (`BROADCAST_STATUS_GROUPS` in `src/server/email/broadcasts.ts`).
- **New newsletter** asks for a name only you see, then opens the newsletter
  on the right. The list is read again before it opens, so the new row is
  there at once; deleting reads the list before letting go, likewise.
- **The table:** Newsletter, Subject, Status, Sent, and when it changed,
  goes or went, laid out as Project's tables are.
- **A row's right-click** has Mass select, Make a copy and Delete. Mass
  select deletes several at once.

## Writing one, on the right

`BroadcastRecord` in `src/components/crm/broadcast-records.tsx`:

- **The email** is drawn as it will arrive (`EmailPage` in
  `src/components/crm/email-page.tsx`, built on `BroadcastCanvas`). It draws
  at the panel's width, up to the 600px it is sent at, the way the old
  editor's Mobile view did. Drag the panel wider to see it wider. The panel
  stays white and the email is a faint grey box on it (Tyler, 7 Nov 2026:
  "its supposed to be faint light gray").
- **"/" blocks:** a right-click on the email opens the five email blocks
  (Header, Rich text, Button, Divider, Footer) at the pointer, and the one
  picked goes under the block clicked. The + between blocks does the same.
- **Typing "/" in a Rich text block** opens the list at the cursor (Tyler,
  30 Nov 2026: 'typing "/" does not bring up the editor blocks to add things
  like image or links block'). It is the list a page's "/" opens, under the
  heading Email blocks: Image, then the five email blocks. The "/" has to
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
  - **A pressed picture** gets a ring and a bar over it with Replace and
    Remove (Tyler, 30 Nov 2026: "I cant click on the image to remove it or
    replace it"). Replace opens the media library and swaps the picture where
    it stands. Remove takes it out, as Backspace does (`ImageBar` in
    `src/components/shared/rich-text-editor.tsx`).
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
  is as tall as the options, up to 70% of the screen. Options taller than that
  scroll inside the box, under its fixed heading. Pressing a block picks
  it; pressing anywhere outside the email's blocks lets it go.
- **A Button block's Appearance** has three colours. Background paints the
  strip the button sits on, edge to edge, the same as a Rich text block's
  Background, and is white unless changed. Button colour and Text colour are
  the button itself. Buttons saved before Background existed read as white,
  which is how they already looked in the inbox.
- **Spacing:** the email sits 24px from the panel's top and sides alike.
- **Block lists** show each block's icon beside its name, from one map
  (`src/lib/broadcasts/block-icons.ts`). The Header's icon is a page with
  its top band marked, the Footer's twin, so only the Image row shows a
  picture (Tyler, 30 Nov 2026: "the header icon is also an image").
- **The newsletter's ⋮:** General holds the subject, the preview line, the
  From name, the name, Start from a template, Save as a template, Make a copy
  and Delete. Audience says who it goes to; that is picked on the way out.
  Sending is where the send has got to, one line per address.
- **The footer:** the state, the counts, and Review and send, which saves
  what is typed and then opens the last check (who, how many, when, a test).
- **It saves** 700ms after the last change, the same blocks list as before,
  so every newsletter written in the old editor opens and sends the same.
- **A template** opens on the right read only, with "New newsletter from it"
  in its footer and Make default and Delete in its ⋮.

## The Review and send window

The window is the last step before real inboxes, so two rules guard it
(`src/components/broadcasts/send-broadcast-dialog.tsx`):

- **Only the footer button sends.** Enter in "Your address" sends the test
  copy, the same as the Send test button beside it. Enter in any other box
  (Tags, Send at, the pace fields) does nothing. A browser would otherwise treat
  Enter in a box as pressing "Send it now".
- **Nothing goes out without a count.** While the window is counting the
  audience it says "Counting…". A count that fails says "We could not count who
  gets this." with Try again. Pressing "Send it now" or "Schedule it" before a
  number has arrived sends nothing and says "Wait for the count, or press Try
  again." The buttons stay pressable, because a greyed-out button gives no
  reason.

## How fast newsletters go out

The pace every new newsletter starts from is in the CRM's left header ⋮,
Emails tab, under the addresses mail arrives at (Tyler, 23 Nov 2026: "move
the drip sending settings to the 3 dot dropdown"). It was a card in
Settings → Email, which no longer has it. It is in the Emails tab rather than
a tab of its own because a fourth tab does not fit the 324px menu.

- **The fields:** batches on or off, people per batch (fewest and most),
  minutes between batches (fewest and most), the bounce limit out of 100,
  weekends off, and up to two stretches of sending hours with a timezone.
  They are the same fields as the pace in Review and send
  (`src/components/shared/drip-settings-fields.tsx`), which still changes one
  newsletter on its own.
- **Saving:** 1.2s after typing stops, at once when focus leaves the fields,
  and once more if the menu shuts with a change still waiting
  (`src/components/broadcasts/newsletter-pace-settings.tsx`). Settings that
  contradict each other, such as a fewest above the most, are not saved, and
  leaving the fields says why.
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
- Pausing stops new deliveries. Resuming lets the background pass continue.
- Sending and sent messages are no longer editable.

The status panel reports counts and individual delivery outcomes. Delivery
records keep provider states such as:

- Delivered.
- Bounced.
- Complained.
- Failed.

A provider accepting a message does not mean the recipient read it.
Long delivery lists use the shared Load more button. A second click while the
next page is loading does not start another request.

## Templates and unsubscribe

Templates save reusable newsletter content without creating a send. A broadcast
copies its template content, so later template edits do not rewrite the message.

Contact mail contains a signed unsubscribe link. The public unsubscribe route
checks that signature before changing the contact. A person can unsubscribe
without signing in, but cannot use the link to change somebody else's address.

Scheduled sends and unfinished deliveries run through the shared background
pass. See [Background work](../operations/background-work.md) for that process.

## The email in the CRM follows the theme

In the CRM's right panel the email sits on a faint grey of the theme's own.
In dark mode its white grounds and dark words give way to the theme's, so it
reads as part of the dashboard (Tyler, 7 Nov 2026: "this is not theme
sensative"). What is sent is unchanged: a reader still gets the white email.
The space round the email is the panel's own colour, the same grey as the
list beside it, never the page's near black (Tyler, 7 Nov 2026: "why is this
bg black").
