# Changing a value in a table

Tyler, 30 Dec 2026: "ALL tables col fields should be editable not just inbox
table". A click on one of these opens its choices and never the row. What is
picked shows at once, and goes back if the save is refused.

| Table | Changed in the table | Facts, which stay plain words |
| --- | --- | --- |
| Users | Role, Status, Plan (grants one), Tags | Email, Joined |
| Feedback | Type, Status | Author, Created, Replies, Votes |
| Pages | Shown to | Address, Visits |
| Announcements | Kind, Shows on, Starts, Ends | |
| Workspaces | Address, Status | |
| Inbox | Status, Tags, Follow up | Email, When |
| Leads | Company, Status, Value | Email, Added |
| Subscribers | Status, Tags | Opened, Added |
| Automations | Live, with its Run, pause and stop buttons | Steps, Next run, Updated |

Media library, Broadcasts, Templates, Sequences, System emails and Waiting on you
have only facts: a broadcast's status changes by sending it, and a file's type
and size are the file's own.

- **A name opens its record.** It is renamed in the right panel.
- **They save as Details does.** Changing somebody's role or status, or granting a
  plan, emails them from here too. The "i" in Details says so.
- **Two quick changes to one row are both kept.** Workspaces, Feedback and
  Announcements save the whole row, so their saves go one after another and each
  carries what the one before it changed (`lib/hooks/use-row-saves.ts`).
- **Your own role and status are plain words in Users**, because one wrong click
  would shut you out of Admin. Details still changes them.
- **Some can't be changed on every row.** A page that can't be switched off, and the
  status of an account waiting to be deleted, are plain words.
- **An announcement with unsaved changes open on the right** asks before the table
  changes it, because the panel then starts again from what was saved.
- **The narrower the middle, the fewer columns.** A value whose column is hidden is
  in Details.
- **On a phone the name has the whole table.** One value marked `narrow`, such as a price
  or a day, stands under it and is read whole. The line after it is cut first.

## How a cell works

- **A value that can change has a small arrow** when the row is pointed at, and on a phone
  always. One that can't is plain words, and can say why when it is pointed at (`why`).
- **A cut value shows in full** when it is pointed at. That wins over the reason.
- **A click opens a small box in place:** a list to pick from, a day, a typed word or a
  few boxes together. From 12 choices up the list has a search.
- **The keyboard:** the arrows move between cells, and Enter opens one. In a typed cell
  Enter saves and goes down a row, and Escape puts the old value back.
- **Right-click** has the same changes as the cells.
- **A refused save** puts the old value back and names the record. When the connection was
  lost the message has Try again.
- **A changed row stays where it is** until the list is read again, so it doesn't jump away.
- **Something that publishes or can send an email asks first,** in the same box.
- **The name keeps 220px** before any column shows. Then columns show in their order for
  as long as there is room, and keep their width from tab to tab.
- **Columns back to the start** is in the ⋮ at the end of the headings.
- **A row has no cog** where the cog would do what a click on the row does. A page with a
  dashboard of its own still has one.
- **Select** (called Mass select until 1 Jan 2027) can take every row that matches, over
  all the pages, for a change that can be put back. Delete stays one page at a time.
