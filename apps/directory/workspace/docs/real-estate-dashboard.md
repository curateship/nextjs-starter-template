# The Real estate dashboard

Admin → Real estate, at `/admin/real-estate`. Task real-estate/01, Part 1, built 22
Dec 2026 from its mock (https://claude.ai/artifact/XNk6oztMKvdRezJBZuQKMY). What it
shares with the other dashboards is in `shared-dashboards.md`. `real-estate.md` holds
Tyler's rules and what a property does.

- **Getting to it:** no menu links to it until an admin adds
  `/admin/real-estate` in Settings, the same as every other dashboard of this
  app.
- **Where the code is:** `src/components/real-estate/real-estate-dashboard/`.
  The frame is `real-estate-dashboard.tsx`, each row is a file in `sections/`,
  and the property on the right is `real-estate-record.tsx`.
- **The address:** `src/lib/real-estate/real-estate-dashboard-search.ts`.
  Properties is the row with no `section`. The open record is `?open=`.

## The rows

- **Overview:** Needs you, Views this week, Enquiries this week and Active properties on
  top, then Ending this week and Most viewed in 30 days. Each number opens the list it
  counts.
- **Properties:** its tabs are Active, Needs you, Ended and Draft, each with its count.
  - **Active** starts with what ends soonest.
  - **Needs you** holds properties and changes somebody sent, whoever has waited
    longest first. Above them, on the first page, are the open reports that cannot wait:
    a visitor's "Looks fake" or "Unfair wording" about a property. One opens on Reports
    in Admin → Listings, where it is marked fixed or dismissed
    (`real-estate-property-page.md`), so it can't be ticked here.
  - **One that was approved and waits for its poster to pay** is there too, under
    "Waiting for the owner". It says "Approved Dec 2, 2026" and isn't counted, because it
    asks nothing of the admin.
  - **Ended** starts with the newest, and its Why column says Sold, Rented, Ran
    out, Taken down or Taken down by an admin.
  - **Draft** starts with the last saved.
  - **Search** finds the title, the address or who listed it. Filter has For sale or For
    rent, one type, and the days Views are counted over.
  - Active and Ended have a Views column: how many times the property's page
    has been opened.
  - **Select:** Set a type, Take it down and Delete. Needs you offers only Delete,
    because each property is approved on its own.
  - **Take it down and Delete ask by name:** "Delete Quay Lofts?", or "Delete the change
    to Quay Lofts?" for a change. Several keep their count. Taking one down also says when
    a waiting change is dropped with the property, and counts them for several.
- **Property types**, a row on the left: the site's own types, such as House
  or Condo. A property with none reads "None" everywhere, an agent's window included.
  Deleting one leaves its properties with none, and the question counts them first.
- **Fields:** the site's own property fields, such as "Year built".
- **Messages** has a tab for each thing visitors send: Enquiries, Viewings and Rental
  applications. They were three rows on the left until 31 Dec 2026.
- **Enquiries:** everybody who asked about a property, newest first. The
  right panel has the message, the unit asked about, whether they would like a
  viewing, and the Stage line. Filter by stage. Select: set a stage, Delete.
- **Viewings:** everybody who booked a viewing time, soonest first. Filter
  "When" swaps To come for Passed. There is no Delete: a visitor cancels their
  own, or the time is removed from the property.
- **Rental applications:** everybody who applied to rent, newest first. The
  right panel has the answers and the files, each a download. Filter by stage.
  Select: set a stage, Delete. Not going ahead is set one person at a time,
  because it asks whether to email them.

Deleting an enquiry or an application asks by the person's name.

Each of the three opens narrowed to one property from that property's own
lines, and the property's name in the right panel goes back to it. What each
record holds and how long it is kept is in `real-estate-enquiries.md`.

- **Featured properties** is in the ⋮ after the Properties tabs: the ones an admin featured
  for free and the spots agents paid for. `real-estate-featured.md` has the rules, and
  `shared-dashboards.md` what every featured list does.

## New property

The button asks for a title, For sale or For rent, and who listed it: a typed
name or one of the site's listings. It makes a draft and opens it under Draft,
where the rest is filled in.

## The property on the right

- **Details has three tabs:** General, Rooms and Page (`shared-dashboards.md` has the
  rule). Five kinds of lines share the two after General, since a fourth tab has no
  place:
  - **Rooms** has Beds, Baths and Size, then the rental's lines under a small Renting
    heading. On a building with units the tab is named Renting and holds only those.
  - **Page** has Video tour, Description and Page address, then who listed it under
    Contact, then its numbers and times under Visitors.
  - **A property that waits for an answer** is read as it was sent, so its page's
    lines are in General and the third tab is Contact alone.
- **The street address saves when its box is left, never mid-word, because each
  address saved is looked up on the map.
- **A box that cannot be saved** says why under it, and its line reads "Not
  finished" in red until it is put right. Everything else keeps saving.
- **A missing price or address** reads "Missing" in orange on a draft.
- **An active or ended property shows its numbers:** Views, then Enquiries,
  Viewings and, on a rental, Applications. Each of the last three opens its
  tab of Messages narrowed to the property.
- **An active property has a Featured line.** Its choices are Featured and
  Not featured, the admin's free switch. A spot its agent paid for shows on
  the same line as the plan's name and its last day
  (`real-estate-featured.md`).
- **Open houses and Viewing times** are two lines on a draft or active
  property, each saying how many are to come. Either opens the one dropdown
  that edits both (`real-estate-enquiries.md`).
- **The Address box holds four things:** the street address, the unit, the
  Neighbourhood and the tick "Hide the exact address". Neighbourhood lists the
  site's neighbourhoods and "Not said". Left as Not said, it fills itself in
  from the street address when the map knows the area. With the tick on, the
  Address line ends ", hidden from visitors" (`real-estate-finding.md`).
- **A rental shows its extra lines:** Units, Free from, Lease, Furnished, Pets,
  Rent includes and Apply form. A sale shows none of them. Apply form is On its
  page or Off, and the Applications line further down counts who applied.
- **Units** opens a wide dropdown with a card per unit and Add a unit. Save changes
  saves the whole list at once. A building's Rent line is not typed: it reads
  from its cheapest free unit.
- **Photos and Floor plans** are two rows of pictures under the lines, each
  saying how many of its limit are used.
- **The site's own fields** follow, one card per section.
- **The ⋮ in the footer** has Duplicate and Delete. An ended property that is shown as sold or
  rented also has **Stop showing as Sold** or **Stop showing as Rented**,
  which takes it off the Recently sold page and leaves it ended. A property from the public form also has
  "Email a new private link", which ends the links sent before
  (`real-estate-posting.md`).
- **Posted by** in Details names the agent's account, or the form poster's name
  and email followed by "through Post a property". The email is a link.
- **An agent's property has two more lines,** Brokerage and Agent's title. A
  property from the public form has neither.
- **The footer** depends on where the property is:
  - **Draft:** Publish. It is refused in words until the title, price, address
    and enquiry email are there.
  - **Active:** Mark as sold or Mark as rented, and Take it down. Each asks
    first, and says when a waiting change is dropped with it. The first has
    the unticked tick "Show it as Sold on the site."
  - **Ended:** Post again, which makes a new draft.
  - **Waiting:** Reject, which asks for an optional note, and Approve and publish. A waiting property's lines are read only.
  - **Approved and waiting for payment:** a note says what its poster owes,
    for example "waiting for its poster to pay $15". It stays under Needs
    you until the payment arrives, and its lines are read only.
- **The same address twice:** a waiting property says so when another one on
  the site has the same address and unit. The note names the other property,
  and the name is a link that opens it.
- **An active property with a change waiting** says so in a note. "A change to
  this property" is a link that opens the change under Needs you.
- **A change to an active property** shows only the lines that differ, the old
  value struck through above the new one, with Reject and Approve the
  change. Approving puts the change on the live property and adds no days.
- **A building's units are one of those lines.** Each unit reads on a line of
  its own with its rent, rooms, size and whether it is rented.
- **After an answer the poster is emailed.** When the email cannot be sent,
  the dashboard says in orange "That is saved, but the email to whoever sent it
  did not go. Tell them yourself."
- **Deleting a property that is waiting for payment** closes its Stripe page
  first. One paid for in the same moment is kept and goes up.

## After a change

- **The list is read again before the open property moves.** Deleting the open
  property opens the first row that is still there. Publishing, ending, Post
  again and Duplicate open the property under its new tab.
- **Why it waits:** the router reads a list it already has behind the scenes
  and answers at once. Without waiting, a deleted property was opened again as
  the list's first row and the panel said "That property no longer exists."
  `onChanged` in `real-estate-dashboard.tsx` asks the router to wait.
- **Why other tabs are forgotten first:** a tab seen earlier is remembered and
  drawn at once when it opens. A property just moved there was missing from the
  remembered list, so its first row opened in the property's place.
  `forgetRealEstateLists` in `load-section.ts` clears them.
- **A property opened from a link stays open past the first page.** The list
  opens its first row when only the tab, a filter or the search changed. A
  link that names the property to open keeps it (`useOpenFirstRow` in
  `section-parts.tsx`).

## Trying it

1. Open http://localhost:3015/admin/real-estate?section=overview. The widgets
   count the sample properties on Eat Drink Toronto.
2. Click Properties, then each tab.
3. Click Quay Lofts under Active, then its Units line.
4. Click Needs you, then Brick semi on Shaw Street, to see a change. It and
   Garden suite on Shaw both have a Posted by line.

`real-estate-dashboard.test.tsx` beside the code clicks through the windows,
notes and numbers above.
