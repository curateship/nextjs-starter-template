# The Events dashboard

Admin → Events, at `/admin/events`. Task events/37, Part 1, built 19 Nov 2026 from
its mock (https://claude.ai/artifact/ChvFLrR1QtKFYuJ1u8XgzU). What it shares with the
other dashboards is in `shared-dashboards.md`.

- **Where the code is:** `src/components/events/events-dashboard/`. The frame
  is `events-dashboard.tsx`, each row is a file in `sections/`, and the event
  on the right is `event-record.tsx`.
- **The address:** `src/lib/events/events-dashboard-search.ts`. Events is the
  row with no `section`. The open event is `?open=`, so every link made to
  the old Events page still opens its event.
- **The left panel's table:** `directory_event_pages`, one row per site, from
  `drizzle/0157_cms_event_pages.sql`, owed on live until the next deploy runs
  it.

## The rows

On the left are Overview, Events, Festivals, Sign-ups and Fields (Tyler, 19 Nov 2026:
"Overview widgets, Sign-ups, Featured events", besides Events itself). Featured events
has been in the ⋮ after the Events tabs since 31 Dec 2026:

- **Overview:** Needs you, Views this week, Coming up this week and Sign-ups this week
  on top, then Most viewed in 30 days and Filling up. Needs you opens Event
  suggestions. Coming up and Sign-ups open the whole list, because neither can be
  narrowed to a week. A Most viewed row opens its event on the tab that lists it.
- **Dates say the year when it is not this one:** "Fri, Jan 15, 2027, 6:00 PM",
  by the site's own calendar. Events, Sign-ups, Featured events and the Opens
  column of the Listings dashboard's Awards all do. Visitor pages keep their own
  wording.
- **Events:** every event, a repeating one once, behind Upcoming, Past and Draft tabs.
  Upcoming is published and not over; a repeating event stays there while any date is
  still to come. Select has Set a category, Add to a festival, Publish, Unpublish,
  Feature, Stop featuring and Delete. Filter has Category and the days Views are
  counted over.
- **The Date column shows when an event next happens.** A weekly trivia night
  whose first night was 1 Dec shows "Tue, Dec 8, 7:00 PM" on 4 Dec, not its
  first night, and sorting by Date uses that next date. A past event keeps
  its own start. The rule is `nextStartOn` in `src/server/events/events.ts`,
  and Featured events dates its rows the same way.
- **Festivals:** one page for many events (task events/38; Tyler, 26 Dec 2026). Select
  has Publish, Unpublish and Delete, and Filter has Status. The latest dates come
  first. The festival opens on the right with its fields as lines and its events under
  them. `festivals.md` has the rest.
- **Sign-ups:** everyone signed up across the site's events, newest first, with the
  event each is for. Filter shows who is coming (the default and the row's count),
  who is waiting for a seat, or everyone. The right panel has their status, their
  event, when they signed up, their email, and the event's question with their answer.
  Its footer has Email them and Remove from the list. Once an event is over, the
  people who had a seat read "Signed up" instead of "Coming". With nobody signed up,
  the list points to an event's Sign-ups card, where Take sign-ups is switched on.
- **Featured events:** the spots an admin gave for free and the ones a listing's owner
  paid for. A repeating event counts as running while any of its dates is still to
  come. A click opens the spot, whose Event line opens the event. `shared-dashboards.md` has the
  rest.
- **Fields:** the site's own event fields, the sections of them in the order they sit on
  an event's page (task events/07; Tyler, 19 Nov 2026: "Own row on Events").
  `events.md` says what the fields do.
- **Needs you** is a tab on Events, with the events people suggested. Approve and Reject are
  on the right (`events.md`, "Suggested events").

## The event on the right

`event-record.tsx`. Every field is a line in Details since 30 Dec 2026; before that
they were in a ⋮ in the header. `events.md` says what each field does.

- **The lines:** Name, Status, Schedule, Starts, Ends, Place, Repeat, Festival,
  Categories, Tickets link, Who can find it, Featured, Summary, Cover photo,
  Description, Page address and Changes.
  - **Three tabs hold them:** When has Schedule, Starts, Ends and Repeat. Page has
    Summary, Description and Page address. General has the rest.
  - **Schedule** is Scheduled, Postponed or Cancelled, each asking first (`events.md`,
    "Cancelled or postponed").
  - **Place** is the place, its street address, or a listing picked as the place.
  - **On one date of a repeat,** Repeat says whose date it is and has Open main
    event.
  - **A new day or start time** asks first when people are on the event's list
    (`events.md`, "Moving an event people signed up for").
  - **Description** opens in a wide dropdown with the writing tools.
- **Sign-ups card:** Take sign-ups, the seats, the closing time, the question, who is
  coming and who is waiting. Add a person talks to the admin: a blank name says "Enter
  their name." under its box (the public box keeps "Enter your name.").
- **Later dates card:** only on a main event that repeats. The dates still to come are
  first, soonest at the top. Past ones follow under "Past", newest first. A click on a
  date opens it on the right. On a site with festivals the first date is above them
  with its own festival to pick, and a later date in a festival shows its name.
- **People card,** then the site's own fields, a card for each section, then Views.
- **What the server would refuse,** such as a seat count or a tickets link, holds the
  save, and Changes says why. A click on those words opens that line's box.
- **Delete says who loses their place:** "12 people are signed up and won't be
  told." It counts every ticked event and its later dates, but not dates that
  are over. With nobody on a list the line isn't there.
- **Opening another event saves first.** A later date, its main event, or
  another row all save what was typed before the record changes.

## Where it lives

- `src/server/events/events-dashboard.ts`: the counts, Overview's figures, and the Sign-ups and Featured events
  reads. `listEvents` in `src/server/events/events.ts` holds the tabs.
- `src/lib/api/events/events-dashboard.ts`: the doors, every one admin only
  and the site's own.
- `src/lib/events/events-dashboard-page.ts`: the page's blocks and Overview's
  widgets. `src/lib/events/events-panel-keys.ts`: what this browser
  remembers.
- `src/server/events/events-dashboard.test.ts`: the tabs, counts, Sign-ups and
  Featured events.
