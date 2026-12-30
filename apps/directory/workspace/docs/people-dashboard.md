# The People dashboard

Admin → People, at `/admin/people`, is one three-panel dashboard laid out as the
Jobs dashboard is (`jobs-dashboard.md`). `people.md` holds Tyler's rules and
what a person is.

- **Getting to it:** no menu links to it until an admin adds `/admin/people` in
  Settings, the same as every other dashboard of this app.
- **Where the code is:** `src/components/directory-people/people-dashboard/`.
- **The address:** `src/lib/directory-people/people-dashboard-search.ts`. People
  is the row with no `section`, and Published the tab with no `tab`. The open
  record is `?open=`.

## The rows

The Dashboards block lists Overview, People and Custom fields. Its ⋮ hides or
moves any but Overview.

- **Overview:** Needs you, Published people and Views this week on top, then Most
  viewed and Needs work. A click on any of them opens the list it counts.
- **People:** the list, below.
- **Custom fields:** the site's own fields for people. `people.md` says what
  "For" and "Show on the card" do.
- **Roles** has no row. It opens from the ⋮ in the left page's header, beside
  "People" (Tyler, 29 Dec 2026: "roles should be in the 3 dot dropdown"). A role
  has a name for one, a name for many, a colour, an address part, an
  introduction and a card style.

## The tabs

- **Published, Needs you, Waiting, Draft and Left.** Tyler, 29 Dec 2026: "remove
  the neeeds you block and move it here".
- **Needs you** holds take-down requests, claims, suggestions and page changes.
  Take-downs come first, then whoever has waited longest. An amber dot shows
  after three days. It covers people off the lists too.
- **Waiting** holds only the suggestions and the page changes.
- **Left** holds everybody taken off the lists.
- **The ⋮ after the tabs** holds Claims, Invitations and Featured people under a
  line (Tyler, 29 Dec 2026: "should be in the tabs", "but hide it in 3 dot
  dropdown"). While one is open it is drawn as one more tab, so the header says
  where you are.
- **The rows in that ⋮ drag**, as Listings' do (Tyler, 30 Dec 2026: "missing
  draggable like listings"). The first five are the tabs, so a row dragged above
  the line becomes a tab and the fifth goes under it. The order is the site's,
  so every admin sees the same tabs. It is saved with the left page, in
  `directory_people_pages.sections`.
- **How that ⋮ looks:** it is the shell's standard ⋮ menu, through `DotsMenu` in
  `src/components/directory/listings-dashboard/dots-menu.tsx`, and its rows are
  `TabRows` in `tab-rows.tsx` beside it. Listings' ⋮ uses the same two files, so
  the two always match.

## The list

- **Columns:** name with the photo, roles, places, views and changed. A heading
  sorts, and the server sorts the whole list. Columns drop out from the right as
  the panel narrows, so a name is never cut to make room.
- **Search** reads names and other names.
- **Filter:** role, place, Needs work, "Looked after by" (themselves, or nobody
  yet), and the days Views are counted over.
- **Select:** Set a role, Publish, Unpublish, Feature, Stop featuring, Delete.
  Set a role makes it the main one and keeps the others.
- **Needs work** means no photo, no write-up, no role, or every place closed for
  good. Only published people count. Having no place at all is not a gap, and
  nothing here stops publishing.

## New person

A dropdown with first name, last name, role and place (Tyler, 29 Dec 2026:
"should open a dropdown with name and a few essestial fields"). "It isn't
listed" asks for a place's name and address. Only a name is needed. It makes a
draft and opens it on the right.

## The person on the right

- **Fields are lines,** as a job's are, and it saves itself 700ms after the last
  change. The line under the header says "Saved", or what stops the save.
- **The photo's focus dot** is dragged onto the face. Until then a tall photo
  starts near the top, where a face usually is, and a wide one in the middle.
- **"This may be somebody you have already"** shows in amber for the same phone,
  the same website or a very close name, other names included. It only warns. It
  also says when that person asked to come down.
- **"See it as a page"** for a draft opens `/person-preview/<id>`, with a bar on
  top saying only admins can see it. The server checks the account, search
  engines are told to stay out, and the page is never kept in the public cache.
  It shows the events and posts they are on too, as the published page would.
- **Featured** has the admin's free switch, and a line for a paid spot.
- **Looked after by** names the account that holds the page and opens its claim.
- **The ⋮** holds the address part, Take off the lists, Duplicate and Delete person. A
  copy is a draft with no photo, no views and no claim.
- **Somebody with a featured checkout still open can't be deleted,** the rule for
  listings.

## Answering what waits

Each is answered in the right panel's footer, with a note back that is emailed.
A page change lists only the fields that differ, as the person's own lines with
the same icons, the old answer crossed out over the new one.

- **A claim:** Approve gives that account the page.
- **A suggestion:** "Approve" for somebody who said "This is me", which publishes
  the page. "Make a draft" for anybody else's.
- **"Reject, point to it"** shows when the person is on the site already. It
  turns the suggestion down and emails the sender the page's link. Somebody who
  said "This is me", about a page nobody looks after, gets the claim link.
- **A page change:** Approve puts it live at once.
- **A take-down:** "Take it down" makes the page a draft marked with the date.
  "Keep it up" closes the request.
- **When the email can't be sent,** the answer still stands and an amber line
  says so.

## People in other dashboards

- **An open listing has a People card.** It links a person, or makes a new one
  with this place on it. Dragging there sets the order for that listing only.
  Until somebody drags, the order is the Roles list's, then by last name.
- **The Listings filter has "Nobody linked"**: published listings with no person.
  A draft person counts as somebody.
- **An open event has a People card** (`events.md`).
