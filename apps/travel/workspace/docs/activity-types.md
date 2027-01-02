# Activity types

Each person has their own list of activity types (Tyler, 2 Nov 2026: "Each
person edits"). Everyone starts with Flight, Hotel, Restaurant, Cafe, Sight, Transport,
Work and Other, each with an icon and a colour. The icon and colour show on every card
of that type.

- **Where:** the left ⋮ on Trips, Settings → Activity types (Tyler, 1 Jan 2027:
  "move this to trips 3 dot dropdown"). The row says how many types there are, and
  opens the list in the same box under a back arrow. It isn't in Settings any more.
  An old link to `/admin/settings/activity-types` opens Trips with that list showing
  (`settings.moved` in `src/app/options.ts`, and `?setting=activity-types` on `/trips`).
- **Saving:** a name saves 700ms after the last letter or when the field is
  left. An icon, a colour or a new order saves the moment it's picked. A refused
  save puts the list back and says why. Escape in a name throws away what hasn't
  saved yet and goes back.
- **What is beside the ⋮ follows at once:** Overview's widgets, Places and the open
  trip read again after each save.
- **Add type** puts "New type" at the bottom, brings it into view and puts the
  cursor in its name with the words selected, so typing names it. Opening the
  page never moves the cursor. It starts as a star in the first colour none of
  the person's types have, or the one used least once all nine are taken
  (`nextTypeColor` in `src/lib/travel/activity-types.ts`).
- **A name left blank goes back** to the saved one when the box is left, and so
  does a name the server refuses. While the cursor is in the box, what was
  typed stays and the error says why.
- **Removing** asks in the same box: "Move its 12 activities to", with Other picked and every other type in the
  list (Travel features 9, part 146). Its repeats are counted with the activities, and saved places
  move too. With nothing using the type it asks only whether to remove it. A type that was removed on
  another device meanwhile is refused with the reason, and nothing moves. Other can't be removed, so
  every activity always has a home.
  It has no bin (Travel trips 4, part 22).
- **The icon and the colour** are behind one button, which stays open so both can be picked.
- **The order** is dragged by the handle at the left of a row. From the keyboard, Space on the
  handle picks the row up, the arrow keys move it and Space puts it down. Escape puts it
  back where it was, and the list stays open.
- **At most 30 types.** Add type stays clickable at 30. A click then adds
  nothing and says "You can have at most 30 activity types. Remove one to add
  another."

## Restaurant and Cafe

Restaurant was called Food until 30 Dec 2026, when Cafe became a type of its own (Travel
features 11, part 4), just after it with the coffee icon.

- **Someone who had renamed Food** keeps their name. Someone with their own type called
  Restaurant keeps Food as Food. The stored key is still `food`.
- **A type of their own called Cafe** became the built-in one and kept its look. Someone with
  30 types got nothing. The change is `drizzle/0149_travel_cafe_type.sql`.
- **A new cafe or coffee shop** from Google or a Maps link is a Cafe by itself, and AI plans and
  booking emails know the type.
- **Cafes saved before then stay Restaurants** until they are changed. On Places, Mass select →
  "N selected" → Change type moves several at once.

## Work

Work is a built-in type since 27 Dec 2026 (Tyler: "Add a new type called
"Work""), a pink briefcase just before Other.

- **Someone who already had types** got it from
  `drizzle/0143_travel_work_type.sql`. A type of their own already called Work, in
  any capitals, became the built-in one and kept its icon and colour. Someone
  with 30 types got nothing.
- **Removed, it stays gone,** like every built-in type but Other.
- **Its panel is shorter** ([Activities](activities.md)).
- **Paste a booking can pick it,** for a meeting, a conference or a desk. A plan
  made by AI never does.
- **The icons** to pick from also have a briefcase, a laptop, a house, a heart and
  a cake since then.

## Who can reach it

Everyone who signs in, admin or member, since everyone has the Trips dashboard.
Until 1 Jan 2027 the list was in Settings, which only admins can open. With no
signal the ⋮ isn't there, so types can't be changed then.

## Where it lives

`src/components/travel/activity-types-menu.tsx`, handed to the dashboard's ⋮ in
`trips-dashboard.tsx`. `use-types-round.ts` is what tells the rest of the page to
read types again. The server side is `src/server/travel/types.ts`. Types are
made for a person the first time they're needed.
