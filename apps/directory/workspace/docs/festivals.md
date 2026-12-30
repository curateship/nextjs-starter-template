# Festivals

A festival is one page that gathers many events. "Harbour Lights Festival" is
nine events over four days at `/festivals/harbour-lights-festival`, with a
schedule by day. On the Events page it is one line instead of nine.

An event is still an ordinary event. It keeps its own page, its own sign-ups
and its own place, and `events.md` covers all of that.

## Rules Tyler set

All on 26 Dec 2026, for task events/38.

- **On the Events page a festival is one line**, and the festival's own page
  lists its events.
- **There is a Festivals page** at `/festivals`, beside each festival's own.
- **Only an admin puts events in.** Tyler: "Only you". A listing's owner and
  somebody suggesting an event cannot.
- **The dates come from its events.** Tyler: "From its events". Nobody types
  them.
- **Its events still show everywhere else on their own**, with the festival's
  name on them. Tyler: "Yes, with the festival's name".
- **Featured is a free switch for the admin.** Tyler: "Yes, a free switch for
  you".
- **Four extras:** a home page row, adding it all to a calendar, filters on the
  schedule, and the places taking part.
- **A repeating event joins one date at a time.** He was told before he said go
  on the mock.
- **On Upcoming, a filter counts only the events still to come.** Told before
  the same go.

## Making one

- **Where:** Admin → Events → Festivals. New festival asks for a title. The new
  one is a draft and opens on the right.
- **The lines on the right:** Title, Dates, Summary, Write-up, Cover image and
  Featured. Dates cannot be changed there. The address part and the status are
  in the ⋮. Everything saves itself 700ms after the last change.
- **The write-up is plain text** in a window. An empty line starts a new
  paragraph.
- **Limits:** a 200 letter title, a 300 letter summary, a 10,000 letter
  write-up and 200 events.
- **Publish needs an event a visitor can see.** With none, Publish says "Add an
  event that is published and public first." and the festival stays a draft.
  The server refuses the same step. A festival already public stays up when
  its last event goes.
- **The Events column** says "9 of 11 shown" when the page leaves some out.
- **Duplicate** copies the words and the cover for next year. The copy is a
  draft with no events and is not featured.
- **Delete** removes the festival and its page. Its events stay and go back to
  being listed on their own. The window says so with the number.

## Putting events in

An event is in one festival at a time. There are three ways in:

- **From the festival:** "Add an event" in its Events card searches the site's
  events by name. The list stays open for the next one, and a click on a ticked
  event takes it out. Each date of a repeating event is its own result. The
  list stops at 20, the ones to come first, and says so when it does. An empty
  one says which it is: "Every event on this site is in the festival." or "This
  site has no events yet." A list that could not be read has Try again.
- **From the event:** the Festival line in When and where, in the event's ⋮.
- **Many at once:** Select on the Events row, then "Add to a festival".

What holds for all three:

- **Moving asks first.** An event already in another festival is only moved
  after a window that names both.
- **Joining never touches the event's own save.** The link has a door of its
  own. A date of a repeating event that joins keeps following its repeat, and
  its other dates are not added.
- **Select leaves a repeating event out**, by name, because its row stands for
  every date. It stays ticked. The festival's "Add an event" is where one of
  its dates is picked.
- **On a repeating event** the Festival line reads "Set on each date" and opens
  the Later dates tab. The first date picks its festival there. A later date
  shows the name of its festival, and picks one on its own record.
- **A date in a festival is kept when its repeat changes.** Changing a weekly
  event from Thursday to Friday clears the dates still to come and makes new
  ones. One that is in a festival stays where it is, and a message names its
  day. People may already be holding the festival's schedule.
- **Duplicating an event** does not copy its festival.
- **A draft or private event can be in a festival.** The page leaves it out,
  the card says why, and its day never moves the festival's dates.

## The public pages

- **Two switches:** a visitor needs both the Festivals page and the Events page
  open. Every line on a festival leads to an event's page, so with Events
  switched off a festival would be a set of closed doors. Either one kept for
  members keeps festivals for members. `festivalsAccessFor` in
  `src/server/events/open-festivals.ts` is the one place that decides.
- **No automatic link in the left menu**, the same rule as events and posts.
- **`/festivals`:** cards in three groups, On now, Coming up and Past. A
  featured one is first in its group, then the soonest, or the latest under
  Past. A group with nothing in it is left out, and so is a festival with no
  event to show.
- **A festival's page:** the trail, title, dates and summary, "Add all to
  calendar", the cover, the write-up, the schedule, then the places.
- **The schedule** has a heading per day, with "Today" in front of today's. The
  block at the left of a row holds the time, because the heading already says
  the day. An event over several days is under its first day only.
- **On a phone** a festival longer than one day has a row of day buttons that
  jump down to each day.
- **Filters:** category and place, in the address, each choice with its number.
  A filter with one choice or none is not drawn, and a name the festival does
  not have is ignored. They work in the browser, because the page already holds
  the whole schedule.
- **Places taking part:** one Directory card for each published listing that
  holds one of its events, A to Z, whatever the filters say. A typed place has
  no card. The row is left out when the Directory page is closed to the visitor.
- **Who's appearing** comes after the places: everybody on its published, public
  events, each once, in the order of their first event. The filters don't change
  it, and it stays after the festival ends. It needs the People page open to the
  visitor.
- **Once it is over** the page stays up and says "This festival has ended",
  with a link under it, "See festivals coming up", while there are any. "Add
  all to calendar" is gone, and stays for as long as one event is still to
  come.

## On the Events page

- **The line** is dated by the festival's first event and reads "Dec 25 to 28 ·
  9 events". It has no RSVP and opens the festival.
- **Upcoming and Past:** a festival stays on Upcoming with its full dates until
  its last event is over, then moves to Past.
- **The filters look at its events.** It shows when at least one matches, and
  its number becomes "2 of 9 events". Its own name counts as a match for typed
  words, and then all of its events count.
- **On Upcoming, a filtered number leaves out events that are over.** A food
  festival with one food event left reads "1 of 9 events" on its last day.
- **An event with a running featured spot keeps a line of its own** under
  Featured, because somebody may have paid for it. It counts in the festival's
  number too.
- **A featured festival** is under the Featured heading until it is over.
- **The month** shows the festival once on each day that holds one of its
  events. One day's list has its line with that day's number.
- **The numbers agree.** The database pages, counts and dates the lines, so a
  page still holds 12 and Upcoming's number is the number of lines.
- **Single events stay single** in one place's list, on the map, on category
  pages, in the home page's Upcoming events row, in "What's on here" and in
  the calendar subscription. The one line is an option only the Events page
  switches on (`festivals` on `readEventsPageList`).
- **With festivals closed to a visitor** their list goes back to single events.

## The festival's name on its events

"Part of Harbour Lights Festival" is a link on the event's own page, on event
cards, in one place's list, in "What's on here" and on the map's card. A search
result names it too. Only a festival that visitor can open is named, so a draft
one never shows. The name is added after the two-minute memory of the public
pages, because that memory is shared by everybody and a members-only festival
is not.

## Add it all to a calendar

- **The file:** `/festivals/<address>/calendar.ics`, every event a visitor sees,
  a cancelled one marked as cancelled.
- **The button** offers Google Calendar and "Apple Calendar or Outlook". Both
  subscribe, so a changed time reaches the visitor's calendar. Google's own
  form holds one event, which is why Google gets the subscription too.
- **On a members-only site** the button downloads the file and offers no
  subscription, because a calendar app never signs in.
- **Google cannot reach this computer**, so its choice only works on a real
  address.

## Everywhere else

All of these need both pages open to everyone, and none of them ever holds a
draft festival.

- **Search** finds a festival by title and summary, as "Festival". The search
  box suggests up to three that are not over.
- **The sitemap** holds `/festivals` and each festival, until 30 days after its
  last day.
- **The feed** has a new festival by the day it was first published.
- **A shared link** shows the cover, or a drawn card with "Festival · Dec 25 to
  28 · 9 events".
- **Google's markup** is a `CollectionPage` with the events as an `ItemList`.
- **A renamed festival** forwards its old address (`old-addresses.md`).
- **The home page row** is "Festivals" in `home-page-rows.md`. It is soonest
  first, and Featured does not move a festival up in it.

## Where it lives

- `drizzle/0183_cms_event_festivals.sql`: the `event_festivals` table,
  `festival_id` on `events`, and `festival` as a kind of old address. It is owed
  on live until the next deploy runs it.
- `src/lib/events/festivals.ts`: the limits and every sentence about one.
  `src/lib/events/festival-schedule.ts`: the two filters.
- `src/server/events/festivals.ts`: the admin's reads and saves.
  `open-festivals.ts` beside it: who may open one, and the name on its events.
  `public-festivals.ts`: the public pages, search, sitemap, feed and calendar.
  `public.ts` holds the Events page's own lines, `readEventsPageList`.
- `src/lib/api/events/festivals.ts` and `public-festivals.ts`: the doors.
- `src/components/events/events-dashboard/`: `sections/festivals-section.tsx`,
  `festival-record.tsx`, `festival-events.tsx`, and `use-join-festival.tsx`,
  which all three ways in share.
- `src/components/events/public/`: `festival-grid.tsx`,
  `festival-schedule.tsx` and `part-of-festival.tsx`.
- `src/routes/festivals.tsx`, `festivals.page.ts`, `festivals_.$slug.tsx`,
  `festivals_.$slug.calendar[.]ics.ts` and `festivals_.share-image.$slug.ts`.
- **Tests:** `festivals.test.ts`, `public-festivals.test.ts` and
  `events-page-list.test.ts` in `src/server/events/`. The last one compares the
  list, the counts and the month with a written-out copy of the rules.
