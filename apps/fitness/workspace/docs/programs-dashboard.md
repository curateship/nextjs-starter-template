# The Programs dashboard

Everything in Fitness starts at `/programs`. Since 1 Jan 2027 it is one dashboard with four rows on the left (pick 21): Overview, Programs, Exercises, and Clients for a coach. Exercises had its own row in the app's menu until then. That row is taken out of each saved menu once, and `/exercises` links still open the right list.

The left panel is a page of your own, with a cover and "/" blocks, and its ⋮ holds Fitness's settings (`app-settings.md`).

## Words

- **A program** is what a person makes and names, like a project: "Summer strength". Each one is one week of training, Monday to Sunday.
- **A routine** is the program's type: Strength training or Calisthenics. Running and Mobility show as "Coming soon".

## Overview

- **Needs you** comes first: an unfinished workout, a coach's request and the weekly check-in, each with a line and a button.
- **Widgets:** today's workout with Start, this week, the streak, the newest records, bodyweight, and the last four weeks over all programs. Today and this week come from the active program. A coach also sees clients who missed a workout.
- Each number opens the list it counts.

## The Programs list

- **Tabs:** Programs, Needs you, Check-ins and Bin.
- **Needs you:** a click opens one on the right. Details says its type and what it is about, then the same line. Accept, Decline and Send your check-in are always buttons in the footer, with no eye to hide them.
- **Order:** the active program first, then the rest. Archived ones show when Status in Filter asks for them, and a line says how many are hidden. Filter also finds the shared ones, which have a link icon after the name.
- **One click** opens the program on the right: status, next workout, this week, and its week from Monday to Sunday, where a day unfolds its exercises. **A double click,** or Open, goes to the program itself (`program-dashboard.md`).
- **The buttons under it** are the program's own ⋮: Make it active, Pause, Picture, Share, Copy to clients, Archive and Delete. A right-click on the row has the same.
- **Delete** moves it to the Bin without asking (`the-bin.md`). Its workouts stay in History and records.
- **A client's programs** are the same list, at `/programs?person=<client>`, with a line saying whose they are.

## New program

New program opens one window, which Tyler kept as a window.

- **Program:** its name, its routine type, and how many weeks it runs, empty for no end (`program-length.md`).
- **Starting data, equipment and best exercises:** optional. They start from your last program's answers (pick 35). A coach making one for a client gets the client's answers, never their own. A card with answers in it starts folded, with a short summary.
- **Best exercises** is not there for Calisthenics, whose moves count no weight. 100 kg for 5 shows as about 116.7 kg once.
- Create program saves everything at once and opens the program. Closing a window with typing in it asks first.

## The sample

An account with no programs is offered a sample program. It can't be made active, sends no reminders and isn't in the calendar feed.

## The person's clock

The calendar, "today" and reminders run on each person's own time zone, which only their browser knows. This dashboard sends it once when it differs from what the server holds. Nobody types it.

## Code

- Route `src/routes/_authenticated/programs.tsx`, the address in `src/lib/fitness/programs-search.ts`.
- The dashboard, its lists and its widgets: `src/components/fitness/programs/`.
- The data: `src/server/fitness/programs-dashboard.ts`.
