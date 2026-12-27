# One click shows it, two clicks go in

In Content, a list whose rows each have a dashboard of their own works the
same way everywhere: one click shows the row on the right, a double click
goes into it.

Tyler, 28 Nov 2026: "Make it so that clicking on content once opens up the
right panel and double click goes to the editor. Make this for all
dashboards that has a right panel and one level in". His answers the same
day: "Content's lists only", and of the cog (and the Projects list's eye)
that opened the right panel before: "Remove it". The task is
`workspace/tasks/Misc/misc-2.md`.

A single press on the row already open goes in too (Tyler, 29 Nov 2026,
`workspace/tasks/Misc/misc-3.md`: "If a row is already selected, clicking on
the row again load its page"). A list that opens its first row on arrival
therefore goes into that row on its first press. A double click on the open
row goes in once, on its first press, so Back is one step, and its second
press never reaches the row: it picked the row again on the page just opened,
which put the row's id in that page's address. A project's page then read the
project's own id as an Archive item and said "That archive item is not there
any more" (polish batch 10). A project's page opened at `?open=<the project's
own id>`, as such a link was left, opens its first record instead. While Select is on a press
ticks the row and never goes in (`EnterOnDoubleClick` in
`src/components/content-app/enter-on-double-click.tsx`).

This turns round, for Content alone, the rule of 14 Nov 2026 in the repo's
UI standard ("A row press goes to the record's own dashboard; the cog opens
the right panel"). Admin → Pages, the CRM and the other apps keep that rule,
since they are the shell's.

## Which lists

| List | One click | Double click |
| --- | --- | --- |
| A project's Content: a draft card, or a draft's row in the List look | The draft on the right, its card marked open | Its editor, on the whole screen |
| The Projects dashboard's Projects | The project's summary on the right | The project's page |
| The Flow row's Flows | The flow on the right | Its canvas |
| The Flow row's Runs, and a project's Flow tab | The run on the right | Its steps |
| YT Channel Tracker's saved tallies ([tools.md](tools.md)) | The tally on the right | The tally, on its Videos tab |

An Archive item has no dashboard of its own, so one click shows it on the
right and that is all, as before.

## How it behaves

- **The cog and the eye are gone** from these rows. Their other buttons stay:
  a flow's copy button and every bin.
- **The right panel always has the way in**, for a phone, where there is no
  double click, and for a keyboard: Open project, Edit flow, Open the run,
  and Open in the editor.
- **A double click on a row's own buttons or boxes does nothing more** than
  the button does: a bin, a tick box or a switch on the row is never a way in.
- **The first click of a double click** has already shown the row on the
  right; the row waits for its bar to grow, sees the page has moved on, and
  does nothing more. Holding still for the second click never selects the
  name's words.
- **A list that appears between the two presses takes neither** the second
  press nor the double click, since it never heard the first. YT Channel
  Tracker's Projects table goes into a project on its open row's first
  press, and the project's channels draw under the pointer: the second press
  used to open the channel there (`enter-on-double-click.tsx`).
- **With the right panel shut, a click shows it first** (Tyler, 27 Dec 2026:
  "if the right panel is collapsed and I click on the middle table item then
  the right panel should open up and not stay hidden"). A click on the row or
  card already picked opens the panel, and the next click goes in. The Map's
  walks do the same, from a walk's line or its name. A double click still goes
  straight in, to the row or card its first click landed on: the panel opening
  moves the others, and another one can be under the second click.
- **A draft picked with one click is in the address**, `?draft=<id>`, so a
  reload or Back shows it again. Pressing an Archive item, or another kind
  or status in the header, lets it go. With no draft picked and no item
  open, the right panel shows the first draft, as before, so it is never
  empty.

## How it is built

The rows are the shell's `CrmTableRow`, which knows one press only, and a
shell file is never edited from an app. So each of these lists is wrapped in
Content's `EnterOnDoubleClick`
(`src/components/content-app/enter-on-double-click.tsx`), and each row
carries a small mark naming it (`rowMark(id)`). A double click anywhere on a
row but its own controls goes in. The cards of Content's grid are Content's
own, so the box around them takes their double click
(`EnterCardsOnDoubleClick`, in the same file), with each card's `onEnter` as
the way in: drafts (`DraftCard`), and projects and flows (`RecordCard`).

The grid's draft cards and the Map's walks follow the rows' second press
too: a click on the card or walk already picked opens its editor (Tyler,
8 Dec 2026, on the Content tab: "clicking on a item thats alreacy selected
should open the link"). Until then only the List did. A card leaves the
second click of a double click to the double click, and a double click on
the card already picked goes in once, on its first click. Archive items, in
any look, have no page of their own to go into, so a second click leaves
them as they are.
