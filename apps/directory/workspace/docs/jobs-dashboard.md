# The Jobs dashboard

Admin → Jobs, at `/admin/jobs`, is one three-panel dashboard laid out as the
Events dashboard is (`events-dashboard.md`). Task jobs/01, Part 1, built 21 Dec
2026 from its mock (https://claude.ai/artifact/Q9VufH7BGoa4CNHrDEJWWt).
`jobs.md` holds Tyler's rules and what a job does.

- **Getting to it:** no menu links to it until an admin adds `/admin/jobs` in
  Settings, the same as every other dashboard of this app.
- **Where the code is:** `src/components/jobs/jobs-dashboard/`. The frame is
  `jobs-dashboard.tsx`, each row is a file in `sections/`, and the job on the
  right is `job-record.tsx`.
- **The address:** `src/lib/jobs/jobs-dashboard-search.ts`. Jobs is the row with
  no `section`. The open record is `?open=`.

## The rows

- **Overview:** widgets, no right panel. Waiting jobs, Applications this week and
  Open jobs on top, then Closing this week and Most applied. Each number is a
  button that opens the list it counts. Each job in a widget
  opens on its own tab, so a closed job in Most applied opens under Closed.
  The gap under a top widget is dragged up or down to change that widget's
  height, and the gap between two columns is dragged left or right to change the
  columns' widths. Both are saved with the site's layout. The rules are the
  shell's, in `docs/shell/admin-blocks-and-widgets.md`.
- **Jobs:** four tabs, each with its count.
  - **Open** and **Closed** start with the newest date, and **Draft** with the
    last saved.
  - **Waiting** holds owners' new jobs and changes, whoever has waited longest
    first. The date turns amber from three days.
  - Search, Filter (one kind), and Select: Set a kind, Close and Delete. Waiting
    offers only Delete, because each job is approved on its own.
  - Its pill counts every row on the four tabs.
  - **The Applications column** says "Their site" for a job people apply to on
    the employer's own page, since nobody applies here.
  - **Delete** names what goes: "Delete Line cook?" for one job, "Delete 3
    jobs?" for several.
- **Applications:** everybody who applied, newest first. Filter shows one stage or
  one job. A job's Applications line opens this row with only its people.
  - **The person and the job share the spare width**, so the job is cut short
    only when the list has no room left (`src/lib/layout/spare-width-cell.ts`).
  - **Delete** names the person: "Delete the application from Sam Lee?".
  - **The footer** of an application to a closed job gives the day it goes:
    "Deleted on Mar 21, 2027, with the résumé." That day is 90 days after the
    job closed, the same sum the background step uses.
- **Kinds:** the site's kinds, each a name and a colour. Deleting one leaves its
  jobs with no kind, and the question counts them first. Such a job reads "No
  kind" everywhere: the list, the right panel, the menu, an owner's window and
  the two sides of a change.
- **Custom fields:** the site's own job fields, such as "Smart Serve needed". It
  is the Listings dashboard's Custom fields row with a list of its own. Owners
  fill these in too.

The Dashboards block's ⋮ hides any row but Overview and drags them into order.

## The left page

One page of blocks per site, shared by its admins, in `directory_job_pages`.

- **Dashboards:** the rows above. It cannot be deleted.
- **Needs you:** the jobs and changes that wait, longest first, with an amber dot
  from three days. Pressing one opens it under Waiting.
- **Kinds:** pressing one narrows the Jobs row to it. Pressing it again lets go.

## The job on the right

- **Fields are lines** in the panel, as a listing's are. Each opens a small box.
  The description opens in a window. The title is renamed by clicking the name
  in the header.
- **It saves itself** 700ms after the last change. The line on top says "Saved", or
  what is stopping the save. An open job with its pay taken off is not saved,
  and that line says why.
- **A deleted record leaves the list at once and the first row opens.** It
  works the way the Listings dashboard does it, for jobs, for applications and
  for a job or change that was rejected (`listings-dashboard.md`, "The right
  panel").
- **A waiting job** has `Reject` and `Approve and publish`. Reject asks for a
  note, which is optional and goes to the owner.
- **Posted by:** a job an owner sent has a `Posted by` line first, with the
  owner's name and their email as a link. A waiting change has it too, so the
  admin knows who to ask.
- **A waiting change** shows only the lines that differ, drawn as the job's own
  lines with the same icons: the old answer crossed out over the new one. Its
  button is `Approve the change`.
- **The Applications line** is a button ("4 people") that opens the
  Applications row for the job. With nobody yet it is a plain line: "Nobody
  yet", or "Taken on their site" for a job with a link.
- **Counters:** Employer, Street address, Link, Send applications to and Question
  each count their characters as they are typed. The title in the header has
  no counter, because the header belongs to the shell; a name that is too long
  is refused with a message.
- **Same job twice:** a card on top says the place already has an open or waiting
  job with the same title, ignoring capitals and spacing. It only warns.
- **A new job** starts as a draft. People apply to the admin's own email address
  until somebody changes the Apply line.
- **The site's own fields** are folding cards under the lines, one per section.
