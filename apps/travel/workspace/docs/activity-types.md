# Activity types

Each person has their own list of activity types (Tyler, 2 Nov 2026: "Each
person edits"). Everyone starts with Flight, Hotel, Restaurant, Cafe, Sight, Transport,
Work and Other, each with an icon and a colour. The icon and colour show on every card
of that type.

- **Where:** Settings → App settings → Activity types
  (`/admin/settings/activity-types`).
- **Saving:** a name saves 700ms after the last letter or when the field is
  left. An icon, colour or move up or down saves the moment it's picked. The
  page header says Saving…, Saved or why it wasn't saved.
- **Add type** puts "New type" at the bottom, brings it into view and puts the
  cursor in its name with the words selected, so typing names it. Opening the
  page never moves the cursor. It starts as a star in the first colour none of
  the person's types have, or the one used least once all nine are taken
  (`nextTypeColor` in `src/lib/travel/activity-types.ts`).
- **A name left blank goes back** to the saved one when the box is left, and so
  does a name the server refuses. While the cursor is in the box, what was
  typed stays and the error says why.
- **Removing** asks "Move its 12 activities to", with Other picked and every other type in the
  list (Travel features 9, part 146). Its repeats are counted with the activities, and saved places
  move too. With nothing using the type it asks only whether to remove it. A type that was removed on
  another device meanwhile is refused with the reason, and nothing moves. Other can't be removed, so
  every activity always has a home.
  Its bin is greyed out, and pointing at it or tabbing to it says why: "Other
  can't be removed. Every activity with a removed type goes there."
- **The arrows and the bin** say Move up, Move down and Remove on hover.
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

The shell shows Settings → App settings to admins only, and people who sign
up are members. So today only admins can edit their types. A member gets the
eight built-in types and can't change them. This is still open: Tyler decides
where members edit their types.

## Where it lives

`src/components/travel/activity-types-settings.tsx`, registered in
`src/app/options.ts`. The server side is `src/server/travel/types.ts`. Types are
made for a person the first time they're needed.
