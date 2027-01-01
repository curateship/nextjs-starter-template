# The Board and the List

The Board is a program's first tab: the week as columns of cards, drawn as Travel's trip board is (Tyler, 1 Jan 2027: "I want to use as much patterns from this app as possible especially the middle panel with its board design"). The List tab is the same week as one table.

Every move changes that weekday in every week. It never changes what was logged, or a workout that is open.

## The columns

- **Ideas, then Monday to Sunday.** A heading reads "Push · Mon, Jan 4". Today has a green Today chip in place of its date and sits a little higher. Days gone by are light grey. A rest day says "Rest day".
- **The bar** under a heading fills green with the sets done this week.
- **A line under it** says what is odd this week: "Moved to Thu, Jan 7", "Skipped today", "Light week", "Paused", or an extra on that date. The column itself always shows the weekday's plan. One date is moved on the Calendar.
- **Body parts** fold, "Chest, 2 exercises", in the order the Day tab uses.
- **A card** has the name, "4/4 sets", "4 × 8 at 60 kg · Rest 3:00" and "Last: 60 kg × 8". An exercise of your own shows its picture. A painful one has a mark. In a light week it also says "55 kg this week".
- **A note on a day** sits under its heading, here and on the Day tab.

Only this week is shown. Tyler passed on other weeks (pick 41).

## Ideas

Exercises to try that are on no day. The light bulb in the header shows or hides the column, and its pin keeps it in view while the days scroll. An idea keeps its sets, reps and rest when it goes to a day and back. Ideas are never in reminders, the calendar, a shared page or a workout.

## Moving things

- **Drag a card** to another day, another place or Ideas. A superset moves together.
- **Drag a day** by its heading onto another and the two swap.
- **A move the server refuses** goes back and says why.
- **Without a mouse,** the same moves are in each card's and each day's ⋮. A right-click, or a press and hold, opens the same rows.
- **Select** ticks several exercises, then sets their sets, reps or rest, or moves them. A hold is counted in seconds, so a change of reps skips it.

## A day's ⋮

Fold this day, Start workout, Mark the day done, Rename, Swap with another day, Copy to days, Skip this day, and Make it a rest day. The last one asks, since its exercises go and there is no Bin for them. Copy to days says what each ticked day loses, and takes the day's note along.

## Getting about

- It opens on today. Dragging empty space scrolls, and a double click on empty space goes back to today.
- **The corner** has Fold all days, What cards show (picture, rest, last time) and Compact cards.
- **Hide past days** is in the header's ⋮.
- **Search** finds exercises on the week, then "3 more in Exercises", which adds one to a day you pick.
- **Filter** and **Views** are in the address, and a view is saved for the program.
- **A phone** shows one day at a time, with arrows and a swipe.

## The List

A heading for each day, then a row for each exercise. Sets, reps, weight and rest change with a click in the cell. The rest of the row opens it on the right. Select, search, Filter and the day's ⋮ are the Board's.

## A coach

A coach moves and changes cards on a client's program. They can't start a workout or mark a day done.

## Code

`src/components/fitness/board/`, the rules in `src/lib/fitness/board.ts`, the server in `src/server/fitness/board.ts`.
