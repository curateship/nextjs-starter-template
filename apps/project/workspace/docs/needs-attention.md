# Needs attention and workload

Two "/" blocks on a team's page, the Team dashboard's left panel, beside the
Check-ins block, for whoever runs the team. They were tabs in the right panel
until 7 Nov 2026, when the right panel became the open task (Tyler:
"checkins, workload and attention becomes blocks for the left panel"). Every mark that says something is wrong already exists
on its own task; these put them in one place.

## Needs attention

For the site admin only. Tyler chose it on the Team dashboard, rather than a
page of its own, on 10 Oct 2026. The block is "Attention" in the "/" list. On
the page it draws only for the site admin; a member reading the team's page
sees nothing in its place.
The same tasks, with the same headings, are the middle panel's **Needs you**
tab on the site admin's Team dashboard since 1 Jan 2027, drawn as the task
table, with a Why column that says how long and answers it (see
[My dashboard](my-dashboard.md#the-needs-you-tab)).

- **Six kinds, grouped:**
  - **Stuck**, from the day it is marked Stuck, because someone can't carry
    on. Tyler's rule (11 Oct 2026), replacing the first version's 2-day wait.
  - **Handed over, not accepted** after at least one of the team's work days.
  - **Waiting for review**: Done, and still waiting for its reviewer to
    confirm it or send it back, after at least one of the team's work days
    (Tyler, 16 Oct 2026). Confirming or sending it back takes it off.
  - **Picked on 3 days or more** and still not Done (the same mark as
    "Picked on 4 days" on the task).
  - **Overdue**: past its due date and not Done.
  - **Untouched**: open and not touched for 14 days, with no change or
    message in that time, so a task everyone forgot comes back
    into view (Tyler, 20 Oct 2026, 14 days for every team, with no setting).
    A task snoozed until a later day stays off until that day. "Touched" is
    the task's own change time or its newest History row, whichever is later
    (`lastTouched` in `team-running.ts`).
- **One card per kind**, as Tyler drew it on 16 Oct 2026
  (`assets/pasted-image-1792198368279821000.png`), in this order: Overdue,
  Stuck, Handed over not accepted, Waiting for review, Picked on
  3+ days, then Untouched, added 20 Oct 2026. Each has a coloured dot and
  its count.
- **Each row** is the task's title, then whose it is ("Ben Tester → Sam
  Owner" for a review, naming the reviewer) and how long at the end ("7
  days" in red when overdue, "Stuck 6 days", "24 work days"), longest first.
  It opens the task in the right panel, and a screen reader hears the whole
  sentence ("Waiting for Sam's review for 2 work days").
- **A fixed task leaves the list**, because it is worked out again every time
  the page opens and every time another task opens in the right panel. The old
  rows stay on screen until the new ones arrive. Workload reloads the same
  way.
- **How long, for older tasks.** It reads each task's history rows. A task
  marked Stuck or handed over before those were written down (11 Oct 2026)
  counts from its last change or from when it was made.
- **What it leaves out:** Done tasks (except those waiting for review), archived projects, the bin, and "Just me"
  tasks, which only their person can see.
- **A stuck task always says Stuck.** Blocked is only for a person's check-in.
- **The bell gives the numbers, this gives the names.** The site admin's morning
  notice ("5 of 6 checked in, 1 blocked") is in
  [The morning check-in](morning-check-in.md#the-teams-morning).

## Workload

For everyone, to see who has room before handing out more work.

- **For each person:** Open, Doing, Stuck, Overdue and This week (due today
  and the next seven days), across every project, as five figures in a white
  strip under their name (Tyler's drawing, 16 Oct 2026). A zero is grey;
  Stuck and Overdue above zero are red. Clicking a figure lists those tasks,
  and each opens in the right panel.
- **Only what the viewer can see.** The site admin sees every shared
  project, as everywhere else; a member sees counts and tasks from their own
  projects only. "Just me" tasks never count.
- **Busiest first**, by open tasks.
- **No hours.** The task clock was removed on 6 Nov 2026 (Tyler: "remove the steps, timer and tags feature").
- **One client's work.** With a client picked in the client choice beside the Workload heading, at the
  top of the block, only that client's projects count, or those with no client
  (Features 16 Oct; see Clients in
  [Projects and tasks](projects-and-tasks.md#clients)). The same choice
  narrows the calendar's due dates.
- **Both blocks keep up by themselves.** A change anywhere on the team loads
  Attention and Workload again (see Live updates in
  [Task chat](task-chat.md#live-updates)).
- **The same Open count shows in every hand-to picker**, beside each name,
  with "Away until Dec 4" for anyone on time off today, so nobody hands work
  to someone on holiday or already swamped (`loadPeopleRoom` in
  `team-running.ts`). See Handing a task over in
  [Projects and tasks](projects-and-tasks.md#handing-a-task-over).

## Where it lives

- **Rules:** `loadNeedsAttention` and `loadWorkload` in
  `src/server/project/team-running.ts`.
- **Screen:** `src/components/project/team-work-panels.tsx`, drawn as blocks by
  `src/components/project/notes/team-blocks.tsx`.
