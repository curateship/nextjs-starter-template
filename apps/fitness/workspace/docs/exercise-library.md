# Exercise library

Exercises is a row of the Programs dashboard, at `/programs?section=exercises`. Until 1 Jan 2027 it was a dashboard of its own at `/exercises`, and links to that still open the right list and exercise.

The word on screen is exercise, never lift (Tyler, 1 Jan 2027, pick 8). Names in the code and the database kept theirs.

## Routine types

- Every exercise belongs to one routine type, such as Strength training (`fitness_exercises.routine_type`).
- The list opens on Strength training, and Routine type in Filter switches it.
- A program only offers exercises of its own type. The server refuses any other (`exerciseForRoutine`).
- Strength training and Calisthenics have built-in exercises. Calisthenics' sit in ladders, each naming its next harder version (`calisthenics.md`).

## Built-in exercises

- They are written once, in `src/lib/fitness/exercise-catalog.ts`, with their muscles (main one first), equipment and movement. The body part comes from the main muscle.
- The server copies that list into `fitness_exercises` the first time anything asks for it, matched by slug, so a changed name keeps its history.
- Nobody can change or delete one. Somebody who wants a different one adds their own.
- **No equipment** is what one that needs nothing says. The ab wheel rollout said that too until 1 Jan 2027, and now needs an Ab wheel, so Swap only offers it to somebody who ticked one, or who ticked nothing.

## The list

- **Groups:** by body part, which fold. Group in Filter puts them in one list.
- **Filter:** Routine type, Group, Muscle, Equipment, Whose (everyone's or yours) and Painful.
- **In the table,** muscles, equipment and movement of your own exercises change with a click. Two quick changes both stay.
- **Select:** Add to a day, for any. Delete skips built-in ones and ones with logged sets, and says so.

## One exercise, on the right

- Its details, your best set, and the days of your active program it is on.
- **Add to a day** picks a program and a day.
- **Painful** keeps it out of swaps until the mark comes off, with a note on what hurts. It is still shown, with a mark, on the Board, the Day tab and in the picker.
- **Your own** also has its picture, which comes from your own uploads, and Delete. One with logged sets can't be deleted, because its history would go with it. One in a binned workout can't either, since the workout can come back.

## Picking an exercise

The Board, the List, the Day tab, a live workout and this list share one picker (`src/components/fitness/exercise-picker.tsx`).

- Tick several, then "Add 3 exercises", each with its usual sets, reps and rest.
- A search with no match ends in `Add "Cable fly"`, which asks for the muscle and makes your own.
- Swap lists the ones for the same muscle that fit your equipment first, then "Show all 120", with how many there are.

## Code

`src/components/fitness/exercises/`, `src/server/fitness/exercises.ts`, `src/lib/api/fitness/exercises.ts`. Tables `fitness_exercises` and `fitness_avoided_exercises`.
