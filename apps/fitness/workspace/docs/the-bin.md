# The Bin

A deleted program, workout, photo day or note waits 30 days in a Bin before it goes for good (Tyler, 1 Jan 2027, pick 22 of the Program dashboard task). Until then it can be put back.

Delete never asks for these four, since they can come back. Only Delete for good asks.

## Where it is

- **Programs:** the Bin tab of the Programs list (`/programs?section=programs&show=bin`). Each says the day it goes for good, with Put back and Delete for good.
- **Workouts, photo days and notes:** Bin in the program's left ⋮. Each row says "Goes for good Sun, Jan 31". With two or more, Put all back returns the lot.
- **The address of a binned program** says "This program is in the Bin. Put it back to open it.", with Put back, for the person and their coach. Anyone else is told it doesn't exist.

## What each one does

- **A program** stops being the active one. Its reminders, calendar feed and shared page stop with it. Its workouts stay in History and records. Put back brings it back as it was, and never makes it active again.
- **A workout** leaves History, records, charts, the weekly goal and the coach's figures. Its calendar date goes back to planned. A date that was only there because the workout was logged on it goes too, so it never reads as missed.
  - Put back links it to the date it was planned for, which is not always the day it was done, when that date is still planned for it, or is empty.
  - When another workout is on that date, it comes back without a date. It still shows in History.
- **A photo day** leaves Photos and the measurements chart. Its photos stay in storage and can't be opened. Put back onto a date that has a new one, both stay.
- **A note** leaves the program's notes.

## Who can

- The person whose things they are can bin, put back and delete all four.
- A coach can bin and put back a client's program, and never delete it for good: the client's own notes would go with it. They see a client's binned workouts, and the photo days only while the client lets them see photos, and can't change either. They never see notes.
- Anyone else is told it doesn't exist.

Doing several at once does each on its own, so one that is refused stays and is counted, and the rest still go through.

## After 30 days

An hourly job deletes what has waited 30 days. Photo files are removed from storage only then, or with Delete for good. The files go before the row does, so a photo day whose files can't be removed stays for the next try.

A workout left with nothing ticked is still thrown away at once, not binned (Tyler's rule, 18 Oct 2026). The server decides: with a set ticked there, such as on another phone, the workout stays open.

An exercise of your own can't be deleted while a binned workout has sets of it, because the workout can still come back.

## Code

- The screens: `src/components/fitness/programs/bin-section.tsx` and `program/program-bin.tsx`. Every Delete goes through `move-to-bin.ts`.
- The rule that leaves binned rows out: `src/server/fitness/kept.ts`. Every reader uses it.
- Binning, putting back and deleting: `src/server/fitness/bin.ts`, with notes in `program-notes.ts`.
- The 30 days and the "Goes for good" line: `src/lib/fitness/bin.ts`. The job is `fitness-bin` in `src/app/server-options.ts`.
- Columns: `drizzle/0130_fitness_board_bin_and_own_units.sql`.
- Tests: `src/server/fitness/bin.test.ts`.
