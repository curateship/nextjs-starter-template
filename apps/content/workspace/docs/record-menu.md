# The record ⋮

Every ⋮ (three dots) on a record in Content is drawn one way, the way a
video's ⋮ is (`draft-panel.md`, "The ⋮").

**Tyler's words, 3 Dec 2026:**

- Of the video's ⋮: "remove these borders and there's an extra spacing in
  the bottom below delete".
- "do a scan of the app and make sure all the 3 dot dropdown share this ui".
- Of the account's ⋮, which still had a line above Retire and room under
  it: "other 3 dot dropdown still has the old broken ui".

## The look

- **Tabs** along the top, General first, as the shell's `TabbedMenu` draws
  them.
- **The record's group:** a small grey heading naming the record (Video,
  Account, Channel, Research, Thumbnail), then its rows in one light grey
  box. Each row has its label on the left, what it holds on the right and
  an arrow. A row picks from a list at one press (`PickMenuRow`), opens a
  small box with its own field (`TextPickRow`, `PickRow`), or opens a
  window. Each saves itself.
- **A sentence a row needs** sits in small grey words under the group, such
  as what the Instagram tally's Daily check reads.
- **The actions** follow as plain rows with an icon, 13px words, Delete or
  Retire last in red.
- **No lines** anywhere between the parts.
- **Spacing:** the group sits 12px under the tabs and 12px in from the
  sides, 8px separates the group from the actions, and the last row ends
  4px above the menu's foot.
- **Other tabs** keep their own content, such as an account's Setup and
  History, or a video's Languages, starting 12px under the tabs and 12px in
  from the sides as General does, so nothing jumps when the tab changes, and
  ending 12px above the foot.

## Menus of actions alone

A ⋮ that only holds actions, with nothing to set, stays the plain dropdown
the shell's `FoldingMenu` draws, as the Admin 3 panel design says. It has no
lines either. These are:

- a flow's ⋮ (Duplicate, Delete);
- a run's ⋮ (Open the video, Stop the run);
- the Phones list's ⋮ (Select, New rack, Pause every rack, Self-test);
- a thumbnail's ⋮ on a project's Content (Open in the editor);
- the carousel editor's header ⋮, last in the header after Export (Polish
  selected text, Copies in other languages, Earlier versions). Polish was a
  sparkle button beside the ⋮, and the ⋮ sat before Preview, until 9 Dec
  2026 (Tyler: "move this into the 3 dot dropdown and move the 3 dot
  dropdown here"). On a phone (a screen under 768px) Reset slide to
  defaults leaves the header for this ⋮ too, so the carousel's name has
  room; at 390 "test" read "t…" until 5 Dec 2026. Pressed with no text
  picked, Polish says what to pick in the error toast.

The ⋮ on each video or carousel row in the editor's left list
(`video-assets/pieces-panel.tsx`) keeps its own dropdown, with its lines
removed, and its Status choices under the actions. Its button shows only
while the pointer is over the row, and the shared tabbed ⋮ (a shell file)
has no way to take that button.

While an action from an Instagram or TikTok tally's ⋮ (Find formats, Save
the top 5 to Vault) or from the Keywords ⋮ runs, a small spinner turns
beside the ⋮, since the menu shuts as the action starts. A YouTube tally's
⋮ has no spinner, because nothing in it runs long. Save and Run again sit
in the header with their own spinner, so they never turn the ⋮'s spinner
too (Tyler, 13 Dec 2026: "remove this extra loading animation").

## Which menus are which

- **Record ⋮:** the video and carousel ⋮ (`draft-menu.tsx`), an Archive
  item's, an account's, a project's, a phone's, a browser profile's, a
  proxy's, an email's, a message's, a voice's, an actor's, an extra's, a
  flow's and a run's in their right panels, each Viral screen's
  (`viral/dashboard/section-parts.tsx`), a page's (Cover photo, then Lock
  blocks as an action), a YouTube tally's, an Instagram tally's, an
  Instagram research project's, the Thumbnail editor's settings ⋮ and the
  one in Tools → Ads.
- **The Keywords header ⋮** on X, LinkedIn and Medium is tabs too: General
  (Search every keyword now, ideas, and on LinkedIn Who we sell to and
  Groups), AI spend (this month's, and day by day for two weeks) and Hidden
  (the accounts, people or writers hidden, each with Show again).
- **The ⋮ on each keyword** in the Keywords picker stays a small plain
  menu, with no lines.

## What is not covered

The 23 ⋮ menus that live in shell files (Admin, Automations, CRM,
Broadcasts, block and widget menus, the sticky header) are unchanged:
changing them inside Content would fork the shell. They wait on a shell
task.

## Code

- `src/components/content-app/record-menu.tsx`: `RecordMenuBody` (a tab's
  body and its spacing) and `RecordMenuActions` (the action rows). Every
  record ⋮ uses both.
- The rows are the shell's `PickGroup`, `PickRow`, `PickMenuRow`
  (`shared/notes/pick-rows.tsx`), `TextPickRow`
  (`dashboard-page/text-pick-row.tsx`) and `MenuAction`
  (`shared/folding-menu.tsx`).
