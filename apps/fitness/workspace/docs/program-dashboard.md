# A program's dashboard

Every program has its own three-column dashboard at `/programs/<id>`, reached from the Programs dashboard after the program is made. Tyler, 18 Oct 2026: "I create a program via modal, choose a routine, input my starting data then create. Only then I get to the 3 panel dashboard."

It matches the 3 panel design and sits on the shell's `ThreePanels`, as a trip does in Travel. A test fails when a Fitness file draws its own frame, table, ⋮ or window (`src/components/fitness/dashboards-share-their-ui.test.ts`).

## The three panels

- **Left: the program,** a page of blocks with a cover (`program-notes.md`). Under the name, its round picture, routine type and status, then a line with a button when it is archived, paused or done. This week and Notes are the first two blocks.
- **Middle: the tab.** Board and List (`the-board.md`), Day and Calendar (`the-week.md`), History, Progress and Photos. The row of tabs is the shell's `DashboardTabs`, so it is pills or underlined as Settings → Styling → Dashboard tabs says. While a workout is logged it takes the tabs' place (`workout-logger.md`). Another tab shows at once, with a loading row until its data arrives.
- **Right: what is open,** an exercise, a date, a workout, a record or a photo day. Details comes first, each line changing with a click. Facts that belong to the record are tabs of Details, three at most (Tyler, 1 Jan 2027: "Consolidate them into as one blocks with 3 tabs that make sense"): an exercise has General and Next time, and a workout has General, Records and Exercises. The tab picked last is kept in this browser. A block where somebody does something stays a block of its own under Details: Coach notes, a photo day's Photos, a program's This week, Bodyweight and Measurements. Each is the same toggle as Details, with an icon and no arrow (Tyler, 1 Jan 2027: "This should be regular toggle ui"). The live workout's cards are the one exception, drawn by Tyler on 20 Oct 2026 (`workout-logger.md`). The buttons are in the grey footer, with the ⋮ last. It is never empty and has no ×: each tab opens its first row.

A name, the program's or a workout's, changes where it stands: click, type, Enter. A coach sees "You're looking at Anna's program" on every tab.

## The middle header

The same order on every tab: tabs, "3 selected", search, Select, Filter, Views, + Add, Start workout, ⋮. A tab leaves out what it has no use for. On a phone the tabs have a row of their own. Forms and questions drop from the button that was clicked. Only New program and a photo shown large are windows.

## The program's ⋮

- **Rows:** Cover photo, Picture, Active program, Pause program, Share, Copy to clients for a coach, and Bin (`the-bin.md`).
- **Headings that fold:** Starting data, then Weight rules and Training blocks (`weight-rules-and-blocks.md`), or Step-up rules on a Calisthenics program (`calisthenics.md`), then Program length (`program-length.md`).
- **The foot:** Lock blocks, Archive, and Delete program, which moves it to the Bin without asking.

Each change saves itself. Pictures come from the person's own uploads. The server refuses any other address.

## Opening on arrival

- At its bare address it goes back to the tab, day and open item it had last time on this program, in this browser. An address that says something, such as a notice's link, wins. With nothing to go back to it opens the Board on today.
- A remembered item that has gone gives way to the first row. A workout being logged is never put back.
- Coming back to the browser tab reads the program again, but not while you type, drag or save.
- A program that is missing or in the Bin says so, with Back to Programs.

The panels resize by dragging the lines between them, and the widths are remembered in this browser (`fitness-program-horizontal`). A side panel shuts when dragged closed or double-clicked on blank space, and a tab on the edge brings it back. Below 1280px wide one panel shows at a time, with a pill for each.

## The address

Everything that decides what shows is in the address (`src/lib/fitness/program-search.ts`), so a link, a bell notice or a reload opens the same thing:

- `view`: the tab. Unset is the Board, or Day when the address names a weekday, as links made before the Board do.
- `day`: the weekday the Day view shows, 0 is Sunday. Unset is today's weekday.
- `open`: what the right panel shows. Before 20 Oct 2026 this was `pick`. Migration `0100_fitness_saved_views.sql` moved the record notices already sent over to `open`.
- `workout`: a workout being logged, which takes over the middle panel.
- `at`: the exercise open on the right of that workout, "pos-2". It is kept apart from `open` and never remembered, so coming back to a program never asks for "pos-2" as a date or a workout. Opening or closing a workout empties it.
- `compare`: two photo days side by side.
- `new`: "photo-day" opens New photo day on Photos, for the photo day reminder's link. Closing it takes it out.
- The Board's and the List's search and Filter (`src/lib/fitness/board.ts`), and History's search, filters and grouping (`history-filters.ts`). Each tab gets its own back when you return to it.

Picking a weekday or an item never reloads the page. Changing the view or opening a workout does, and each view loads only its own data (`src/lib/fitness/program-page.ts`).

## Changing the week, and dates outside it

The rules the server keeps (`src/server/fitness/board.ts`, `calendar.ts`, `workouts.ts`). Each change happens whole or not at all, and the coming dates are laid out once at the end. A workout that is open or finished never changes with the week.

- **An exercise moved to another day** stays the same row, so its numbers, its missed-session count and its link to logged sets go with it. A superset moves together. On a rest day it makes a workout named after the exercise's body part.
- **Two days that swap** trade weekdays and keep what is in them.
- **A day copied to other days** replaces what those days held. An exercise copied to several days skips a day that already has it.
- **Ideas** holds exercises that are on no day, with their numbers. They never reach a workout, the calendar or the shared page.
- **Changing reps on several at once** leaves a hold's seconds alone, and widens a Calisthenics move's rep range when the new number is outside it.
- **An extra on one date** stays when the week, a template or the program's length changes. A pause takes it off, as it does every planned date. It is refused on a taken, past or paused date, and after the last day.
- **A forgotten workout logged on a past date** counts for records, charts and the streak, and never changes next time's weights.
- **Mark the day done** logs every set as planned and runs the weight rules. It refuses a day that is already done or a workout that is open, so it never ticks sets over somebody's own.
- **A set changed after finishing** moves records and charts, and never next time's weights.

## How numbers, dates and states read

One file holds each, and no dashboard writes its own (1 Jan 2027).

- **A set** is "33 kg × 4". On a bodyweight exercise it is "Bodyweight × 12" or "+10 kg × 12", and a Calisthenics move is "10 reps" or "30 seconds". A rest is "1:30". Nothing is "None" (`src/lib/fitness/words.ts`).
- **A date** names its year when it isn't this year: "Sun, Oct 18, 2026" (`dates.ts`).
- **A total** has commas, "12,345 kg". A box you type in has none (`weights.ts`).
- **A height or measurement** is in centimetres, or feet and inches for someone who uses pounds: 5′ 8″ and 32.1 in. Every one is stored in centimetres (`lengths.ts`).
- **A number box** takes typing, − and +, and the up and down keys. It saves on leaving it or on Enter. A wrong number is marked and never saved, and opening a box and leaving it changes nothing (`components/fitness/number-box.tsx`).
- **A state** is one dot and a word, and orange is only for what needs a look (`state-words.tsx`).
- **A body part** has one small coloured figure (`body-part-icon.tsx`).
- **No match** says what was searched, with Clear filters.
- **A delete question** names the thing: "Delete Push?", and its button says "Delete workout".

## Who sees what

The owner sees and changes everything. A coach the owner said yes to can open the program and change its week, starting data, rules and pictures, but can't start, log or change a workout, and doesn't see Share, New weigh-in or New photo day. A coach's saved History views are their own. Anyone else gets "That program doesn't exist or you can't see it."

## Code

- Route: `src/routes/_authenticated/programs_.$programId.tsx`. Its data: `src/lib/fitness/program-page.ts`.
- The frame: `src/components/fitness/dashboard/program-dashboard.tsx`, with each tab's rows in `view-rows.ts`.
- The left panel and its ⋮: `program/program-left.tsx` and `program/program-menu.tsx`.
