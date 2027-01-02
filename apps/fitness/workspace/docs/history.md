# History

A tab of each program, `/programs/<program>?view=history`: the workouts logged in that program, newest first, by week and then by month.

## A workout's card

- The name, the day, the sets done, the exercises, the total lifted and the minutes. An unfinished one says so.
- **A trophy** when it broke a record, and **a note icon** when a coach left one. A coach only sees their own notes. Records are worked out from the sets each time, so they stay right after a set is changed.
- A workout with nothing ticked is never listed.

## On the right

- **Details** has up to three tabs. General has the day, minutes, sets done, total lifted, how hard it was and the workout's note. Records lists what it broke, and is left out when it broke none. Exercises has each exercise with its sets.
- **Coach notes** is a block of its own under Details, since the coach writes there (`coach-notes.md`).
- **Change a past set:** click "60 kg × 5", type, Enter. Records and charts follow. Next time's weights never move.
- **Open** logs or changes it in the middle. **Do this again** starts a new one with the same exercises and last time's weights.
- **Delete** moves it to the program's Bin for 30 days, without asking. A calendar day it was on goes back to planned (`the-bin.md`).
- A coach opens and reads it, and can't change or delete it.

## Search, Filter, Views and Select

- **Search** finds every word typed in the workout's name, its exercises or its note.
- **Filter:** Workout, Status, Exercise, Coach's note, and Group by week, by month or not at all.
- **They stay** when you open another tab and come back (pick 78).
- **Save as view,** in Filter, keeps them under a name. Each person has their own, at most 30 on a program. A view that names an exercise no longer here opens without it and says so.
- **Select** ticks several, and Delete moves them to the Bin.

Everything is in the address, so a link opens the same list. Views are in `fitness_saved_views`.

## Elsewhere

- **The last four weeks** moved to Overview on the Programs dashboard (pick 95), over all programs.
- **A workout that isn't on the week** is "Log an extra workout" in + Add, or a click on a date in the Calendar.
- **No import.** The first version read Strong and Hevy files. Tyler took it out on 18 Oct 2026. Workouts imported before then stay and count.

Code: `src/components/fitness/history/`, `src/lib/fitness/history-filters.ts`, `src/server/fitness/workouts.ts`.
