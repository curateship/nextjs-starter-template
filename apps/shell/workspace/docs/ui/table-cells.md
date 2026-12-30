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
