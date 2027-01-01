# The Jobs dashboard

Admin → Jobs, at `/admin/jobs`. Task jobs/01, Part 1, built 21 Dec 2026 from its
mock (https://claude.ai/artifact/Q9VufH7BGoa4CNHrDEJWWt). What it shares with the
other dashboards is in `shared-dashboards.md`, and `jobs.md` holds Tyler's rules
and what a job does.

- **Getting to it:** no menu links to it until an admin adds `/admin/jobs` in
  Settings, the same as every other dashboard of this app.
- **Where the code is:** `src/components/jobs/jobs-dashboard/`. The frame is
  `jobs-dashboard.tsx`, each row is a file in `sections/`, and the job on the
  right is `job-record.tsx`.
- **The address:** `src/lib/jobs/jobs-dashboard-search.ts`. Jobs is the row with
  no `section`. The open record is `?open=`.

## The rows

- **Overview:** Needs you, Views this week, Applications this week and Open jobs on top, then Closing
  this week and Most applied. Each number opens the list it counts. Each job in a
  widget opens on its own tab, so a closed job in Most applied opens under Closed.
- **Jobs:** four tabs, each with its count.
  - **Open** and **Closed** start with the newest date, and **Draft** with the
    last saved.
  - **Needs you** holds owners' new jobs and changes, whoever has waited longest
    first. Jobs that wait for their owner to pay are under a heading of their own
    and aren't counted.
  - Filter has Type and the days Views are counted over. Select has Set a type,
    Close and Delete. Needs you offers only Delete, because each job is approved on
    its own.
  - Its pill counts every row on the four tabs.
  - **Views** counts visits to the job's own page.
  - **The Applications column** says "Their site" for a job people apply to on
    the employer's own page, since nobody applies here.
  - **Delete** names what goes: "Delete Line cook?" for one job, "Delete 3
    jobs?" for several.
- **Applications:** everybody who applied, newest first. The stage is
  changed in its cell, and Filter shows one stage or one job. A job's Applications line opens this row with only its people.
  - **Delete** names the person: "Delete the application from Sam Lee?".
  - **An application to a closed job** has a line with the day it is deleted, with
    its résumé. That day is 90 days after the job closed, the same sum the
    background step uses.
- **Job types** is a row on the left. Deleting one leaves its
  jobs with none, and the question counts them first. Such a job reads "None"
  everywhere: the list, the right panel, the menu, an owner's window and
  the two sides of a change.
- **Fields:** the site's own job fields, such as "Smart Serve needed". It
  is the Listings dashboard's Fields row with a list of its own. Owners
  fill these in too.

## The job on the right

- **The line under Changes says why** when an open job has its pay taken off: it isn't
  saved until the pay is back.
- **A waiting job** has `Reject` and `Approve`. Reject asks first, and the note under
  it is optional and goes to the owner.
- **Posted by:** a job an owner sent has a `Posted by` line with the owner's
  name, and their email as a link. A waiting change has it too, so the
  admin knows who to ask.
- **A waiting change** shows only the lines that differ, the old answer crossed out over
  the new one.
- **The Applications line** is a button ("4 people") that opens the
  Applications row for the job. With nobody yet it is a plain line: "Nobody
  yet", or "Taken on their site" for a job with a link.
- **Same job twice:** a card on top says the place already has an open or waiting
  job with the same title, ignoring capitals and spacing. It only warns.
- **A new job** starts as a draft. People apply to the admin's own email address
  until somebody changes the Apply line.
- **The site's own fields** are folding cards under the lines, one per section.
