# The Real estate dashboard

Admin → Real estate, at `/admin/real-estate`, is one three-panel dashboard laid
out as the Jobs dashboard is (`jobs-dashboard.md`). Task real-estate/01, Part 1,
built 22 Dec 2026 from its mock
(https://claude.ai/artifact/XNk6oztMKvdRezJBZuQKMY). `real-estate.md` holds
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

- **Overview:** widgets, no right panel. Waiting properties, Enquiries this
  week and Active properties on top, then Ending this week and Most viewed.
  Each number is a button that opens the list it counts: Waiting, Enquiries or
  Active. The gap under a top widget is dragged up or down to change that widget's
  height, and the gap between two columns is dragged left or right to change the
  columns' widths. Both are saved with the site's layout. The rules are the
  shell's, in `docs/shell/admin-blocks-and-widgets.md`.
- **Properties:** four tabs, each with its count.
  - **Active** starts with what ends soonest.
  - **Waiting** holds properties and changes somebody sent, whoever has waited
    longest first. The date turns amber from three days.
  - One that was approved and waits for its poster to pay is there too. It
    reads "Waiting for payment" and "Approved Dec 2, 2026" in plain grey,
    because it asks nothing of the admin.
  - **Ended** starts with the newest, and its Why column says Sold, Rented, Ran
    out, Taken down or Taken down by an admin.
  - **Draft** starts with the last saved.
  - Search by title, address or who listed it. Filter by For sale or For rent,
    and by one kind.
  - Active and Ended have a Views column: how many times the property's page
    has been opened.
  - Select: Set a kind, End and Delete. Waiting offers only Delete, because
    each property is approved on its own.
  - **End and Delete ask by name:** "Delete Quay Lofts?", or "Delete the change
    to Quay Lofts?" for a change. Several keep their count. End also says when
    a waiting change is dropped with the property, and counts them for several.
  - Its pill counts every row on the four tabs.
- **Kinds:** the site's kinds of property, each a name and a colour, such as
  House or Condo. A property with none reads "No kind" everywhere, an agent's
  window included. Deleting one leaves its properties with no kind, and the
  question counts them first.
- **Custom fields:** the site's own property fields, such as "Year built". It
  is the Listings dashboard's Custom fields row with a list of its own.

- **In Enquiries, Viewings and Rental applications** the person and the
  property share the spare width, so the property is cut short only when the
  list has no room left (`src/lib/layout/spare-width-cell.ts`).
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

- **Featured properties:** the properties that come first on the site now:
  the ones an admin featured for free and the spots agents paid for. Columns
  Property, Plan and Ends. Filter "Show" swaps Running now for Ended ones
  too. The right panel has the plan, what was paid, when the spot ends and
  where it shows, and End the spot. Its pill counts the spots running now.
  `real-estate-featured.md` has the rules.

The Dashboards block's ⋮ hides any row but Overview and drags them into order.

## The left page

One page of blocks per site, shared by its admins, in
`directory_real_estate_pages`.

- **Dashboards:** the rows above. It cannot be deleted.
- **Needs you, while the Real estate page is switched off:** its first row
  reads "Real estate page, Switched off" with an amber dot, and counts as one
  thing waiting. Clicking the row opens the page's switch in Admin → Pages
  (`real-estate.md`, "Switched on per site").
- **Needs you:** the properties and changes that wait, longest first, with an
  amber dot from three days. Clicking one opens it under Waiting. Ahead of
  them, with a red dot, are the open reports that cannot wait: a visitor's
  "Looks fake" or "Unfair wording" about a property. Clicking one opens it on
  the Reports row of Admin → Listings, where it is marked fixed or dismissed
  (`real-estate-property-page.md`). Overview's Waiting figure counts only what
  waits for a yes or no.
- **Kinds:** clicking one narrows the Properties row to it. Clicking it again
  lets go.

## New property

The button asks for a title, For sale or For rent, and who listed it: a typed
name or one of the site's listings. It makes a draft and opens it under Draft,
where the rest is filled in.

## The property on the right

- **Fields are lines** in the panel, as a listing's are. Each opens a small
  box. The write-up opens in a window. The title is renamed by clicking the
  name in the header.
- **It saves itself** 700ms after the last change, and the line on top says Saved.
  The street address saves when its box is left, never mid-word, because each
  address saved is looked up on the map.
- **A box that cannot be saved** says why under it, and its line reads "Not
  finished" in red until it is put right. Nothing else is held back.
- **A missing price or address** reads "Missing" in amber on a draft.
- **An active or ended property shows its numbers:** Views, then Enquiries,
  Viewings and, on a rental, Applications. Each of the last three opens its
  row narrowed to the property.
- **An active property has a Featured line.** Its choices are Featured and
  Not featured, the admin's free switch. A spot its agent paid for shows on
  the same line as the plan's name and its last day
  (`real-estate-featured.md`).
- **Open houses and Viewing times** are two lines on a draft or active
  property, each saying how many are to come. Either opens the one window
  that edits both (`real-estate-enquiries.md`).
- **The Address box holds four things:** the street address, the unit, the
  Neighbourhood and the tick "Hide the exact address". Neighbourhood lists the
  site's neighbourhoods and "Not said". Left as Not said, it fills itself in
  from the street address when the map knows the area. With the tick on, the
  Address line ends ", hidden from visitors" (`real-estate-finding.md`).
- **A rental shows its extra lines:** Units, Free from, Lease, Furnished, Pets,
  Rent includes and Apply form. A sale shows none of them. Apply form is On its
  page or Off, and the Applications line further down counts who applied.
- **Units** opens a window with a card per unit and Add a unit. Save changes
  saves the whole list at once. A building's Rent line is not typed: it reads
  from its cheapest free unit.
- **Photos and Floor plans** are two rows of pictures under the lines, each
  saying how many of its limit are used.
- **The site's own fields** follow, one card per section.
- **The ⋮** shows the address part, who posted it and its status, then
  Duplicate and Delete property. An ended property that is shown as sold or
  rented also has **Stop showing as Sold** or **Stop showing as Rented**,
  which takes it off the Recently sold page and leaves it ended. A property from the public form also has
  "Email a new private link", which ends the links sent before
  (`real-estate-posting.md`).
- **Posted by** in the ⋮ names the agent's account, or the form poster's name
  and email followed by "through Post a property". A property or a change that
  waits also has a Posted by line in the panel, with the email as a link.
- **An agent's property has two more lines,** Brokerage and Agent's title. A
  property from the public form has neither.
- **The footer** depends on where the property is:
  - **Draft:** Publish. It is refused in words until the title, price, address
    and enquiry email are there.
  - **Active:** Mark as sold or Mark as rented, and Take it down. Each asks
    first, and says when a waiting change is dropped with it. The first has
    the unticked tick "Show it as Sold on the site."
  - **Ended:** Post again, which makes a new draft.
  - **Waiting:** Don't approve, which asks for an optional note, and Approve
    and publish. A waiting property's lines are read only.
  - **Approved and waiting for payment:** a note says what its poster owes,
    for example "waiting for its poster to pay $15". It stays under Waiting
    until the payment arrives, and its lines are read only.
- **The same address twice:** a waiting property says so when another one on
  the site has the same address and unit. The note names the other property,
  and the name is a link that opens it.
- **An active property with a change waiting** says so in a note. "A change to
  this property" is a link that opens the change under Waiting.
- **A change to an active property** shows only the lines that differ, the old
  value struck through above the new one, with Don't approve and Approve the
  change. Approving puts the change on the live property and adds no days.
- **A building's units are one of those lines.** Each unit reads on a line of
  its own with its rent, rooms, size and whether it is rented.
- **After an answer the poster is emailed.** When the email cannot be sent,
  the dashboard says in amber "That is saved, but the email to whoever sent it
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

1. Open http://localhost:3015/admin/real-estate?section=overview. The three
   widgets count the sample properties on Eat Drink Toronto.
2. Click Properties, then each tab.
3. Click Quay Lofts under Active, then its Units line.
4. Click Waiting, then Brick semi on Shaw Street, to see a change. It and
   Garden suite on Shaw both have a Posted by line.

`real-estate-dashboard.test.tsx` beside the code clicks through the windows,
notes and numbers above.
