# Drafting a plan with AI

AI can write a trip's first plan: 3 to 5 sights and meals on each day, with
start times and lengths, for the trip's destination (Tyler, 3 Nov 2026:
"Sights and food, timed"). Nothing is saved until the plan has been checked.

Each of these drops from the button that opened it, and was a window until 1 Jan 2027 (Travel
trips 4, part 10). A click outside while the AI answers only shuts it: the answer lands meanwhile,
and opening it again shows it. With an answer on show a click outside does nothing, and Cancel and
Escape ask first. A day being filled and a time being asked about each keep their own.

## Where it starts

Both ways Tyler picked ("Both"):

- **New trip** has a tick box, "Fill it with a first plan, drafted by AI".
  The trip is made as usual and opens with Draft a plan already asking for its first 14 days. A
  ticked box needs a destination, and New trip
  says so before making the trip.
- **"+ Add" → Plan with AI → Draft a plan** on any trip opens the same dropdown on its list of
  empty days, and asks once "Draft 3 days" is clicked.
- **A day's menu → Fill this day** (Tyler, 4 Nov 2026: "Timed, in the gaps")
  opens the same dropdown titled "Fill Day 2", for one day that already has
  cards. It asks how many to add, and fills only that day's free time; see
  "Filling one day" below.
- **"+ Add" → Plan with AI → Fill every gap** (Tyler, 6 Nov 2026: "+ Add, part-planned
  days") opens the same dropdown titled "Fill every gap", for every day that
  already has cards at once; see "Filling every gap" below.
- **A time's right-click → Suggest something** names three ideas for that time;
  see "Suggesting something for a time" below.
- **"+ Add" → Plan with AI → Suggest Ideas** fills the Ideas column instead of any day; see
  "Suggesting Ideas" below.

## What it plans

- **Only empty days.** A day with an activity on it is left alone, so a draft
  never adds to or removes anything already planned. A day with only
  [repeats](repeat-activities.md) is an empty one, planned around them.
- **The days he ticks** (Travel features 9, part 155). See "Picking the days"
  below.
- **The day's own hours** (part 151). Each day is planned inside its
  [hours](the-day-board.md#the-hours-of-a-day) and off its repeats. A card that
  starts outside them is dropped by the code, whatever the AI was told, and one
  that runs past them is cut to fit.
- **What the AI is told:** the destination, the trip's length, and each day
  to plan with its free time, and its date when the trip has one, so it can mind
  what is shut on which weekday. It answers with each place's own name, as Google Maps knows
  it, a kind (sight, food, cafe, transport or other), a start time and how long to
  spend there. It is also told every place already on the trip, Must do ones
  first, and never to plan them again (Tyler, 4 Nov 2026: "AI plans around
  it").
- **Your saved places come first** (Travel features 11, part 37). The AI is told up to 60 saved
  places in the cities of the days it plans, some from each city, and to use them before naming
  others.
  - It gets their names, types and cities, and never their notes. Hotels, flights, transport and
    work are left out, and so are the ones on the trip.
  - An idea that names one says "From your Places" in the list to check. Creating it copies the
    saved place whole, with its address, links, photo and notes, and asks Google nothing.
    Renamed in the list, it is made like any other.
  - One in another city than the day's is dropped, and so is a second go at the same one.
  - Fill this day and Fill every gap do the same. The rule is
    `src/server/travel/plan-places.ts`.
- **What is kept:** only the days asked for, at most 5 cards a day. A card
  with no name is dropped, and a time, length or kind the AI got wrong is
  left empty or made Other, rather than failing the plan. An answer with no
  usable plan at all says "The AI didn't send back a plan it could use".
- **Types** are the person's own Sight, Restaurant, Cafe, Transport and Other, whatever
  they renamed them to. One they removed gives no type.

## Picking the days

Draft a plan lists the empty days, and Fill every gap the ones with an activity,
each with a tick box (Travel features 9, part 155).

- **Ticked at first:** the next 14 from today, or from Day 1 while the trip isn't
  on. Days before today are listed and not ticked.
- **14 at a time,** which bounds what one ask costs. With more ticked, the button
  says "AI plans at most 14 days at a time. Untick 1 to go on." and asks nothing.
- **A day with no free time** of 45 minutes or more isn't in the list, and a line
  under it names it, such as "Day 2 has no free time left."
- **Once there is an answer** the list folds to one line, "12 of 29 ticked". A click
  opens it again, to tick others and Ask again.
- **With no day to plan** it says so and has no button.
- The dropdown and the server read the days by the same rule, `daysToFill` in
  `src/lib/travel/fill-day.ts`.

## How many to add

Fill this day asks "How many?" and Fill every gap "How many a day?": Let AI decide,
1, 2, 3 or 4 (Travel features 9, part 154).

- **Let AI decide** is what it starts on: 1 to 4 a day.
- **A number** is what the AI is asked for, and the code cuts any extra ones.
- **When fewer fit** it says so: "Only 1 of the 3 you asked for fit the free
  time.", or for several days "Fewer than 3 fit the free time on Days 2 and 4."

## Asking again

Ask again is at the left of the foot in all five: Draft a plan, Fill this day, Fill every gap,
Suggest Ideas and Suggest something, and in Suggest more with AI. It asks for another list in the
same place.

- **It replaces the list,** changes and all, when the new one arrives, for the days
  and the number picked by then. The
  waiting line shows meanwhile, and leaving then still asks first.
- **Refused,** by the limit of 20 in 10 minutes or anything else, the list on
  show comes back as it was, and the error says why.
- **Each ask counts** toward that limit, like the first.

## Filling one day

Fill this day plans a day that already has something on it, around what is
there.

- **The free time:** every gap of 45 minutes or more in the day's own hours,
  between its timed cards (Travel features 9, part 151; it was 8:00 AM to 10:00 PM
  for every day before). A timed card with no length counts as an hour. A day
  that runs past midnight is told as "18:00 to 02:00 the next day", and an idea
  at half past midnight goes at its foot. A day with no such gap says "That day has
  no free time of 45 minutes or more in its hours to fill." and asks the AI
  nothing.
- **What the AI is told:** the day and its date, every card on it with its
  time or part of the day, which are Must do, where the night is spent, the
  free time, and every place already on the trip. Untimed cards are named
  too, so it leaves room for them. It adds as many timed cards as was picked.
- **[Repeats](repeat-activities.md) are busy time** in every kind of draft. The AI is
  told of them, and a drafted card that lands on one is dropped.
- **What is kept:** only cards with a start time and a length. One that
  starts outside the free time is dropped; one that runs past the end of its
  gap is cut to fit, or dropped when under 30 minutes would be left; two
  never overlap. At most 5. None fitting says "None of the AI's ideas fit the
  free time on that day."
- **A misnumbered day:** one day was asked for, so a single day sent back
  is taken as that day whatever number the AI put on it.
- **Short ideas:** an idea of 15 minutes or more that fits its gap whole is
  kept; the 30-minute floor is only for ideas cut to fit.
- **Nothing already there changes.** Must do cards included, no card is moved
  or replaced.
- **The code:** `fillTripDay` in `src/server/travel/trip-draft.ts`, with the
  free time and fitting in `src/lib/travel/fill-day.ts`. It shares Draft a
  plan's allowance of 20 in 10 minutes.

## Filling every gap

Fill every gap is Fill this day for every day that already has something on
it, in one AI call (Travel features 4, part 10).

- **Which days:** the ones ticked, out of each day with an activity on it and free
  time left, by the same rule as Fill this day ("Picking the days" above). Empty
  days are left to Draft a plan, and so is a day with only repeats.
- **What the AI is told:** for each day, what it already holds with its times,
  its Must do cards, where the night is spent and its free time, plus every
  place already on the trip. It is asked never to plan one place on two days.
- **What is kept:** each day's ideas are checked against that day's own free
  time, the same as Fill this day, at most 5 a day. A day the AI didn't answer
  gets nothing.
- **When nothing fits** anywhere, it says "None of the AI's ideas fit
  the free time on those days." With no day to fill, it says "No day with
  plans has free time of 45 minutes or more in its hours. Draft a plan fills the
  empty days."
- **The same allowance** and the same 20 plans in 10 minutes as drafting.
- **The code:** `fillTripGaps` in `src/server/travel/trip-draft.ts`, sharing
  `describeDay` and the fitting with `fillTripDay`.

## Suggesting something for a time

Right-clicking one of the Board's times, or holding it on a phone, has Suggest
something (Travel features 9, parts 152 and 153). It opens a dropdown for that day and time.

- **"What do you feel like?"** takes a few words, "coffee" or "a museum", and may stay
  empty. Suggest or Enter asks; opening it doesn't. Ask again keeps the words.
- **Three ideas** come back, each with its time, how long it takes and a one-line
  reason. **Add** on one puts it there, opens it, and closes the dropdown. Nothing is
  saved before that.
- **What fits:** from the time clicked to the next thing on that day, or to the end of
  the day's hours. A time after the hours has until midnight. An idea that takes longer
  is cut to it.
- **What the AI is told:** the free time, the day and its date, the activity or repeat
  on either side with its address, where he stays when there is neither, his words, and
  every place already on the trip.
- **A place already on the trip** never shows: the code drops it, whatever the AI was
  told. The AI is asked for six, so three are left. One that Google turns out to know
  as a place on the trip says "Kurasu is already on the trip." and adds nothing.
- **When something is on at that time now,** put there on another device, it says
  "Something is on at that time now. Pick another one."
- **It needs** the destination and an AI key like the rest, and counts toward the same
  20 in 10 minutes.
- **The code:** `src/server/travel/suggest-time.ts` and
  `src/components/travel/suggest-time.tsx`; the free time is `roomFrom` in
  `src/lib/travel/day-times.ts`.

## Suggesting Ideas

Tyler, 5 Nov 2026: "+ Add, checked first".

- **What it asks:** 10 places in the trip's destination, sights and places to
  eat, each with a one-line reason it's worth going. The AI is told what is
  already on the trip, Must do first, and never to name those again.
- **What comes back** shows ticked in Suggest Ideas, with each
  reason under its name, to untick or rename. A click on an unticked name ticks it again, here and
  in a drafted plan. Select all over the list ticks or
  unticks every one, half ticked when only some are. With none ticked the button
  reads "Add to Ideas" and asks for at least one. "Add 7 places to Ideas" adds
  the ticked ones into Ideas only, after the ideas already there, with no day,
  time or length. Adding them brings the Ideas column back if it was hidden.
- **Places already on the trip** are left out twice over: once when the
  answer comes back, and again when they are added, after Google has said
  what each place is. A place named twice in the answer is kept once.
- **Places from Google:** with Google set up, each added place is looked up
  and filled in like a drafted one, photo included; without it, by name only.
- **Needs a destination,** like drafting. A muddled answer says "The AI didn't
  send back places it could use", and an answer naming only places already on
  the trip says so; both have Try again.
- **Try again shows only where asking again can help,** here and in Draft a
  plan. A trip with no empty day or no free time, AI switched
  off and a used-up AI allowance show the message alone. The list is
  `canAskAgain` in `src/lib/travel/errors.ts`.
- **A trip with no destination** gets a Destination box right there, here, in
  Draft a plan, Fill this day and Fill every gap. Save puts it on the trip and
  starts the AI once. A blank one says to type where the trip is going
  (`missing-destination.tsx`).
- **The same allowance** as drafting: it counts against the shell's AI
  allowance, and the rate limit of 20 plans in 10 minutes covers asking and
  adding (`suggestTripIdeas` in `src/server/travel/trip-draft.ts`).

## Suggest more with AI

In the ⋮ of one type's list on a trip (Travel features 11, part 38). From Cafes it names up to
five cafes in a city, each with a reason and a tick.

- **The city** is the one picked in Filter, or the trip's only one. With several and none picked
  it asks which first.
- **A place he already has** is never offered: saved, on this trip or visited on another. The AI
  is told the ones in that list, and the code drops any it names again.
- **The ticked ones are saved to Places** with that type and city, and nothing goes on a day. A
  failed answer saves nothing.
- The "i" after the title says AI can name a place that has closed.
- It isn't on All places, flights, transport or work, nor with no signal.
- It counts toward the same allowance and the same 20 in 10 minutes. The code is
  `src/server/travel/suggest-places.ts` and `suggest-places.tsx`, which shares its rows
  with Suggest Ideas (`idea-rows.tsx`).

## Checking it

It lists the plan day by day. Each card can be unticked, renamed or given another start time, in
the same Start time box as New activity, which sits under the name on a phone. Select all over the
list ticks or unticks every
card, and the tick box on a day's heading does the same for that day's cards
alone; either is half ticked when only some are. During the trip, today's
heading ends with "Today". A plan for one day has the
day's own box and no Select all, since they would do the same thing. "Add 12 activities" makes the
ticked ones, each
after whatever its day already holds. With nothing ticked the button reads
"Add activities" and asks for at least one. Leaving while an answer is showing asks first, changed
or not, since it took up to a minute, and
nothing is saved. Suggest Ideas asks too. Neither asks while the AI is still working, after an
error, or after Add. Cancel while it works stops it.

## Places from Google

With `GOOGLE_MAPS_API_KEY` set, each card made is searched on Google as
"name, destination", and the first real place is saved with its address,
map position, opening hours, website and phone, Google's rating and price,
and the place's first Google photo as the card's picture (More Travel
features parts 1 and 2). The toast says how many were
found, such as "Google found 16 of 18 places". One Google can't find keeps its
name alone. Four are looked up at once. Without the key the cards are made
with their names only.

## Places already on the trip

Draft a plan and Fill this day tell the AI every place already on the trip.
Add checks again: a card whose Google place, or whose name when Google
found none, is already on the trip or earlier in the same plan is left out,
before its photo is fetched, and the toast says "2 activities already on the
trip were left out." (More Travel features part 3).

## The AI call and its cost

- **The shell's metered AI call** (`runAiCall`), named "travel-trip-draft" in
  the AI usage list, so the person's monthly allowance is checked first and
  the cost is written down after. The first text provider with a key in
  Settings → AI does the work.
- **The answer is capped** at enough for 14 days of 5 cards, so one draft
  can't run up a large bill.
- **Works locally only until launch.** The AI key goes on the live site at
  launch, never on a deploy, so until then it says AI isn't set up.
- **The AI can name a place that doesn't exist.** That's why each one is
  checked against Google when the key is set, and why everything is shown to
  check first.
- **One person can draft or make 20 plans in 10 minutes**, since one plan can
  look up 70 places on Google.

## Where it lives

`src/server/travel/trip-draft.ts` drafts and makes the plan, through
`src/server/travel/ai.ts`, the AI call it shares with
[Booking emails](booking-emails.md). The dropdown is `src/components/travel/draft-plan.tsx`, with
its days and How many in
`fill-choices.tsx`; the tick box is in `new-trip.tsx`. Every AI dropdown asks through
`use-ai-answer.ts`, and has its foot, waiting line and errors from `ai-dropdown.tsx`, where `kept`
holds an answer while it is shut.
