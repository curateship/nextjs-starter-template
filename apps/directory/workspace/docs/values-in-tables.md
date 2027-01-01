# Values changed in the tables, and counts that open their list

## What changes where

Tyler, 1 Jan 2027: "All tables col value should be editable". A value that Details can change,
the table can change too, with the same choices and the same save. The shell's
`workspace/docs/ui/table-cells.md` says how a cell works.

| List | Changed in the table | Plain, and why |
| --- | --- | --- |
| Listings | Type, Categories | Views, Updated and Created are facts |
| Categories | Page address | Listings is a count |
| Deals | Status, Days | Views, Updated |
| Awards | Status, Opens, Closes | Questions is a count. Opens is fixed once voting has started |
| Saved lists | Visibility | The list belongs to somebody else, so the rest is theirs |
| Fields | Arrangement | Counts |
| Events | Starts, Festival, Categories, Who can find it | Views, Updated |
| Festivals | Status | Its dates come from its events |
| Jobs | Type, Pay, Closes | Applications, Views |
| Applications, Enquiries, Rental applications | Stage | What the visitor sent |
| Posts | Status, Type, Published, Categories | Views, Updated |
| Properties | Type, Price, Ends | Views. A building's price comes from its units |
| People | Roles, Places | Views, Updated |
| City tracker | Status and its day, Type, Neighbourhood | Views, Updated |
| Subscribers | Name, Status, Tags | Where they came from, Joined |
| Types and Roles | Colour, Cards | Counts |
| Needs you, requests, Invitations, Sign-ups, Viewings, Featured | Nothing | They say what somebody sent, booked or bought |

- **These ask first:** anything that puts a record on the public site or can send an email.
- **A closing day** is after today and changes only that record. A property somebody paid for
  can be given more days, never fewer.
- **An award's new closing day** moves the email that says voting ends soon. It goes seven days
  before the new day, and the link in one already sent stops matching the day it named.
- **The test:** `src/components/directory/values-change-in-tables.test.ts` fails when a column
  Details can change is drawn plain.

## A count opens its list

- **A click on a count opens exactly those records:** the listings in a category, what a section
  of fields is filled in on, the events of a festival, the posts of a series, the
  applications for a job, and what is of a type or a role. Nought is plain.
- **It opens on a tab called All,** because a count covers drafts and ended ones too. All shows
  only while it is open, and says each row's status under its name.
- **Filled in** in Filter, on all seven lists with fields, narrows a list to the records with
  something in one section. In the address it is `filled=`, with the section's saved name.
- **Two counts stay plain** where the list would be shorter than the number: a festival that
  holds single dates of a repeating event, which Events shows as one row, and a job whose
  applications were all deleted 90 days after it closed. With some left it reads "3 of 12 kept".
- **Made by** on a saved list opens the person in the CRM's Subscribers. Somebody with an
  account who never subscribed isn't in the CRM, so their name is plain.
- **The code:** `src/lib/directory/all-tab.ts`, `src/components/directory/filled-filter.ts` and
  `filledIn` in `src/server/directory/custom-sections.ts`.

## Categories

- **A parent counts what is under it,** and a listing in two of them counts once. Its list and
  Filter count the same way (`src/server/directory/category-tree.ts`).
- **A group folds** with the arrow on its heading, and the browser remembers which.
- **Name and Listings sort inside each group.** The usual order is the one dragged in the list.

## Invitations

- **Filter has Status:** Ready, Invited, Failed and Opted out. People has no Failed, because one
  that didn't go is Ready again.
- **Invited on says Never** for somebody who was not invited yet.
