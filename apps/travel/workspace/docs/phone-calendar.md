# Add to phone calendar

A trip can be a calendar that Apple Calendar and Google Calendar subscribe
to (task part 45). Each activity with a start time shows on the phone as an
event. When a card moves on the board, the phone shows the new time after its
calendar next checks the link.

## The link

- **The window is "Add to phone calendar"**
  (`src/components/travel/calendar-link-dialog.tsx`). It shows the link with
  Copy, "Open in calendar" and Reset link, and ends with Done. Copy says nothing
  when it worked, only when it didn't.
- **It says how many activities will show,** such as "4 activities will show
  in your calendar.", or "No activity has a start time yet, so the calendar
  will be empty." The count and the calendar file use one rule, `calendarSlot`
  in `src/lib/travel/phone-calendar.ts`.
- **A trip with no start date has no link.** Its days have no dates to put
  events on, so the window shows "Add a start date, and the link shows here."
  with the same date picker the Calendar tab has. Picking a date saves it to
  the trip, and the link appears in the same window. The server refuses to
  make a link for a trip with no start date too.
- **The link is made the first time someone asks for it** and then stays the
  same, so a calendar already subscribed keeps working.
- **The address is `/api/travel/calendar/<secret>`** on the app's own address,
  such as `https://travel.example.com/api/travel/calendar/3f9c…`. "Open in
  calendar" uses the same address starting `webcal://`, which a phone hands
  to its calendar app.
- **There is no ".ics" on the end.** The dev server is known to answer 404
  to an app route ending ".svg", so the address has no extension at all.
  Calendar apps read the file's type from the reply, not from the name.

## Who can read it

- **Nobody signs in to read the calendar.** A phone's calendar can't sign in,
  so the long secret in the address stands in for one. The secret is 64
  random characters, kept on the trip (`calendar_token`).
- **Anyone holding the link can see the trip's timed activities.** The window
  says so.
- **Reset link asks first**, then swaps the secret. The old link stops working
  at once, and any calendar subscribed to it stops getting changes until it
  subscribes again with the new link.
- **A wrong or old secret gets a plain 404**, so the reply never says whether
  a trip is there.

## What goes in the calendar

- **One event per activity on a day with a start time.** Ideas, activities
  with no time, binned activities and anything past the trip's last day are
  left out.
- **The time is local to where the card is** (Travel features 8, part 5). A 9:30
  breakfast in Tokyo is 9:30 for a phone in Tokyo, and shows as 00:30 on a phone
  still set to London time. On a trip from Paris to London, a 10:00 breakfast in
  London is 10:00 in London. Until 26 Dec 2026 every card used the trip's own
  time zone, so that one showed at 9:00.
  - A card's time zone is the first of these there is: its own place's, the last
    card before it that day with a place on the map, where you slept the night
    before, then the trip's own. So a flight with no address leaves on the clock
    of the place you woke up in.
  - **A time zone picked by hand in Trip settings covers the whole trip,** and
    every card uses it.
  - A place whose clock reads the same as the trip's that day, as Brussels does
    on a trip to Paris, keeps the trip's time zone.
  - With none of them, the time is sent with no zone, and the phone reads it as
    its own local time.
  - Today, the countdown and Past still go by the trip's own time zone.
- **An activity after midnight is on the next date** (Travel features 9, part 77). A bar
  visit at 12:30 AM at the foot of Day 8 is half past midnight on Day 9's date.
- **A repeat is one repeating event** (Travel features 9, part 24), an hour long
  when it has no length. The file gives it a first day and a number of days, lists
  the days it is left out of, and carries a day with a time of its own as a change to
  that day. A repeat with two times a day is two of these.
  - The left-out days (`EXDATE`) and changed days (`RECURRENCE-ID`) are what Apple and
    Google write themselves. A plain list of dates isn't used, because Apple Calendar
    ignores it.
  - Not checked yet on a real iPhone or in Google Calendar.
- **Repeats can stay off the phone** (part 25). The window has a Repeats tick, on from
  the start and only on a trip that has some, kept on the trip (`repeats_on_phone`).
  Each repeat has its own Phone calendar tick in the right panel. Either one off
  leaves it out, and the window's count changes at once. The count has a repeat once.
- **Types can stay off the phone** (Travel features 9, part 145). The window has a tick
  for each type, all on at first. One that is unticked takes its activities and repeats out,
  the count changes at once, and the link stays the same. An activity with no type goes with
  Other. The trip keeps the types that are off (`phone_types_off`, migration 0147), so a type
  added later starts on. Copy trip copies them.
- **An event lasts the activity's length**, or an hour when none is set.
- **The event's title is the activity's name.** Its location is the place's
  name and address.
- **Each event links back to its card** (Tyler, 6 Nov 2026: "Link to the
  card"), such as `https://travel.example.com/trips/<trip>?open=<card>`. The
  link is the event's `URL`, and again its notes, because some phones never
  show `URL`. Opening it signed in shows the trip with that card in the right
  panel; signed out, it goes to sign-in first and then on to the card. The
  link only opens for the trip's owner, so the calendar's secret still
  shows nothing more than the timed activities. The event carries nothing
  else from the card: no phone, website or notes.
- **The calendar asks phones to check every hour.** Apple and Google keep
  their own schedules, and Google can take several hours, so this is a
  request, not a promise.

The code is `src/server/travel/calendar.ts`, with the time zones in
`card-time-zones.ts` beside it and the repeats from `phoneSeries` in
`src/lib/travel/phone-calendar.ts`, served by
`src/routes/api/travel/calendar/$token.ts`.
