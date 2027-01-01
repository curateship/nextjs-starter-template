# Fitness's settings

They are in the left ⋮ of the Programs dashboard, Settings tab (Tyler, 1 Jan 2027, Part 22). Until then they were four tabs under Settings, App settings, which are gone.

Each is one row. A short answer drops its choices from the row. Calendar feed, My coaches, Units and plates, New accounts and Reminders open in the same dropdown, with a back arrow. None of them folds (Tyler, 1 Jan 2027: "these dont need to be toggles").

An old address such as `/admin/settings?tab=fitness-units` opens General settings. Sending it to the ⋮ needs the shell's `settings.moved`, which was built in another workspace and arrives with the next shell merge.

## Your own

Everybody has these, and a change moves nobody else's numbers.

- **Calendar feed:** Turn on, Copy, New address and Turn off (`reminders-and-calendar-feed.md`).
- **My coaches:** each coach you said yes to, whether they may see your photos, and Remove. Hidden when you have none.
- **Units and plates:**
  - **Weights in** kilograms or pounds. Weights are stored in kilograms, so nothing logged changes. The usual bar, jump and plates switch with it, 20 kg to 45 lb. Anything you typed yourself stays.
  - **Empty bar** and **Smallest jump.**
  - **Plates:** a button for each usual size, and Other for an unusual one, up to 60 kg. One always stays on.
  - **Workouts a week,** the weekly goal.

## The site admin's

Nobody else is shown these rows, and the server refuses anybody else who asks.

- **Warm-up sets:** whether heavy exercises start with them.
- **Sex:** only used to compare an exercise with others of the same size. Not set hides those comparisons.
- **New accounts:** the units, plates and goal somebody starts with. Nobody who is already here changes.
- **Reminders:** which ones go out, when, and by bell, email or both.

## How they save

Each change saves itself. A wrong number is marked and never saved. A save that is refused says why and shows what is really kept. Only what changed is sent, so two quick changes both stay.

## Code

- The rows: `src/components/fitness/programs/programs-menu.tsx`. The units fields: `src/components/fitness/settings/units-fields.tsx`. The usual plates: `src/lib/fitness/plates.ts`.
- The rules and the first answers: `src/lib/fitness/app-settings.ts`.
- A person's own are on their row in `fitness_profiles` (`ownUnitsFor` and `saveOwnUnits` in `src/server/fitness/profile.ts`). The admin's are one row for each group in `fitness_app_settings`.
