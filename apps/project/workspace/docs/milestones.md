# Milestones

A milestone is a date a set of a project's tasks must be finished by. The
Milestones dashboard is opened from Milestones in the Dashboards block on a
project's page (Tyler, 16 Nov 2026: "remove the notes and milestone block and
instead create a dashboards for it").

## The list

It is the shell's own table since 1 Jan 2027, with a search, Filter, Select and
New milestone in the header.

- **Columns:** Milestone, Status (Overdue in red, Open, Done or No tasks yet),
  Tasks done as a bar with "3 of 5", and Date, red once overdue.
- **Soonest first**, and those with no date last, until a heading sorts them.
  The × on that heading goes back.
- **The date changes in its cell.** A double-click on a name renames it.
- **Finished ones are hidden** until Filter's Status shows them. Filter counts
  that as 1, so its button never looks empty while rows are missing.
- **A right-click** has Duplicate and Delete. Duplicate keeps the date and
  leaves the tasks with the first one, since a task counts toward one milestone
  at most.
- **Select** changes the date of, duplicates or deletes the ticked ones, one at
  a time, and names any that were refused.

## The open milestone

It opens on the right, drawn as an open task is. Details has its Date. The
Tasks card has "0 of 2 done", the bar and the tasks: a title opens the task on
the Tasks dashboard, and the status beside it changes there (Tyler, 16 Nov
2026: "this should be a dropdown to change status"). Duplicate and Delete are
in the footer.

- **Add task** has two parts (Tyler: "add tasks to this milestone or connect an
  existing task to it"). New task takes a title, makes the task in the project
  and hands it to me when I'm on the project. Connect a task lists the
  project's other tasks, open ones first. One in another milestone names it,
  and a click moves it here.
- **An emptied name** is refused and put back.
- **A task shows its milestone** in Details, once the project has any. Moving
  the task to another project takes it off. Duplicate keeps it, and so does a
  repeating task's next copy unless the milestone's date has passed.

## Rules

- **Up to 30 per project.** Anyone who can change the project can add, change
  or delete them. In an archived project they only read.
- **Overdue** means its date has passed with tasks still open. Tasks in the
  bin don't count.

## Where else they show

- **The Calendar tab** marks milestone days with a flag and the name.
- **The Team calendar** shows them too, with "Due dates" on. One whose tasks are
  all Done leaves it (see [Meetings](meetings.md)).
- **"Milestone due tomorrow"** reaches the project's lead in the bell, at their
  own check-in time on the work day before ("Milestone due Monday" before a
  weekend). With no lead it goes to the site admin (Tyler, 16 Oct 2026). One
  whose tasks are all Done, or in an archived project, sends nothing. Moving the
  date sends a fresh one. Time off and team holidays wait
  (`sendMilestoneReminders` in `src/server/project/reminder-jobs.ts`, claimed in
  `project_milestone_reminders`).
- **Duplicating a project** copies its milestones with no date, and keeps which
  tasks belong to each.

## Deleting one

Since 1 Jan 2027 a deleted milestone waits in the project's Bin for 30 days,
in the left ⋮, as tasks and notes do.

- **Its tasks stay in the project** and show no milestone meanwhile.
- **Bring back** gives it back its tasks, unless they were put in another one.
  It is refused while the project already has 30.
- **After 30 days** it is deleted for good.

## Where it lives

- **Screen:** `src/components/project/project-milestones.tsx` and
  `new-milestone.tsx`. The rules for where one stands are `milestoneStanding`
  in `src/lib/project/milestones.ts`.
- **Server:** `src/server/project/milestones.ts`.
- **Table:** `project_milestones`. `deleted_at` came with
  `drizzle/0194_project_milestones_bin.sql`.
