# Projects and tasks

## Who sees a project

- **Only the site admin makes projects** (Tyler, 16 Oct 2026: "only I
  create projects"): New project, Copy project and Archive show to the site
  admin alone on the Projects page, and the server refuses anyone else. A
  new project starts with nobody on it; the site admin adds people in
  Project settings.
- **Only a project's members see it.**
- **The site admin sees every project**, "Just me" lists included, without
  being listed as a member, and isn't made a member of the projects they
  create. That way no project can be left with nobody able to open it.
- **Every team's projects on one page.** Tyler, 19 Oct 2026: "Admin sees all
  project. The project dashboard can have a filter by team dropdown." The
  site admin's Projects table has a Team column and a Team row in Filter,
  "All teams" then each team by name, kept in the address (`?team=<id>`) so a
  reload or a pasted link keeps it. Employees are on one team and see
  neither. New project asks which team, starting on the filter's team.
- **The toolbar's order:** the search first (Tyler, 19 Oct 2026), then
  Archive for ticked rows, Filter and New project.
- **One Filter button, not a dropdown per filter.** Tyler, 16 Nov 2026:
  "change the 2 dropdown into a filter instead". Team, Client and Category
  are rows in Filter's dropdown, each a label and its choice, with Group
  under a line and Clear at the foot, the same frame the other dashboards
  use (`FilterPopover`). A row shows only when there is something to pick
  in it or it is still set. The button counts the filters set ("Filter 1");
  grouping is not counted. Clear resets all four. There is no save button,
  as this table has no saved views.
- **Search** matches a project's name or its client. When the search and the
  filters leave nothing, a Clear button under the message empties them all.
- **Filter is remembered.** Tyler, 16 Nov 2026: "can you make it remember
  my filter?". Team, Client, Category and Group are kept in the address
  (`?team=`, `?client=`, `?category=`, `?group=client`, with `-` for "No
  client" and "No category"), and this browser remembers the last ones,
  once per person and per site. Arriving at a bare `/projects`, from the
  left menu or a bookmark, goes straight back to them before the list
  loads. A link that sets any of them wins and becomes the new memory.
  Clear forgets them. A remembered client or category no project has any
  more still shows as picked, so it can be cleared, and an empty table then
  says "No projects match that search or filter." The search box, the
  Active/Archived tab and the sort are not remembered. The code is
  `src/lib/project/projects-filter.ts`, the same shape as the shell's
  `dashboard-place.ts`, which also opens a first record that a table has
  none of.
- **A project's settings are the site admin's alone** (Tyler, 16 Oct 2026:
  "Employees dont even see the settings cog or page. Only admin see it"):
  the name, colour, due date, Doing limit, client, members,
  lead, "Everyone on the team", status rule and Archive.
  Employees see no cog, and the server refuses each
  one: "Only the site admin changes a project's settings."
  (`requireProjectSettings` in `src/server/project/access.ts`). A person's
  own "Just me" list keeps its settings in their hands.
- **Everyone on a project works in it**: tasks, milestones, chat and
  files.
- **A project you can't see answers like one that doesn't exist.** Guessing a
  project's or task's id from another team gets "doesn't exist or you can't
  see it", never the record.
- **Archived projects are read-only.** Archive from Project settings (the ⋮
  on the project page) or from the Projects table. Bring back undoes it. The
  details panel tells the site admin "Bring it back from Project settings to
  work on it." and an employee "The site admin can bring it back."
- **An empty Members card** says "Nobody is on this project." and adds
  "Invite a teammate so tasks can be handed to them." only when Invite is
  there to do it.
- **Everyone on the team.** A switch in Project settings puts every
  teammate on the project, and anyone who joins the team later, by invite or
  by the join link, goes on it as they join. Turning it on first asks "Show
  this project to everyone on the team?", because they all see its tasks,
  chat and files. While it is on, Invite, Remove and Leave are gone from the
  Members card and the server refuses them. Tyler left this choice to me on
  15 Oct 2026, so it is the default: a project that says it includes
  everyone really does. Turning it off keeps everyone on as an ordinary
  member, who can then be taken off by hand. Leaving the team still takes
  someone off every project, this one included. Saved in
  `project_projects.whole_team`; the join step is `joinWholeTeamProjects` in
  `src/server/project/whole-team.ts`.

## Copying, due dates and progress

- **The Projects table's columns** are Project, Team (site admin only),
  Progress, Status, Lead, Open tasks and Actions. Tyler took off the Stuck
  and Members columns on 19 Oct 2026.
- **No Time column.** The task clock was removed on 6 Nov 2026 (Tyler: "remove the steps, timer and tags feature"). The table has no Columns menu since.
- **A Projects row's actions**, for the site admin: the pin, Copy, Archive
  (or Bring back), then a cog that opens the project's settings over the
  table, the same window as the project page's cog (Tyler, 19 Oct 2026:
  "there should be a cog icon to open up setting"). The open project is kept
  in the address as `?settings=<id>`, so a save shows at once and Escape or
  Done takes it away. The cog spins until the window has loaded. An employee
  sees only the pin, and a "Just me" list has no cog.

- **Copy project**, from the copy button on a Projects row (the project
  page has none, Tyler's choice, 11 Oct 2026), asks for a new name, starting as "Copy of Website launch", selected,
  so typing replaces it and Copy project works at once. It makes a project
  from the old one: its
  page, colour, milestones (with no dates) and every task
  not in the bin, in the same order, with their milestone and priority,
  and the project's category. The status, lead and client stay behind. Every task starts To do with
  nobody assigned and no due date (Tyler's choice, 10 Oct 2026). People,
  chat, files and history stay behind. Only
  the site admin copies, and the copy starts with nobody on it, like a new
  project; the New project and Copy project windows both say "Nobody is on it
  yet. Add people from its settings." The page opens on the copy.
- **A project's due date** sits in Project settings (the ⋮) and saves the
  moment one is picked (Tyler, 11 Oct 2026: "the due date should be in the
  settings cog"). Clear takes it off.
- **Progress** reads "14 of 20 done" with a bar, in the Projects table's
  Progress column. The project's due date sat under it until Tyler took it
  off on 19 Oct 2026; it is still set in Project settings. The project page's
  details panel has no task counts (Tyler removed them 11 Oct 2026). Done
  counts Done tasks; To do, Doing and Stuck are open; Archived tasks and
  tasks in the bin don't count.

## Project status

So anyone scanning the Projects table sees which jobs are falling behind,
worked out from the tasks rather than typed in. Tyler, 19 Oct 2026: "Add an
automated status here that if there's a certain amount of tasks past due date
then give it a status like 'reddot Behind' or '(green) On track' and remove
this manual status feature", and "Let me setup what constitute certain status
like behind, on track or slowing down."

- **Three statuses from late tasks.** On track (green), Slowing down (amber)
  and Behind (red). A late task is one that isn't Done and whose due date, or
  "Due by" time, has passed: the same tasks whose due date shows in red.
- **The site admin sets the numbers per project** in Project settings'
  Status card: "Slowing down from" and "Behind from", in late tasks, side by
  side at their own width. They
  start at 1 and 3, so 0 late is On track, 1 or 2 is Slowing down and 3 or
  more is Behind. Each is a whole number from 1 to 99 and saves when its box
  is left. Behind can't start below Slowing down ("Behind has to start at the
  same number of late tasks as Slowing down, or more."); the two may match,
  and then Slowing down never shows.
- **Where it shows:** as its dot alone, right after the project's name in the
  left panel's header (Tyler, 5 Nov 2026: "Remove the status and just place
  the dot indicator here"). Pointing at the dot says "Behind · 3 late", and
  that is also its name for a screen reader. In the Projects table's Status
  column it is "● Behind · 3 late". The count is
  left off while nothing is late. Sorting by Status puts Behind first, then
  the most late tasks. A "Just me" list has no status.
- **Counted on the reader's own clock**, in the browser, the same way as the
  red due dates, so the two never disagree. The Projects table is sent each
  project's open tasks due by tomorrow in UTC, since no later one can be late
  for anyone yet.
- **Nobody is told when it changes** (Tyler's choice, 19 Oct 2026). The
  "Changed a project's status" notice switch is gone from My settings; a
  choice already saved for it is kept, unread.
- **The old manual status is history.** Until 19 Oct 2026 the site admin set
  On track, At risk or Off track with a line of why, and everyone on the
  project heard it in the bell. Those values stay saved in
  `project_projects.health`, `health_note`, `health_by_user_id` and
  `health_at` (`drizzle/0117_project_more_for_projects.sql`), nothing writes
  them any more, and nothing shows them. The Activity tab still lists the old
  changes ("Priya set the project's status to At risk"), and old notices
  stay in the bell.
- **Saved** in `project_projects.slowing_at` and `behind_at`
  (`drizzle/0122_project_pace_rule.sql`). The rule is
  `src/lib/project/project-pace.ts`, where it is called "pace" so it never
  mixes with the old status or a task's; the mark is `project-pace.tsx`.

## The lead

So every project has one person answerable for it.

- **One member is the lead.** The crown on a row of Project settings'
  Members card names them, and pressing it on the lead's row takes it off.
  The lead's row says "Lead". Their name shows in the Projects table's Lead
  column. The project page's left panel showed it in a Details card until
  9 Nov 2026 (Tyler: "remove the details card").
- **Anyone who can change the project picks the lead.** Members keep every
  right they had; the only thing the lead adds is who sets the status.
- **The lead hears every Stuck, unblocked and Done** on the project, as if
  following every task, and not the chat (Tyler, 15 Oct 2026). Someone who
  is the lead and also handed the task out, or follows it, still gets one
  notice for one change.
- **A lead who leaves the project, or the team, leaves it with no lead.**
- **Saved** in `project_projects.lead_user_id`.

## Milestones

So a long project shows whether it's on time well before its end date.

- **A dashboard of their own** (Tyler, 16 Nov 2026: "remove the notes and
  milestone block and instead create a dashboards for it"). Milestones in
  the page's Dashboards block (see "The project page's dashboards") puts the
  milestones in the middle panel, under a header with the flag,
  "Milestones", a search box and New milestone.
- **A table** (Tyler, 16 Nov 2026: "add proper table to both notes and
  milestones"), the shell's `CrmTable` as on the CRM and Admin: each row is
  its dot (red overdue, amber open, green done, grey with no tasks), the
  name, Status (Overdue in red, Open, Done or No tasks yet; it sorts most
  urgent first), Tasks done as a bar with "3 of 5", the date (red once overdue), and
  a cog and a bin, which asks first. Soonest first and the ones with no date
  last, until a column heading sorts them. The open row has the sliding bar
  before its name. Tasks done drops out as the middle narrows. Pressing a row opens it on the right, and the
  address keeps it (`?milestone=`). They were a block on the page from 9 Nov
  2026, and a card at the foot of the left panel from 15 Oct 2026 before
  that.
- **The open milestone, on the right**, is drawn as the other apps' right
  panels are, Travel's open activity and Promo's open item (Tyler, 16 Nov
  2026: "not following ui standard", then "look at the other apps right panel
  and do it again"). The header is the flag in its square, the name, the ⋮
  and the button that hides the panel. The name is a box to rename it in,
  as the open task's title is (Tyler, 16 Nov 2026: "clicking on the title
  for note and milestone i should able to edit it too like this tasks"):
  Enter or leaving it saves, and an emptied one goes back with "Give the
  milestone a name." The ⋮'s Name box follows it, so neither saves an old
  name over the other. An archived project's name reads only. The ⋮ is the task's own menu look
  ("there needs to be a 3 dotted dropdown for these options to go in there"):
  a General tab, a Milestone group with Name (a box that saves as it's left,
  with Saving… then Saved under the group) and Date (a calendar that saves on
  a pick), then Delete milestone in red, which asks first. The body is a
  Tasks card with "0 of 2 done", the bar, its tasks, and Add task. A task's
  title opens it on the Tasks dashboard, and its status is the List's own
  status dropdown, so it changes there, Stuck asking why first (Tyler, 16
  Nov 2026: "this should be a dropdown to change status"). Where the
  milestone stands is in the table's Status column, not in the panel
  ("remove ... and put the status on the table instead"). It is never empty: with none picked it
  shows the first, and a project with none says how to add one. An archived
  project shows it with no ⋮ and no Add task.
- **Add task** ("there should be an "Add task" button to add tasks to this
  milestone or connect an existing task to it") opens a box of two plain
  parts, with no grey behind them ("remove bg"). New task takes a title and makes the task in the project, counting
  toward this milestone and handed to me when I'm on the project, as New task
  does. Connect a task lists the project's other tasks, open ones first,
  searchable by title; clicking one moves it into this milestone. One in
  another milestone names it, "In Launch", cut with "…" when long, and leaves
  it, since a task counts toward one at most.
- **New milestone** opens a dropdown with the name and the date, and a line
  saying how tasks get into it: Add task on the milestone, or Milestone in a
  task's ⋮. The new one opens on the right. Anyone who can change the project can add, change
  or delete them, up to 30 per project.
- **Each reads "3 of 5 done, Nov 15"** with a bar, and turns red with
  "Overdue" once its date has passed with tasks still open. Tasks in the bin
  don't count, and a milestone with no tasks reads "No tasks yet".
- **A task shows its milestone** as a row of its own in the task's ⋮,
  Milestone, under Priority (Tyler, 16 Nov 2026: "theres no connections in
  tasks from milestone. Shouldnt we have an option in here that shows the
  milestone it connected to?"), shown once the project has milestones.
  Picking one there, or No milestone, saves at once. Until then it was a
  field inside the Plan card, which no longer holds it in the ⋮ and no longer
  names it in the Plan row. A task belongs to at most one. Moving a task to
  another project takes it off; Duplicate keeps it; a repeating task's next
  copy keeps it, unless the milestone's date has already passed (see
  [Repeating tasks](repeating-tasks.md)).
- **Right-click a milestone** (Tyler, 16 Nov 2026: "Milestone is missing
  right click to delete and duplicates as well") for Mass select, Duplicate
  and Delete. Mass select comes first, as on the task List's right-click
  (Tyler, 16 Nov 2026: "right clicking does not show mass select"). It
  turns the tick boxes on with this milestone ticked, and reads "Hide
  select" while they are on.
  Duplicate makes "Launch (copy)" on the same date and opens it. Its tasks
  stay with the first, since a task counts toward one milestone at most.
  Delete asks first, as the bin does.
- **Mass select** (Tyler, 16 Nov 2026: "Add mass selection delete fucntion
  for both milestone and notes"): Select in the header, after the search,
  shows a tick box on each row and a tick-all box in the heading, as the
  task List's does. Ticked rows make the "N selected" button left of the
  search, whose menu has Delete, asking "Delete 3 milestones?" first.
  Ticks on rows the search hides are left out. Turning Select off clears
  the ticks.
- **Deleting a milestone** leaves its tasks where they are, counting toward
  none.
- **The Calendar tab marks milestone days** with a flag and the name.
- **The Team calendar shows them too**, with "Due dates" on, beside the
  project's own due date (see [Meetings](meetings.md), "Due dates on the
  calendar"). A milestone whose tasks are all Done leaves it.
- **"Milestone due tomorrow" reaches the lead** in the bell, at their own
  check-in time on the work day before ("Milestone due Monday" before a
  weekend), with "Launch · Website" under it, opening the project. With no
  lead it goes to the site admin (Tyler, 16 Oct 2026). A milestone
  whose tasks are all Done, or in an archived project, sends nothing. Moving
  the date sends a fresh one. Time off and team holidays wait, as for tasks.
  Each send is claimed in `project_milestone_reminders`
  (`drizzle/0118_project_features_16_oct.sql`) by `sendMilestoneReminders`
  in `src/server/project/reminder-jobs.ts`.
- **Copy project** copies milestones with no date, the same rule
  as tasks, and keep which tasks belong to each.
- **Saved** in `project_milestones` and `project_tasks.milestone_id`. Rules
  in `src/server/project/milestones.ts`; the dashboard's middle and right
  panels are `project-milestones.tsx`.

## Clients

So an agency with many projects for a few clients finds things fast.

- **A Client field in Project settings**, picked from the clients already
  used on projects I can see, or typed new ("Use "Hart Dental""). A name
  differing only in capitals picks the one already used, so a client never
  splits into two groups. It is a name, not a client record with contacts.
- **The Projects table** shows the client under each project's name, and
  Filter has a Client row once any project has one: All clients, each
  client, No client. Filter's Group row, under a line, picks "No grouping"
  or "By client". Grouped, clients run A to Z with "No
  client" last, each under its own heading row, and starred projects still
  come first inside each group.
- **Narrowing to one client** (Features 16 Oct). A Client choice in My
  dashboard's Filter, on the Team dashboard's Workload tab and in the Team
  calendar's view menu (with Due dates on) shows only that client's projects,
  or those with "No client". Names match ignoring capitals and spaces at the
  ends, and only clients of projects the person can see are listed. The
  choice lives in the page's address (`?client=`), so a pasted link keeps it,
  and on the Team dashboard one choice covers both the calendar and
  Workload. A saved view on My dashboard keeps it (Tyler, 16 Oct 2026). A
  project page has no Client filter, since all its tasks share one client.
  The matching is `src/lib/project/clients.ts`; the list of names is
  `visibleClients` in `src/server/project/clients.ts`.
- **Saved** in `project_projects.client`.

## Categories

Tyler, 2 Nov 2026 (Misc 5): "Add category selection and creation for
projects and add the filter dropdown in dashboard". He picked one list for
the whole site and the filter on the Projects page.

- **A Category field in Project settings**, under Client. It is the Client
  picker with other words: pick a category already used, or type a new name
  and press Enter or "Use "Marketing"". A name differing only in capitals
  picks the one already used. "No category" takes it off.
- **One list for the site.** A category made on any team's project is offered
  on every team's, unlike clients, which are each team's own. Only the site
  admin changes Project settings, so only they are sent the list
  (`siteCategories` in `src/server/project/clients.ts`). A category no
  project uses any more drops off the list by itself, so there is nothing to
  delete.
- **The Projects page's Category row** sits in Filter under Client once any
  project has a category: All categories, each category, No category. It
  narrows the table like Client and is kept until the page is left.
- **Saved** in `project_projects.category`
  (`drizzle/0142_project_category_links_pins.sql`).

## The project's page

Tyler, 5 Nov 2026: "Remove the discription. Remove this discription and links
feature", then "Where the avatar used to be. Add the tiptap editor with a
couple of blocks like a links block and call out block".

- **The description and the links are gone**, from the left panel, New
  project and Project settings, and their columns with them
  (`drizzle/0144_project_no_description_or_links.sql`). Project held only
  test data, so nothing was kept.
- **In their place** the left panel is the project's page: the notes editor
  with its "/" blocks, the new Links block and Callout among them, less File
  and the Video or Promo card, which belong to a task. The Dashboards block
  is always on it (see "The project page's dashboards"). How the blocks work
  is in [Notes and the "/" blocks](notes-and-blocks.md).
- **The site admin writes in it**; it saves 700ms after the last letter and
  when it's left. Everyone else, and an archived project, reads it, the
  Dashboards block and all. A "Just me" list has no page. "/" opens the list
  of blocks.
- **Lock blocks.** The ⋮ menu's General tab ends in Lock blocks, in its
  footer under a line as on the shell's left page ⋮ (it read Lock page until
  11 Nov 2026). It makes the page read only for everyone, the site admin
  included, until Unlock blocks (Tyler, 5 Nov 2026: "add a function here to lock the tip
  tap"). Links still open, folds still fold for each reader, and ticks can't
  change. The server refuses a save to a locked page with "This page is
  locked. Unlock it from the ⋮ at the top of the panel to change it." An
  archived project can't be locked or unlocked.
- **Copy project** copies the page and whether it is locked.
- **Saved** in `project_projects.notes` and `notes_locked`
  (`drizzle/0146_project_page_lock.sql`, `src/components/project/project-page-notes.tsx`).

## The project page's dashboards

Tyler, 16 Nov 2026: "I want to remove the notes and milestone block and
instead create a dashboards for it. Also need to create a fixed block for
link dashboards. The currant link now is Tasks, Notes, Milestone."

- **The Dashboards block** is on every shared project's page, with a row each
  for Tasks, Notes and Milestones and a count in each row's pill: the
  project's tasks, its notes and its milestones. It is drawn the shell's way
  (`DashboardsRows`, as on Admin and the CRM): names grey, the one showing
  dark with a small bar growing in before it, and the switch made once the
  bar has grown.
- **Picking one keeps the left page** and changes the middle and right
  panels: Tasks is the task list and the open task, as before; Notes is the
  notes and the open note ([Project notes](project-notes.md)); Milestones is
  the milestones and the open one (see Milestones). On a phone the tabs take
  the dashboard's names.
- **A shut side panel comes back from the middle's header** on all three:
  the left one from the button at the header's start, the right one from
  the button at its end ("Show the task", "Show the note", "Show the
  milestone"). Tyler, 16 Nov 2026: "the uncollapsible icon is missing in
  project page"; Notes and Milestones had only the left one.
- **The block is fixed.** It is never in the "/" list, the editor refuses to
  delete it (Backspace, cut, select all and delete), and a page saved without
  it, or an empty one, gets it back at the top (`cleanNoteBody` with
  `withFixedBlock`). Everyone who reads the page has it, since it is the only
  way to Notes and Milestones.
- **Its ⋮** (Tyler, 16 Nov 2026: "missing 3 dot dropdown to move block up and
  down as well as hide/unhide items") lists Tasks, Notes and Milestones, each
  with an eye that hides or shows its row and a grip that drags it into a new
  order, then Move up and Move down where there is a line or block on that
  side. It has no Delete block. Both are kept on the block, in the page, so
  everyone on the project sees the same rows; the dashboard showing keeps its
  row while hidden. Only the site admin changes them. On a locked page they
  still can: the change unlocks the page, saves it and locks it again, as the
  shell's locked pages move their blocks.
- **It replaced two blocks.** The Milestones block (9 Nov 2026) and the Notes
  block (15 Nov 2026) are no longer offered, and a page saved with them
  drops them. Their lists are the two dashboards now.
- **The address says which dashboard**: `?section=notes` or
  `?section=milestones`, with nothing for Tasks. An address without it goes
  by what it opens, so older links still land: a # link's `?note=` opens
  Notes, `?milestone=` Milestones, and `?task=` or a chat notice Tasks. The
  open task stays in the address on the other two, so going back to Tasks
  shows it again.
- **The last one comes back.** Opening a project from a bare address, as from
  the Projects list, shows the dashboard last open on it in this browser.
- **A "Just me" list** has no page and no Dashboards block, so it stays on
  Tasks. Only a # link to one of its notes opens its Notes dashboard.
- **Where it lives:** `notes/project-page-blocks.tsx` draws the block,
  `project-workspace.tsx` picks the panels, `src/lib/project/project-sections.ts`
  reads the address, and the route's `beforeLoad` brings the last one back.

## Project templates are gone

Tyler, 28 Oct 2026 (Misc 4): "We need to remove the project templates feature
too, its redeundent". Copy project starts a project from another one, with
the same plan: colour, page, milestones, and tasks with their priority.
Save as template left
Project settings, "Start from" left New project, and the Project templates
card left Team settings. Migration `drizzle/0134_project_drop_templates.sql`
dropped `project_templates`, since no real project had used one ("there is
no real project here so nothing need to be kept"). The plan Copy project
reads and writes is in `src/server/project/project-plans.ts`.

## The project page

`/projects/<id>` is three panels side by side. Tyler asked for the four-panel
dashboard without its bottom panel, so the layout copies the CRM screen
(`src/components/crm/crm-workspace.tsx`), which already has three resizable
panels and nothing along the bottom.

Tyler drew the page as it is now on 13 Oct 2026
(`assets/pasted-image-1791936316739365000.png`): the task moved from the
middle panel to the right, so the Board stays in view beside it, and the
members moved to the left. On 14 Oct 2026 he redrew the tasks panel's header
(`assets/pasted-image-1792006703561170000.png`) and moved picking whose tasks
show out of the left panel and into that header.

- **Left: details.** The header holds the button that hides the panel, the
  name with its status dot right after it, and the ⋮, which only the site
  admin sees. The back arrow went on 15 Nov 2026 (Tyler: "Remove arrow back");
  the left menu's Projects goes back. The pin moved into the ⋮ and the notes
  became a block the same day. At the panel's narrowest the name has no room
  left; dragging the panel wider shows it. The colour dot before the name, the
  avatar with the name beside it, the description and the links left the
  panel on 5 Nov 2026 (Tyler), and migration 0145 dropped the avatar. It came
  back on 17 Nov 2026 as an optional one before the name (see The project's
  avatar); the Dashboard's Projects card still shows the colour dot. Since
  6 Nov 2026 the panel follows the Admin 3 panel design
  (`.agents/skills/Design/admin-3-panel-design`; Tyler: "Apply this to the
  project dashboard"). The body, at the top, holds the project's page (see
  The project's page), then the archived and "Just me" notes, and it fills
  the panel. There is no footer (Tyler, 9 Nov 2026: "remove the details card
  and make milestone a block"): the Details card with the lead and the client
  is gone, and the milestones have their own dashboard (see Milestones). The lead and the client are
  set in Project settings, and the Projects table shows both. The Status
  card that was here went with the manual status on 19 Oct 2026 (see Project
  status). Pin project in the ⋮ pins the project for me (see Pins below).
- **Project settings, the ⋮.** It opens to the right of the ⋮ over the board
  (Tyler, 5 Nov 2026: "Replace the project settings cog with a 3 dot
  vertical and convert the modal into a dropdown instead", then "dropdown
  align on right"; it was a cog and a window since 10 Oct 2026). Since 6 Nov
  2026 it is the tabbed menu My settings is, 326px wide, opening on General
  each time:
  - **General** is three grouped lists, as the task's ⋮ is. **Project:** Name,
    Colour, Client, Category. **Page:** Cover photo and Avatar (below). **Schedule:** Due date, Status,
    Doing per person, Everyone on the team. Each row names the setting on
    the left and shows what it holds on the right. Colour lists the colours
    and Due date opens the calendar at once, so one press picks and saves
    (Tyler, 6 Nov 2026: "It should be one step to select"). The rest open a
    small box with their field, which saves when it is left. Under the
    lists are Pin project (or Unpin project) and Archive project (or Bring
    back), and Lock blocks is the tab's
    footer. On an archived project the rows can't be opened and there is no
    Lock blocks.
  - **Members**: the members as plain rows, with the crown and the bin at
    the row's end and "+ Invite" under them.
  Closing the menu with Escape or a click outside saves the field being
  typed in. A confirm, such as Everyone on the team's, opens over the menu.
- **Project settings from the Projects table.** A row's cog opens the same
  fields as cards in a window (`ProjectSettingsDialog`): Project, Status,
  Banner and Members. Each card folds shut from its heading,
  with an arrow that shows on hover, and stays as it was left in this browser
  (Tyler, 19 Oct 2026). Members' "+ Invite" sits under the list rather than
  in the heading, since the heading folds the card. The Members card lists
  each member with their job title and how many open tasks they have, with
  leave or remove at the row's end. "+ Invite" lists teammates not yet on the
  project, and for the site admin ends with "Invite someone new to the
  team", the team's invite window.
- **The project's cover.** Project settings' Page group has Cover photo,
  the shell's row of square tiles (since 9 Nov 2026, task "Shell
  look/three-panel-shell-look"): **None**, **Sky** (the drawn sky,
  following the time of day), each picture the project has had (up to 8,
  each with an × that takes it off the list), then **+**, which picks one
  from the media library. A pick saves at once.
  - The cover lies behind the top of the left panel, its header included,
    at 45 out of 100 strength, fading into the panel at its foot. Over a
    cover the header has no line under it, so the picture runs on unbroken
    (Tyler, 20 Oct 2026). Without one the panel looks as it did before.
  - The same cover carries on behind the open task's header on the right,
    the sky with no sun or moon there.
  - A new picture must be one the site admin uploaded to the media library,
    or it is refused with "Pick a photo you uploaded yourself.", so a
    project can't point at an outside address. A picture that stops loading
    is left out rather than drawn broken. A "Just me" list has no cover.
  - Saved in `project_projects.banner_url` ("sky" for the sky; migration
    0121) and the tiles in `cover_images` (migration 0173). The Projects
    table's settings window keeps its single Banner picture field; while the
    cover is the sky it shows no picture and says "The cover is the sky
    now. A picture picked here takes its place."
  - The client is always under its own CLIENT heading beside Lead (Tyler,
    19 Oct 2026: "the client name should be here").
- **The project's avatar.** An optional picture, SVG or MP4 before the name
  in the project page's header, and nowhere else (Tyler, 17 Nov 2026: "I want
  to be able to add an optional avatar here", then "Header only and this is
  only for project. I want to be able to use images, svg (like the pomodoro
  animattion logo) or even mp4").
  - Set in the ⋮'s Page group, under Cover photo. The Avatar row says None,
    Picture or Video, and opens to tiles: **None**, the avatar picked, and
    **+**, which picks from the media library. A pick saves at once.
  - Drawn as a 28px rounded square, filled edge to edge. An MP4 plays by
    itself, silent and looping. The file's ending decides which: `.mp4`,
    `.m4v`, `.mov` or `.webm` is a video, anything else a picture
    (`src/components/project/project-avatar.tsx`).
  - It must be the site admin's own upload, a picture or a video, or the
    save is refused with "Pick a photo you uploaded yourself."
    (`checkAvatarMedia` in `src/server/project/cover.ts`).
  - An SVG arrives still: the media library's cleaner keeps only plain
    shapes and drops animation, styles and gradients
    (`src/server/media/library.ts:211`, a shell file). Tyler left it that
    way on 17 Nov 2026 ("forget about the svg animatin"), so a moving
    avatar is an MP4.
  - A file that stops loading, say one deleted from the media library, is
    left out rather than drawn broken.
  - A video can't be uploaded from a local dev site unless the storage
    bucket lists that address (`docs/shell/big-uploads.md`).
  - Saved in `project_projects.avatar_url`, null for none (migration 0184).
- **Middle: tasks.** List, Board, Calendar and Timeline tabs, then More, which
  holds Activity, Files, Chat and the Bin. While Activity, Files or Chat
  shows, More wears its name. The tabs are words with a line under the one
  showing, sitting on the header's bottom edge, as Tyler drew them on 14 Oct
  2026. Everywhere else the UI rules' grey pills stay; this header is the one
  exception, by his choice. The Board has one column per status, each
  headed by the status's dot (To do yellow, Doing blue, Done green, Stuck
  red), as tall as its cards. The List has the same tasks in rows, under
  the headings picked in Filter's Group row, or none (see
  [Groups and the project's order](groups.md#group)). Its tick boxes and drag
  handles stay hidden until Mass select is picked, from the Select button
  right after the search box or in a task row's right-click menu,
  which also ticks that row (Tyler, 16 Nov 2026: "move the mass select and
  search outside"; from 6 to 16 Nov it sat in a ⋮ after New task). Select
  shows on the List only, and leaving the List turns it off. While it is on
  it is pressed ("Hide select" to a screen reader), and pressing it hides
  the tick boxes and handles again and clears the ticks (Tyler, 19 Oct 2026). Each visit starts with them hidden, and someone who
  can only read the project never sees it. The table's first column
  starts 16px in, under the List tab's word, and its last column ends 12px
  in, level with New task, so it lines up with the header (Tyler, 19 Oct
  2026). On each row, a status dot
  before the title and the Status, Priority, Assigned to and Due cells each
  open a dropdown that changes that one thing (Tyler, 19 Oct 2026; see
  Changing tasks). Each row's Actions holds the cog,
  which opens the task, and a bin that deletes it after asking, the same as
  the Board card's Delete. The bin shows only on tasks I made, or on every
  task for whoever runs the team. The Calendar shows due dates
  and the Timeline start days and due dates (all below). A task with
  messages I haven't read says "3 new" on its card and row, and More and
  Chat say the same for the project's chat (see
  [Task chat](task-chat.md#new-messages)). The header's right end holds, in
  order (under a line drawn stronger than the app's other dividers, so it
  shows against the List's grey header, Tyler, 19 Oct 2026): the search box,
  Select (the List's Mass select), Filter (which holds the due date), Views,
  whose tasks show (the members' faces, with no background), and New task.
  There is no ⋮. Every button but New task has the outline look, a white
  fill and a light grey line, as on the CRM's header. Every button has the
  search box's 10px corners, 6px apart, and a button showing only its icon is
  a 32px square like New task (Tyler, 16 Nov 2026: "also need to fix the ui
  here too"). Under 1088px wide the search box narrows to 152px and Select,
  Filter, Views and New task all show only their icons, so the row is never
  half words and half squares, and under 672px the search is a magnifying
  glass that opens into the box. A panel narrower
  still, such as on a phone, scrolls the tabs sideways.
- **Board columns move.** Drag a column by its heading to the left or right
  to change the order of To do, Doing, Done and Stuck (Tyler, 14 Oct 2026).
  The order belongs to the project: everyone on it sees the same one, it
  shows at once and is put back if the save is refused, and it lasts after a
  reload. Grouped by person, moving a column in one row moves it in every
  row. The "+" in the heading still clicks, since a drag starts only after
  the pointer has moved 8px. An archived project's columns don't move. Only
  the Board follows the order; the List, the status dropdowns and the
  filters keep the usual one. Saved in `project_projects.status_order`
  (migration 0115); empty is the usual order, and a status the saved order
  leaves out goes at the end (`boardStatusOrder` in `src/lib/project/rules.ts`).
- **Each Board column has a "+"** at the right of its heading. It opens the
  New task dropdown (see Making tasks quickly) for that column: the task is
  made and moved there, and in Stuck the dropdown asks "Why is it stuck?"
  first. Grouped by person, the "+" in a person's row hands the task to them,
  and in "Nobody assigned" to nobody. A move the server refuses leaves the
  task in To do and says why.
  A card drags between Board columns to change its status, and up or down
  to set the project's order. The Board and List change on their own when
  someone else changes a task (see [Task chat](task-chat.md#live-updates)).
  The tab last used is remembered in this browser. A browser that has never
  opened a project starts on List, the first tab (Tyler, 19 Oct 2026); one
  that last showed the Board keeps showing the Board until another tab is picked.
- **A Board card** shows the title; the type as a small tinted chip (a
  High priority mark first); "Date moved 5 times" as a
  yellow chip; a Stuck reason or a hand-back; then one line with the due
  date ("Oct 19 by 3:06 PM", or "Overdue · Oct 12" in red),
  the message count, "Waiting" while a task it waits on is open (or
  "Ready"), and the person at the line's end. A task with no due date shows
  no date. The card of the task open on the right is outlined.
- **A change to a task shows on the click**, before it has saved (22 Dec
  2026): its status, person, dates, priority or review, from a List cell,
  the open task or its Completed button. Every list and the open task change
  together. If the save is refused the old value comes back with the reason,
  and any other change made meanwhile stays. A change that asks for
  something first, such as why a task is Stuck, shows once it has saved
  (`src/lib/project/shown-changes.ts`).
- **Sorting the List by Due or Assigned to** keeps the tasks with no due
  date, or with nobody, at the bottom in both directions.
- **A card's "..."** shows at its top right while it is pointed at (always on
  a touch screen). It opens Duplicate, which makes the copy and opens it on
  the right, and Delete, which asks the bin's question first. Delete shows
  only to whoever made the task and the site admin, the same
  people the server lets delete it. An archived project's cards have no "...".
- **Right-click a task** on the List, Board, Calendar or Timeline (Tyler,
  22 Oct 2026). A dropdown opens at the mouse with the card's two items:
  Duplicate and Delete, and Delete shows to the same people as on the card.
  A task that is overdue or has no date gets **Do today** first (Tyler, 27 Dec
  2026: "Add a "Do today" for overdue and no dates tasks"), which makes it due
  today, the same save as picking Today in its Due cell. A "Due by" time goes,
  and a team holiday or a person away today is said once it has saved. A task
  already due today doesn't get it, even past its "Due by" time, and neither
  does a Done or Archived one. A task whose start day is after today is
  refused with the reason (`canDoToday` in `src/lib/project/dates.ts`).
  Right-click empty space on those tabs and New task opens at the mouse
  instead (see Making tasks quickly). The browser's own menu still shows in
  a text box, on a link, over words picked to copy, inside a dropdown that is
  already open, and on an archived project. The tabs mark what is under the
  mouse with `data-task-id` and `data-new-*` attributes, read by
  `src/lib/project/right-click.ts`.
- **Double-click a task to rename it** on the List, Board, Calendar or
  Timeline (Tyler, 27 Dec 2026: "Double clicking on a task let me rename
  it"). Its name turns into a field with the whole name picked. Enter or a
  click elsewhere saves, Escape puts the old name back, and an empty name is
  refused, as in the open task. A name the server refuses comes back in the
  field as typed.
  - The first click still opens the task on the right. If that opens a shut
    right panel, the list moves under the mouse, so the task first clicked is
    the one renamed.
  - A double-click on a row's own buttons, tick box or cells renames nothing,
    and an archived project's tasks keep their names
    (`src/components/project/task-rename.tsx`).
- **Right: the open task.** Clicking a task opens it here (see Opening a
  task below). With none open, the panel says "Click a task to see its notes
  and chat here." With the panel shut, clicking a task opens the panel too,
  the one already open included (Tyler, 27 Dec 2026). The rule is the shell's
  (`docs/shell/three-column-dashboards.md`).
- **Panels.** Drag the gaps to resize. Double-click blank space in a side panel,
  drag it shut, or press the button at its header's outer edge to collapse
  it; the button at that end of the middle's header opens it again (the
  shell's look since 9 Nov 2026, in place of a tab on the middle's edge).
  The middle has 24px at its sides, its header and the List's first and
  last columns lining up. Widths are remembered in this browser under the key in
  `src/lib/project/panel-keys.ts`, not in the shell's list.
- **A project that's gone**, or that this person can't see, shows "That
  project doesn't exist or you can't see it." with Back to Projects, from the
  route's own error screen (`project-route-error.tsx`). Other load failures
  keep the shell's card with Try again.
- **Browser tabs** name the page: "My dashboard · Project", the project's own
  name on its page, "Team", "Members", "Invite" and "Join". Each route sets
  its title in its `head` (`src/lib/project/page-title.ts`). After a full
  reload the shell renames the tab to the app name alone until the next page
  change; that is the shell's `useShellDocumentTitle`.
- **Narrow screens.** Below 1280px wide, the page shows one panel at a time
  with Tasks, Details and Task tabs above it. Opening a task switches to the
  Task tab, and closing it switches back to Tasks. All three stay loaded and
  the hidden two can't take the keyboard, so switching tabs keeps each one's
  own tab, scroll and lists (`three-panels.tsx`, shared with My dashboard and
  the Team dashboard).

## The Board grouped by person

So whoever runs a project sees who is stuck and who is idle in one view.

- **Group: Assigned to**, in Filter's Group row on the Board (the "Group by person" switch until 19 Oct 2026). On, the Board
  has one row per member of the project, then "Nobody assigned", each with
  the four status columns. The choice is remembered in this browser. A "Just
  me" list has no switch.
- **Each row's header** shows the person and "3 open · 1 Doing · 1 Stuck", or
  "Nothing open", so an idle person stands out. Clicking it folds the row,
  for a long member list.
- **Dragging within a row** changes the status and the order, the same as
  the plain Board.
- **Dragging to another row hands the task over, after asking first:**
  "Hand this task to Priya?" with Hand over and Cancel. It's the same
  hand-over as the task's person picker, so Priya is told and has to accept
  it. Dropped in "Nobody assigned" it asks "Take everyone off this task?".
  Dropped in another person's Stuck column it is refused with "Hand it over
  first, then mark it Stuck from its own row", since Stuck needs a reason.
- **The Doing limit's warning** sits in that person's own row.
- **Someone assigned who has left the project** still gets a row, so no task
  goes missing from the Board.

## The Calendar tab

So a crowded week is obvious at a glance.

- **A month** with each task on its due date, as a chip in its status
  colour: To do white, Doing blue, Stuck red with its mark, Done greyed and
  struck through. Each chip also says its status to a screen reader, so
  colour is never the only sign.
- **"No date"** lists the tasks with no due date, beside the month once the
  tasks panel is about 830px wide, and under the month before that, so the
  day squares stay wide enough to read. At the project page's usual width
  on a laptop it sits under the month. A chip's title runs to two lines
  before it is cut with "…".
- **Dragging a task to another day** saves that day as its due date. It's
  the same save as picking the date on the task, so a due-date reminder
  follows the new day. Dropping one on "No date" clears its date.
- **The filters above apply**, the same as on the Board and List.
- **Milestone days** carry a flag and the milestone's name above the tasks.
- **Arrows and Today** move between months. The header says how many tasks
  are due in the month.
- **It's the Team dashboard's month grid**, shared in
  `src/components/project/month-grid.tsx`, not a second drawing of one.

## The Timeline tab

So the site admin sees how a project's work overlaps over the coming weeks.

- **A start day on any task.** Inside the task, "Start day" sits above
  "Due date" in the ⋮ menu's Dates row. A set day shows a small cross at the
  right end of its box that empties it, in place of a Clear button under it
  (Tyler, 14 Oct 2026); New task's due date has the same cross. A day box
  writes the day short, "Oct 27, 2026", so it fits the half-width box in the
  New task dropdown beside the cross; anything longer is cut with "…" inside
  the box rather than running past its edge. It can be left empty, and it can never be
  after the due date: setting either end the wrong way round, from the task,
  the Calendar, the Timeline or a bulk change, is refused with "The start
  day can't be after the due day. Move the due day first." A bulk change
  refuses only the tasks it would break.
- **Six weeks at a time**, from the Monday a week before today. The arrows
  move two weeks, and Today comes back. Weekends are shaded and today is
  marked.
- **Only a task with both dates is a bar**, from its start day to its due
  date, under the headings of Filter's Group row like the List. A task missing either
  one stays off the Timeline (Tyler, 13 Oct 2026). The bar is in its status colour and says its status and who has
  it; a one-day bar is too short for words, so its label carries them. A
  task outside the six weeks shows its dates at the edge with an arrow.
- **Dragging changes the dates:** the bar's left end moves the start day,
  its right end the due date, and its middle both. Each is the same save as
  picking the date on the task, so a moved due date writes the same history
  line. Clicking a bar, or the task's name on the left, opens the task, on an
  archived project too, where bars don't drag.
- **Waiting tasks carry a mark**, the hourglass, beside their name. There
  are no arrows between bars (Tyler, 13 Oct 2026).
- **Tasks without both dates** are counted in the header ("2 tasks without
  both dates"), not drawn. The filters above apply.
- **On a phone** the timeline scrolls sideways inside its panel; the page
  itself never does.
- **Duplicate keeps the start day.** A repeating task's next copy gets its
  own due date but no start day, and a copied project's tasks start with no
  dates at all, the same as their due dates.

## Activity

The Activity tab, beside Board and List, is the project's own feed: "Priya
marked Build the contact form Done", newest first, 50 at a time with "Show
older". Each line says how long ago, with the exact time on hover.

- **What it lists:** a task made, its status changed, handed over, accepted,
  handed back, commented on, put in the bin and brought back, a task moved
  here, and the project's own status set or taken
  off (from 15 Oct 2026, read from `project_project_events` and merged in by
  time). Each is a full sentence ("put Logo in the bin", "put it in the bin").
  A status the app doesn't know reads "changed the status of Logo".
- **"Show older" says when it fails**, with Try again in its place. Each line opens its task, unless the task is
  in the bin.
- **Written as it happens.** It reads `project_task_events`, with three kinds added on 11 Oct 2026 (made,
  status changed, commented). Changes from before then aren't in it.
- **Who sees it:** the same people who can see the project.
- **A task has no History card of its own** since 6 Nov 2026 ([History](history.md)).
- **The Team dashboard has the same feed for every project** (see
  [Teams and invites](teams-and-invites.md#the-teams-activity)).

## The Files tab

"Where was that logo file?" has one place to look.

- **Every file in the project, newest first:** on its tasks' Files cards,
  sent in their chats, and sent in the project's own chat. Files on tasks in the bin, and on project-chat messages that were
  deleted, are left out. Up to the newest 500 show.
- **Each row** has a small picture or a file icon, the name (which
  downloads it), its size, who added it and when, and where it lives: the
  task's name, which opens the task, or "In the project's chat", which
  opens the Chat tab.
- **Each file downloads under its own rules**, through the same address as
  everywhere else, so someone who can't see a task can't fetch its files.
- **It follows changes live**, the same as the Board.
- **A "Just me" list has no Files tab**, the same as it has no Chat tab.
- **Where it lives:** `listProjectFiles` in `src/server/project/task-files.ts`
  and `src/components/project/project-files.tsx`.

## The project's chat

The Chat tab, after Files, is where talk about the project as a whole
goes, so it no longer ends up on whatever task was open.

- **The same chat as a task's**: @ tags, # links, reactions, replies, files,
  editing and deleting, all as [Task chat](task-chat.md) describes, and it
  updates as messages are sent.
- **Who can read and write it:** the people who can see the project, which is
  its members and the site admin. Anyone else gets "That project
  doesn't exist or you can't see it." An archived project's chat can be read
  but not written in.
- **It tells people only when they're tagged or replied to.** "Anna tagged you
  in a project chat", or "Anna replied to you in a project chat" (Tyler, 12
  Oct 2026), with the project's name and the start of the message under it.
  Tagged and replied to at once is one notice. Either opens the project on
  its Chat tab (`?chat=1`).
- **Someone who leaves the project stops getting its tags**, because tagging
  them is refused once they're off it, and a reply to their old message tells
  only someone who can still see the project.
- **Files have no count here.** Each is at most 10 MB, within the team's
  5 GB (Tyler, 12 Oct 2026).
- **50 messages at a time**, newest at the bottom, with "Show earlier
  messages" at the top.
- **A "Just me" list has no Chat tab**, since nobody else can read it.
- **"3 new" on the Chat tab** while it holds messages I haven't read.
  Opening it reads them.
- **Polls and `@project`** work here: a question with 2 to 6 choices, and a
  tag for everyone on the project (see [Task chat](task-chat.md#polls)).
- **Talk, not an announcement.** The project chat is talk among the people
  on one project. The team's announcement is one pinned message to the
  whole team (see [Teams and invites](teams-and-invites.md#the-teams-announcement)).
- **Where it is saved:** in `project_task_comments` beside the task chats,
  with `project_id` set and no task.

## Finding tasks

- **Search every project.** "Search tasks…" in the header, beside New task,
  opens a window that looks through titles and notes in every project the
  person can see, and their own "Just me" list, every word typed, whatever
  its capitals. It lists up to 20 matches, a title match first, each with
  its project's name and status, and "Archived" for an archived project.
  Clicking one opens it on its project page. So does Enter: the first match
  is marked, and the up and down arrows move the mark. While the matches for
  the words just typed are still loading, the older ones stay on screen with
  none marked, and Enter opens nothing. A task
  in a project the person isn't on never shows, and neither does one in the
  bin, someone else's "Just me" task, or a word that is only in a # link to
  another task. On a phone it folds into the header's three-dot menu.
- **Saved views.** With a search, a filter or a group on, Save as view, at the foot of
  the Filter popover on the project page (Save view on My tasks), asks for a name (the filters to start with, such as "Stuck ·
  Overdue · Acme") and keeps them. The Views menu lists them, each with what it shows.
  "Delete views…" at its foot turns the rows into delete buttons until the
  menu closes. The cog at the end of each row opens Edit view (Tyler, 20 Oct
  2026): its name, then what it shows, with the search, the Filter popover's
  rows, Assigned to and Group on a project, and Client on My tasks. Save
  changes keeps it where it was saved; a view left showing nothing is
  refused with a sentence saying so. Opening one sets the same filters, and so the same
  address, as picking them by hand. A view also keeps the Group row's choice,
  and a group on its own is enough to save one (Tyler, 20 Oct 2026: "sorting
  is also a filter"), listed as "Group: Priority". Opening it sets the List's
  and Timeline's Group, and the Board's rows by person when the group is
  Assigned to; a view with no group leaves the Group row as it is, as Clear
  does. My tasks' Group row is kept in the browser, not in a view, so its
  views keep none. Views are each person's own, kept per
  project and on My tasks, and nobody else sees them. A view naming someone
  no longer on the project opens
  without that filter and says so, such as "Leo isn't on this project any
  more, so "Leo's stuck tasks" opened without that filter." Leaving a
  project deletes my views on it, leaving the team deletes them all, and
  deleting a team deletes everyone's views on it. At most 30 in one place.
  Since 20 Oct 2026 views are kept in the shell's saved views, one table for
  every app, under `project:<project id>` and `my-tasks:<team id>`; Tyler
  asked for Viral's views and said "Fix project too". Every view saved before
  was copied there with its own id, and `project_saved_views` is kept but
  nothing reads or writes it.
- **Search and filters.** The search box is always in the header, and
  looks through each task's title and notes, every word typed, whatever its
  capitals. Escape empties it. On a phone it is a magnifying glass that
  opens the box with the cursor in it, and the box stays open while it holds
  words. Filter opens a popover
  with Status, Priority and Due, which narrow the Board, List,
  Calendar and Timeline at once, then Group (see
  [Groups and the project's order](groups.md#group)), then Clear and Save as
  view. Filter counts the filters set, "Filter 2", and Clear leaves the
  header's whose-tasks dropdown alone. Save as view with nothing picked
  says "Search, pick a filter or choose a group first, then save it as a
  view." A search or filter that finds nothing says so, with a Clear filters
  button under it that empties the search and every filter, whose tasks
  show included.
- **Whose tasks show** is the dropdown with the members' faces: All members
  with the project's open tasks, each member with their job title and open
  tasks ("Designer · 3 open tasks"), and Unassigned. The button shows the one picked.
  A "Just me" list has none. A link naming someone who has left the project
  keeps filtering and reads "Someone no longer on the project".
- **Due**, in Filter, is Any time, Overdue, Today, This week, Next
  week and No date. It was a dropdown of its own in the header until Tyler
  moved it into Filter on 19 Oct 2026. It works on the reader's own clock. This week is today and the
  six days after it; Next week is the seven after those. Overdue leaves out
  Done tasks and counts a task due today by a time that has passed, the same
  as the red date on a card. A saved view keeps it.
- **They live in the address** (`?q=…&status=…&priority=…&person=…&due=…`), so a
  pasted link opens the page filtered the same way.
- **No Columns menu.** The List had field columns and a Template filter
  until 6 Nov 2026. Task templates and their fields were removed on 6 Nov
  2026 (Tyler: "We need to remove the tasks templates feature too"). It had
  a Time column until the task clock was removed the same day.
- **Old Done tasks fold away.** The Board's Done column shows tasks finished
  in the last 14 days, then "Show 34 older" for the rest, which turns into
  "Hide older". The List tab shows
  every task. A task's finish time is saved when it becomes Done
  (`completed_at`) and cleared when it leaves Done. Tasks finished before
  10 Oct 2026 have none, and count as older.
- **The Group row and the shared order** are in
  [Groups and the project's order](groups.md). Tags were removed on 6 Nov
  2026 (Tyler: "remove the steps, timer and tags feature"), with the Tags
  filter and the `label` part of an address.

## Pins

- **Each person pins their own projects**, from the pin on the Projects
  table's row, or from Pin project in the project page's ⋮, above Archive
  project (Tyler, 15 Nov 2026: "Move pin into the buttons here"; it was a pin
  in the panel's header until then). It reads Unpin project once pinned. Nobody else sees
  them. It was a star until Tyler renamed it on 19 Oct 2026 ("That should be
  pinned"); every star became a pin, and the code and database still call it
  a star (`project_project_stars`, `starProject`).
- **A pinned project is yellow**: the pin itself, and its whole row on the
  Projects table (Tyler, 19 Oct 2026: "pinned stays yellow and add a yellow
  backgrounded to pinned row"). The pin is also filled, so it never relies on
  colour alone. The button is `pin-button.tsx`.
- **Pinned projects sit first** on the Projects page, whatever the table is
  sorted by.
- **Leaving a project takes its pin off**, and so does leaving the team.

## Opening a task

On the project page, My dashboard and the Team dashboard a task opens in the
right panel, beside the Board, My tasks or the team's Tasks tab (Tyler, 13
Oct 2026, from his drawing; the Team dashboard on 7 Nov 2026). None puts a
window over the page.

- **The right panel always holds a task.** Arriving on a project's page with
  no task in the address opens the task last open on that project in this
  browser, or, on a first visit or once that task is gone, the first task on
  the list (Tyler, 6 Nov 2026: "The project right panel does not remember the
  task I was at and if I load the dashboard after clearing page or for the
  first time, it should always land on the first task on the list"). On the
  List the first task is the top row as it shows, with its headings, sort and
  filters, leaving out rows under a folded heading. On the other tabs it is
  the first in the project's own order. Each project remembers its own task,
  per person. A link's own task wins. On a phone the page stays on the list
  rather than jumping to a task nobody pressed. My dashboard follows the same
  rule (see [My dashboard](my-dashboard.md)); both use
  `useRememberedTask` in `src/lib/project/use-remembered-task.ts`.

- **No loading spinner.** A task opened before, since the page last loaded,
  shows straight away from the last copy while a fresh one loads behind it
  and replaces it (Tyler, 26 Oct 2026: "the task panel should not load every
  time i load it and the loading circle is not nessarry"). A task opened for
  the first time shows an empty panel for the moment it takes to arrive,
  never a spinner. The last 50 tasks opened are kept, in
  `task-body.tsx`. A browser refresh starts that list over.

- **The task panel.** Along the top: the task's name at the left, then one
  ⋮ button at the right (Tyler, 20 Oct 2026; the status sat there earlier
  that day, `assets/pasted-image-1792504237260017000.png`). Until 2 Nov 2026
  there was a three-dot button and a cog, each with its own dropdown; Tyler
  combined them ("the 3 dot and the cog dropdowns are too redundent, combine
  them into one"). Along the bottom, pinned while the rest scrolls, with a
  line above: the status as a pill with its dot, and Completed at the right,
  which marks the task Done ("Task completed.") through the usual checks,
  with no question first (`task-footer.tsx`). Completed isn't
  there on a Done task or for someone who can't change it. The task clock was removed on 6 Nov 2026 (Tyler: "remove the steps, timer and tags feature"). It
  was Start and Pause in this footer. Neither page has a cross: the task stays open until
  another is picked (the project page since 20 Oct 2026, My dashboard since
  23 Oct: "There is no 'x' icon to close the right panel to show an empty
  panel"). Follow is a bell beside the ⋮ in the header, ringing while
  followed (Tyler, 6 Nov 2026: "move the bell follow here (just add the icon
  only)"; it was in the ⋮ menu from 14 Oct 2026).
- **Nothing sits between the notes and the footer.** The Add to task row
  went on 6 Nov 2026 (Tyler: "Make comments a block", and the Files icon
  with it): comments are a "/" block in the notes, and files come in
  through the File block (see [Notes and blocks](notes-and-blocks.md)).
  Down the panel: anything that needs an answer (a
  hand-over to accept, a review, the Stuck reason row, the Move and Remind
  me cards), then Notes, always there to write in. A task with comments and
  no Comments block in its notes shows its comments in the same box under
  the notes, and so does a task whose notes are locked, so there is always
  somewhere to write one. The task's title is in the header, in bold (it was the
  panel's first line from 14 Oct 2026, `assets/pasted-image-1792006071437749000.png`,
  until 20 Oct); a long one wraps and the header grows.
  Clicking it edits it in place: Enter or clicking away saves it, and an
  empty title is refused and put back. It left the menu's Details tab, so
  the title is edited in one place. An archived project's title can't be
  edited. The open card is outlined on the Board.
- **The panel's header button has no border or background**, so the ⋮ is
  plain until pointed at, and so is the status in the
  footer (Tyler, 14 Oct 2026).
- **A card's arrow shows only while it is pointed at**, folded or open
  (Tyler, 14 Oct 2026, `assets/pasted-image-1791995305794293000.png`).
  Moving onto a card with the keyboard shows it too, and a screen with no
  pointer always shows it (`src/components/project/panel-card.tsx`). The
  cog that opened a card's row of buttons went with the Steps card, the only
  card that had one.
- **The notes are the panel's own body**, like a note in the Note app (Tyler,
  28 Oct 2026, Misc 4: "Change add note ui (in card) like note ui app",
  `assets/pasted-image-1793200989332143000.png`, then "note card not what i
  showed you"). The panel is the card: the task's title in the header with a
  ⋮, and the writing area straight under it, with no
  box or label of its own, before Chat. It is there on every task,
  empty ones included, with "Write, type / for a block, or # to link a task" in grey, in
  15px writing. Empty, it is two lines tall, and it grows as you write
  (Tyler, 28 Oct 2026: "make the default row for the note 2 row").
- **Typing "/" adds a block**: a picture, a video, a Task card, one of the
  task's files, a checklist, a callout, a divider, a fold section, the task's
  Video or Promo card or a web page card. How each works is in
  [Notes and the "/" blocks](notes-and-blocks.md).
- **Click and type.** The notes save a second after the typing stops and
  again when the box is left, with no Edit or Done. Each spell of writing,
  from clicking in to clicking away, keeps one earlier version. Notes another
  person saves, or Bring back, are drawn fresh unless you are writing in the
  box. In the box a click places the cursor, so a link opens with Cmd-click
  (Ctrl-click off a Mac).
- **No text toolbar.** "Show the text toolbar" was a row in the ⋮ menu from
  2 Nov 2026 until 6 Nov 2026 ("remove this"). Selecting words still offers a
  link.
- **No steps.** Steps were removed on 6 Nov 2026 (Tyler: "remove the steps,
  timer and tags feature"). The Steps card, the Add to task row's Steps,
  saved step lists and "Make it a task" went with them.
- **The notes' earlier versions** are the ⋮ menu's Versions tab since 6 Nov
  2026 ("The earlier version of the note moves to the tabs"): newest first,
  the last 20, each with who saved it and when and Bring back. "Delete the
  notes" stays a row in General. Delete asks first, then empties the notes for
  everyone; the words are kept as an earlier version.
- **Someone who can't change the task** reads the notes as before, and sees
  nothing there while there are none. The Team dashboard's window has the
  same box under a Notes label (`LiveTaskNotes` in
  `src/components/project/task-notes.tsx`).
- **A deleted message doesn't count**, so a chat holding only "Message
  deleted" counts 0 and still shows the deleted line.
- **The ⋮ menu** is drawn as My settings is since 6 Nov 2026 (Tyler: "It
  needs to copy the Ui of the left panel tabs"), on the same frame
  (`TabbedMenu` in `my-settings-menu.tsx`): 326px wide, 10% narrower than My
  settings ("reduce the width of the dropdown by 10%"), underlined tabs from
  the left, 32px apart, each tab scrolling inside it, and the text the
  panel's own size. It opens on General every time. Tyler first drew it on 2
  Nov 2026 (`assets/pasted-image-1793657566602963000.png`), from the cog's
  dropdown of 13 Oct 2026.
  - **General** (it was Details: "details should be renamed to "General""),
    drawn from Tyler's picture of 6 Nov 2026
    (`assets/pasted-image-1793985847218883000.png`): small muted headings
    over light grey bordered lists (Tyler, 6 Nov 2026: "The project app
    settings white bg needs to be change to light gray too"), each row its
    name on the left and its value on the right with an arrow, with no folds ("All these settings dont need to be in
    toggles"). An empty value is grey, "None". **One press picks** (Tyler, 6
    Nov 2026: "It doesnt need 2 steps to select"): a row with choices opens
    its list straight away, current one ticked, and a row with a day opens the
    quick days and the month straight away, with a Clear button under them.
    A pick saves and closes. Only a typed address, the Due by time and the
    Plan open a small box. Escape closes what opened
    and leaves the menu open (`PickMenuRow`, `PickDayRow`, `PickRow` in
    `pick-rows.tsx`; the calendar's insides are `DayChoices` in
    `due-day-picker.tsx`).
    - **Person:** Assigned to, with their face and "(you)" for me. Handing it
      to someone else shows the hand-over note under the list, with Hand over.
    - **Dates:** Start day, Due date, Due by (only once there's a due date),
      and Remind me, the day of my own reminder, or "None" ("put reminds me
      under here"). "Date moved 3 times" and a day-off warning sit under the
      list. Someone who can't change the task has no Remind me row.
    - **Details:** Priority, Video or Promo, and Plan (repeat, snooze,
      waiting on and my reminder). Plan isn't in the drawing; it is kept as Details' last row.
    - Under them: Needs review as a tick box, Delete the notes, Lock the notes,
      Ask for more time (when it applies), Duplicate task, Move to project,
      and Delete task in red under a line of its own. The drawing ends at Details; these rows stay because nothing
      else reaches them.
  - **Versions:** the notes' earlier versions (above).
  - Remind me was a tab for a few hours on 6 Nov 2026, then moved under
    Dates.
  - There is no History tab since 6 Nov 2026 ([History](history.md)).
  Every field saves on its own, and closing the menu saves the field being
  typed in.
- **Opening another task** while one is open swaps it in place, with no new
  step in the browser's history.
- **The browser's own back button** closes a task opened from the list,
  since opening it added a step to the history.
- **A link to a task still opens it.** The address is `?task=<id>`, so a
  pasted link or a bell notice opens the task on its project page.
- **Narrow screens.** Below 1280px both pages switch to their Task tab when
  a task is picked, and back to the task list's tab when it closes.
- **A task that's gone** shows "That task is gone or you can't see it." with
  Close, which takes `?task` out of the address. There's no Try again and no
  red message, since trying again can't bring it back.
- **No task opens as a window any more.** The Team dashboard opened one over
  the page from 10 Oct 2026, because its middle was a calendar. On 7 Nov 2026
  its middle got a Tasks tab and its right panel became the open task (Tyler:
  "Right panel now shows task detail like project and my dashboard"), and the
  window went.
- **This is the one exception to the template's rule** that a record opens as
  a window over its list. It is Project's choice on purpose, for tasks only:
  a task opens beside its list instead.
- **The same task every way.** Every right panel draws the same fields from
  one file (`src/components/project/task-body.tsx`).

## Tasks

- **What a task holds.** Title, formatted notes, project, the person assigned,
  who handed it out, due date, status, priority, files, a
  chat, the people following it, and an optional Video or Promo record.
  The chat, following, notes and files are in [Task chat](task-chat.md).
  Task templates and their fields were removed on 6 Nov 2026 (Tyler: "We
  need to remove the tasks templates feature too").
- **Five statuses.** To do, Doing, Done, Stuck and Archived. Archived came
  last (Tyler, 25 Oct 2026: "add another status called 'Archived'").
- **Archived is out of the way, not finished.** An archived task has its own
  Board column on the project, last unless someone drags it, and shows in
  the project's List, Calendar and Timeline, dashed and grey. It is never
  late, never on My dashboard (no column there either), never in a check-in
  or the morning list, and left out of progress, open-task counts, the
  late-task project status and the Team dashboard's figures. Archiving
  needs no review, and clears the
  finished date. Done and Archived are the closed statuses
  (`CLOSED_TASK_STATUSES` and `isOpenStatus` in `src/lib/project/rules.ts`);
  everything that asks "is this still work?" uses them. A Board order saved
  before Archived existed gets it at the end.
- **Stuck needs a reason.** Marking a task Stuck asks for one line. The reason
  shows on the task until it leaves Stuck. Whoever handed the task out gets a
  bell notice, or whoever made it when nobody handed it out.
- **Priority.** High, Normal or Low, beside the due date in the task. Every
  task starts Normal, old ones included. High gets an "↑ High" mark on Board
  cards and List rows; Low draws the task's title faintly with a small "Low",
  so people use it and High keeps meaning something. The List tab and My
  tasks have a Priority column that sorts High first, and a Priority filter
  (`?priority=high`) that saved views keep. The check-in's pick list puts High
  first within each project. Duplicate, Copy project and repeat copies keep
  it.
- **Due dates** are whole days. A task past its due date and not Done shows
  "Overdue". Wherever a task's due date is picked (the task, New task and the
  bulk bar's "Pick a date…") four buttons sit above the month: Today,
  Tomorrow, Next Monday and In a week, each with its day. They count from the
  person's own today, in their own time zone. Tomorrow and Next Monday skip
  the team's days off and holidays, so Tomorrow on a Friday is Monday, and
  Next Monday on a Monday is the Monday after. In a week is 7 days on,
  whatever day that is. If the team's days can't be read, the month still
  works without the buttons (`src/lib/project/quick-days.ts`).
- **A due date can have a time** ("Due by" in the task, beside Due date,
  shown once the task has a date). It is the moment the task is due by, such
  as 3:00 PM, saved as `due_at` beside the day (`drizzle/0114_project_due_time.sql`).
  It saves when the field is left or Enter is pressed, and Clear makes the
  task due all day again.
  - **Each person reads it on their own clock.** Board cards, List rows, My
    tasks, the check-in and a teammate's page show "Mar 2 by 11:00 AM", with
    the day and time the moment falls on for the reader. Someone far enough
    away can see the day before or after the stored date.
  - **Overdue from the time** (Tyler's choice, 13 Oct 2026). The task reads
    "Overdue" and moves into My tasks' Overdue group once the moment passes.
    The "Due tomorrow" and "Overdue" bell notices don't change: they still go
    out in the morning, by day, so nobody gets a notice in the middle of the
    day. The Team dashboard's Needs attention and Workload, the Calendar and
    Timeline tabs, and the team's due dates also still go by day.
  - **A new day without a time is due all day.** Changing the date from the
    task, a quick day, the bulk bar or by dragging on the Calendar or
    Timeline clears the time, and so does clearing the date. Duplicate keeps
    the time. Copy project and repeat copies start without one, as their
    days are new. A time can't be set on a task with no due date, and has to
    fall within a day of the date: "Pick a due date first, then the time
    it's due by." New task has no time field; add the time in the task.
- **"Date moved 3 times"** shows on a task not Done whose date has moved
  from one day to another 3 or more times: on the task, on Board cards, and
  on List rows among the chips after the task's name. It sat beside the
  date in the List's Due column until 19 Oct 2026, when it spilled into the
  next column, which is 176px wide. Setting a first date or clearing one isn't a
  move, and the mark goes when the task is Done. Each move is in the task's
  History (see [History](history.md)). A date this year reads "Nov 30", and the year shows only for
  another year ("Jan 4, 2027"); snooze dates and time off read the same way.
  History lists each moment as "Fri, Oct 10, 3:04 PM".

### Making tasks quickly

- **No template in New task.** Task templates and their fields were
  removed on 6 Nov 2026 (Tyler: "We need to remove the tasks templates
  feature too"). A new task is its title, notes, person, due date, status,
  priority and milestone.
- **New task opens a dropdown**, not a window (Tyler, 14 Oct 2026): the
  title, a Description box under it (Tyler, 22 Oct 2026), who it is for (me, when I'm on the project), a due date, then
  Status, Priority and, on a project's page, Milestone (Tyler, 19 Oct 2026: "Add the
  milestone selection here"). Milestone lists the
  project's milestones and No milestone, and shows only when the project has
  one. A long name in Assigned to is cut with "…" rather than pushing into
  Due date.
  Enter in the title or Create task makes it, with its notes and its
  priority in the same save.
- **Description** is the same writing box as the task's notes: select words
  to make them bold, a list or a link, or type "/" for a block, File and the
  Video or Promo card aside ([Notes and the "/" blocks](notes-and-blocks.md)).
  It saves as the task's notes and starts empty. Enter makes a new line
  there, not the task. When the full window opens instead (for a pasted
  list), what was written goes with it. Picking Stuck asks why. There is no "More options" (Tyler, 19 Oct 2026: "we dont
  need the 'more option' to open up a modal. Just keep it all in the
  dropdown"). The full New task window, which has the same fields, still
  opens on its own for pasting several lines. Clicking away keeps the title and Description typed for the
  next opening; the rest starts again from where it was opened.
- **Right-click empty space** on the List, Board, Calendar or Timeline opens
  the same dropdown at the mouse (Tyler, 22 Oct 2026). It starts on what was
  clicked: in a Board column, that status (and that person, on a person's
  row); on a Calendar day, due that day; on a List heading, that heading's
  group, as its "+" does. Anywhere else it starts like the header's New
  task.
- **A "+" on each List heading** starts a task in that group (Tyler, 19 Oct
  2026: "if I hover over the sort parent there should be a '+' icon for me to
  add a task that will slot into that sort"). It shows while the heading is
  pointed at, and always on a phone. Under Doing it starts on Doing; under a
  person, given to them; under High, on High; under Today, due today; under a "No ..."
  heading, with none. Overdue, Earlier, This week and Later have no "+",
  since a new task can't be made late and those name no one day. The rule is
  `startInGroup` in `project-tasks-panel.tsx`.
- **New task in the header**, on every page. It opens the same dropdown with
  a Project picker. On a project's page it starts on that
  project; anywhere else, or on an archived project, on the last project used
  (remembered in this browser, also by the project page's own New task). The page under it stays as it is. On a phone
  it folds into the header's three-dot menu.
- **Paste a list.** Pasting more than one line into a new task's title asks
  "Make 8 tasks, one per line?". Yes makes them all in the chosen project,
  each with the person, due date and priority picked in the window. Blank lines and
  bullet marks (-, *, •, 1., [ ]) are left out. At most 50 at once; more is
  refused with the reason and nothing is made. "No, make one task" joins the
  lines into one title instead.
- **Duplicate**, from the task's "More" menu, makes "<title> (copy)" in the
  same project, with its notes and priority, To do and nobody assigned. The
  chat, history and files stay with the original.
  The copy opens straight away.

### Changing tasks

- **Many at once.** With Mass select on, ticking rows on a project's List tab
  puts a "3 selected" button in the header, left of Filter, with a rainbow
  running round its edge so the eye finds it (Tyler, 19 Oct 2026; it holds
  still when the device asks for less motion). Its dropdown holds Mark Done,
  Status, Hand to (with one optional note for all of them), Due date,
  Priority and Move to project, each after Mark
  Done stepping into its own list with a back arrow, then Delete and Clear
  selection. Delete, in red, asks "Delete 3 tasks?" first, then puts each
  ticked task in its project's bin for 30 days, the same as deleting it alone
  ("Add a mass delete button"). Only the task's maker and the site admin can
  delete one, so a task someone else made is refused by name and the rest go.
  A deleted task that was open on the right closes there, as when one is
  deleted alone.
  Due date offers No due date, the quick days and
  the month. Escape on a list goes back to the first one; Escape there
  closes the menu. My tasks keeps these as a row of pickers beside Mark Done.
  A due date that lands on someone's day off says so once it has saved: "2
  of the 12 tasks are now due on someone's day off." Mark Done reports the same way as the rest, naming each
  refused task with its reason. My tasks has the same bar without Move to project. Stuck asks for one reason
  for all of them ("Why is it stuck?" for one task, "Why are they stuck?" for
  more). Each task is changed on its own, as if alone, so each still writes
  its history and sends its notices, and one that can't be changed is refused
  alone. The result says "5 tasks changed, 1 refused." naming up to three
  refused tasks with their reasons, and "2 tasks unassigned." when handed to
  Nobody.
- **One at a time, from the List.** The status dot before a title and the
  Status cell both open To do, Doing, Done and Stuck, each with its dot; the
  Assigned to (a face and name) and Due (red-edged when overdue) cells are
  chips too, like Status (Tyler, 19 Oct 2026: "the assigned
  to, due date and steps should also be chip ui"); Assigned to is at least
  160px wide so a full name shows. The
  Priority cell, where every priority is a chip (Normal and Low muted, High
  with its up arrow; Tyler, 19 Oct 2026: "normal should be a chip too"),
  opens Low, Normal and High; Assigned to opens Nobody and the
  project's members; Due opens No due date, the quick days and the month
  (Tyler, 19 Oct 2026). Each saves as the task's own panel does: Stuck asks
  "Why is it stuck?" first, giving the task to someone other than me asks for
  an optional note and waits for them to accept, and a refusal says why and
  leaves the cell as it was. Picking
  inside one of these never opens the task; clicking the title still does. An
  archived project's cells don't open. The pieces are `task-cell-menus.tsx`.
- **Pick a date…** in the bulk Due date opens the calendar at once. Escape or
  a click outside brings the menu back.
- **Stuck says so, wherever it's set.** "Marked Stuck." from the task and from
  a Board drag. To do, Doing and Done stay quiet, since a toast on every drag
  would be noise.
- **The List waits for the last save.** While a reorder or status change is
  saving, rows can't be dragged, so two quick drags save in the order made.
- **Move to project**, from the "More" menu, opens a card at the top of the
  task, never a second window, with my other open projects, Move task and
  Cancel. Escape cancels the card before it closes the task's window. Greyed
  out, it says "You're not on any other project." If
  the person assigned isn't on the new one, the card says so and the task
  moves with nobody assigned (and their name kept). Chat, files and
  history go with it. Past check-in lines keep the old project, because that's where
  the task was that day. On the old project's page, the page follows the task
  to its new one. The site admin's My dashboard can also move a task to
  another team's project, or a task they're doing into their own Just me
  list, from its Project chip (see
  [My dashboard](my-dashboard.md#the-site-admins-my-dashboard)).

### Planning ahead

Each task has a Plan card with three fields that save the moment they change.

- **Repeat.** Every work day, every week on chosen days, every 2 weeks on
  chosen days, every month on a date, every 3 months from a first date, or
  the last work day of each month. See [Repeating tasks](repeating-tasks.md).
- **Snooze until** a date. Until the person's own morning of that date, the
  task is left out of their check-in's pick list and My tasks' Open tab
  ("1 snoozed task is hidden until its day"). The project page still shows it,
  with "Snoozed until Dec 1", so whoever handed it out still sees it. "Wake it
  now" ends the snooze. A task left over from yesterday's check-in still has
  to be carried over or dropped with a reason: snoozing never answers for it.
- **Waiting on** up to 10 other tasks in the team, each picked by searching
  titles, with "Add another task" for the next. The search leaves out tasks
  it already waits on, says Searching… while it looks, offers Try again when
  it fails, and says "No tasks match." only for a real empty result. The Plan
  card lists them, each with an hourglass or a tick for Done and an X to take
  it off. A card reads "Waiting on: Get the logo approved" while one is still
  open and "Waiting on 2 tasks" while more are, and each of the others shows
  "Holding up: Launch the site". Once every one is Done, the waiting task
  shows "Ready to start" and its person gets "Anna finished what your task
  was waiting on", once, as the last one is finished. One in the bin doesn't
  hold it up. A task can't wait on itself or on anything already waiting on
  it, however far down the line. A task in a project the reader isn't on
  reads "1 task in another project", never its title; a card names it only
  when both are in the same project. Links made before 12 Oct 2026, when a
  task could wait on one task, read as a list of one.
- **Remind me**, from the task's More menu, picks a day for the person's own
  reminder. On that day, at their own check-in time, the bell says
  "Reminder: Write the About page" with the project's name under it, and
  opens the task. Each person has at most one per task, and picking a new day
  replaces it (Tyler's choice, 12 Oct 2026). Nobody else sees it. The Plan
  card says "Reminding you on Thu, Oct 16, at your check-in time." with Take
  it off. It is sent once, on any day, work day or not, and a day missed
  while the server was down is sent on its next pass. A task in the bin, or
  one the person can no longer see, sends nothing and the reminder goes.
  Leaving the team takes a person's reminders off. The bell is the only
  reminder, as Tyler ruled.

### Just me tasks

- **A task can be "Just me"**, picked as the project in New task or in the
  check-in's "Add a task for yourself". Only that person and the site admin
  see it (Tyler, 16 Oct 2026: "Tyler sees private things too"). It shows on
  their My dashboard and in their check-in. The site admin finds each
  person's list on Projects as "Just me · Ben Tester", and has no list of
  their own.
- **On the Team dashboard** it reads "1 personal task", never its title, for
  everyone.
- **They live in a project of the person's own**, made the first time they
  use it, which never shows on an employee's Projects page and can't be
  shared, renamed or archived. Its page (reached from a task's link) says
  only they and the site admin see it.
- **It can be moved into a project later** with Move to project (Tyler's
  choice, 10 Oct 2026), and then that project's members see it.

### The bin

- **Deleted project notes wait in the same bin**, marked "Note", for the
  same 30 days. Delete doesn't ask for a note, and Bring back is for
  everyone who can see the project. See [Project notes](project-notes.md).
- **Delete moves a task to its project's bin** for 30 days. Both ways a task opens ask the same question first: "Delete
  this task? It moves to the project's bin with its chat and files,
  and can be brought back for 30 days." In a panel that's a confirm window
  (on the project page, from Delete task in the ⋮ menu); in the
  task's window it's a line in the footer, so a window never opens over a
  window. It leaves every list at once, and its history notes who
  deleted it. When it was the open one, the list's next first task opens.
- **Bin**, at the foot of the tasks panel's More menu (it sat beside New task
  until 13 Oct 2026), lists what was deleted,
  by whom and when, and how long it has left ("12 days left", "1 day left",
  then "Goes today"), with Bring back. A task comes back whole: chat,
  files and history.
- **Who may bring it back:** the same people who may delete it, that is
  whoever made it and the site admin (Tyler's choice, 10 Oct 2026).
- **Empty bin** is for the site admin, and asks first in the Bin
  window's own footer: "Empty the bin? This can't be undone." with Keep them
  and Empty bin. Bring back spins on the row being brought back.
- **A link to a binned task** says "That task is in the project's bin. Bring
  it back from the Bin to open it." to anyone who can see the project. Anyone
  else is told only that the task is gone or they can't see it.
- **After 30 days** the daily job deletes the task for good, files first. If
  storage can't remove a file, the task stays in the bin and the job tries
  again on its next pass, so no file is left behind without its task.
- **Files in the bin still count** toward the team's 5 GB until it is
  emptied.
- **A check-in line about a binned task** keeps its title but can't be
  opened, and its day doesn't count it as a blocker.

## Handing a task over

- **Anyone can hand a task to anyone on the project.** The task records who
  handed it out. It also kept who first handed it out, for who could change
  a template's fields, until task templates and their fields were removed
  on 6 Nov 2026 (Tyler: "We need to remove the tasks templates feature
  too").
- **Every hand-over writes history and tells the person**, whether it's one
  task, many ticked rows or a pasted list.
- **Waiting.** A task handed to someone else shows Waiting until they accept
  it. Taking a task yourself skips Waiting.
- **A note with the hand-over.** An optional line, up to 200 characters,
  wherever a task is handed to someone: the task's person picker (picking
  someone else opens a "Note for Priya (optional)" line with Hand over and
  Cancel before anything changes), New task, bulk Hand to and Hand over all.
  It rides in the bell, "Anna gave you a task" over "Write the About page:
  Client wants it by Thursday", shows on the task beside Waiting until it's
  accepted, and stays in the History line. An empty note changes nothing.
  Bulk Hand to says the one note goes with every ticked task.
- **A due date on a day off says so** (Tyler, 20 Oct 2026, the warning
  line only, with no greyed days on the calendar). When a task's due date
  falls on its person's time off or on a team holiday, a line in amber under
  the date reads "Leo Hart is away Dec 4." or "Dec 25 is a team holiday,
  Christmas Day.": in New task's dropdown and window, in the task's Dates,
  and beside the note when handing a task to someone away that day. The
  List's Due cell and the bulk Due date close as soon as a day is picked, so
  they say it in a message once the date has saved. It only warns: the date
  still saves. Only the dates of time off travel, never a reason
  (`loadDaysOff` in `team-running.ts`, `lib/project/days-off.ts`). A Done
  task shows no line.
- **Who has room.** Each name in every hand-to list, New task's Assigned to,
  the List's Assigned to cell and the Hand to on Need your attention among
  them, shows "6 open", and
  "Away until Dec 4" when today falls in their time off. The count is the
  Workload tab's for the same viewer, so a member counts only their own
  projects (`loadPeopleRoom` in `team-running.ts`). Only the dates of time
  off show, never a reason. Handing to someone away is still allowed. The
  counts load when the list opens; until then names show alone. The site
  admin is on no team, so the counts are those of the project's own team.
- **Accept all** on My dashboard accepts every task waiting for me, each on
  its own (see [My dashboard](my-dashboard.md)).
- **Accept or hand back.** The person it was handed to can accept it, or hand it
  back with a one-line reason. A handed-back task returns to whoever handed it
  out, with "Ben handed this back: …" on it. If that person has left the
  project, the task is left with nobody assigned.
- **Deleting** is for whoever made the task and the site admin. It moves
  the task to its project's bin (see The bin below).

## Asking for more time

So a new date is agreed between the two people instead of quietly moved
(Tyler picked this on 20 Oct 2026).

- **Who asks:** the person doing the task, from "Ask for more time" in the
  task panel's ⋮ menu and the task window's three-dot menu, on a task that isn't Done and has a due
  date. A card opens at the top of the task with "New due date", which must
  be after the current one, and "Why", one line. Nothing changes yet.
- **Who answers:** whoever handed the task out. When nobody did, or they
  made it themselves, the site admin answers (Tyler's pick). The site admin
  can always answer. They get "Ben asked you for more time on a task" in the
  bell with the two dates and the reason.
- **The card on the task** reads "Asked for Fri, Dec 5" and "Ben asks to
  move the due date from Wed, Dec 3 to Fri, Dec 5: Waiting on the client's
  photos". The person answering gets Yes, move it, and No, keep the date with
  an optional line of why. Everyone else reads "Waiting for Anna to answer."
- **Yes** moves the due date to the day asked for, all day, and counts toward
  "Date moved 3 times" like any other move. **No** keeps the date. Either way
  the asker gets "Anna answered your ask for more time" with the answer.
  Both write History, and both have a switch in My notices.
- **One ask at a time.** A new ask replaces the open one. The ask ends by
  itself when the task is Done, handed to someone else, put in the bin, or
  its date is moved to the day asked for or later by anyone.
- **It's never a lock.** Anyone on the project can still change the date
  directly, as before.
- **Where it lives:** `more_time_day`, `more_time_reason`,
  `more_time_by_user_id` and `more_time_asked_at` on `project_tasks`
  (`drizzle/0130_project_more_time.sql`), rules in
  `src/server/project/more-time.ts`.

## Asking for a review

So whoever hands out work can check it before it counts as finished.

- **"Needs review"** is a switch on the task, for whoever handed it out or
  made it. Whoever turns it on is the reviewer. Anyone else sees "Needs
  review: Anna checks it once it's Done."
- **When it's marked Done** the task stays Done and shows "Waiting for
  review" on the task, the Board and the lists. The reviewer gets "Priya
  finished a task for your review" instead of "marked a task Done".
- **Confirm or Send back.** The reviewer (or the site admin) confirms
  it, or sends it back to Doing with a one-line reason, and the person
  assigned gets "Anna sent a task back to you" with the reason. Both write
  history.
- **A mark on Done, never a status of its own.** Waiting for review is not a
  status (Archived, the fifth, is unrelated). A task waiting for review counts as Done in progress bars and the four
  figures (Tyler's choice, 11 Oct 2026).
- **Nobody to review it confirms itself**: when the reviewer marks it Done
  themselves, or has left the project, it just stays Done. Turning the switch
  off while it waits does the same.
- **Where it lives:** `needs_review`, `reviewer_user_id` and
  `review_waiting_since` on `project_tasks`, rules in
  `src/server/project/task-review.ts`.

## Thanks

- **A Thanks button on a Done task**, for anyone who can see it but the
  person who did it. They get "Maya thanked you for a task" with its title.
- **One thanks per person per task.** After it, the task says "You thanked
  Priya." Thanking yourself isn't offered.
- **The Check-ins tab** shows each day's thanks in one small line per person
  (see [Teams and invites](teams-and-invites.md#thanks-on-the-check-ins-tab)).
- **No counts and no leaderboard.** It's a small touch, never a score.
- **Where it lives:** `project_task_thanks`,
  `src/server/project/task-thanks.ts`.

## Doing per person

- **An optional limit in Project settings**, "Doing per person", from 1 to
  99. Empty means no limit.
- **Over it, the Board's Doing column says so**: "Leo has 4 in Doing (limit
  3)" under its heading, with a warning mark. Grouped by person, the line
  sits in Leo's own row. It counts every task on the
  project, whatever the filters show.
- **It only warns.** Nothing is blocked, or it would get in the way of real
  work. No limit, no lines (`src/lib/project/doing-limit.ts`).

## Bell notices

Thirteen notices about a task, each opening it in the right panel of its
project page:

- **"Anna gave you a task"** when a task is handed to you.
- **"Ben handed a task back to you"** with the reason.
- **"Ben marked a task Stuck"** with the reason.
- **"Ben unblocked a task"** when it leaves Stuck for To do or Doing.
- **"Ben marked a task Done"** once, when it becomes Done.
- **"Anna commented on a task"** to the person assigned, whoever handed it
  out, whoever made it, the task's followers, and whoever the message replies
  to.
- **"Anna asked you about a task"** to each person tagged with @ in the chat.
- **"Anna finished what your task was waiting on"** to the person on a task
  that was Waiting on the one just marked Done.
- **"Priya finished a task for your review"** to the reviewer of a task that
  needs review.
- **"Anna sent a task back to you"** with the reason, when a review sends it
  back.
- **"Maya thanked you for a task"** to the person who did it.
- **"Anna gave you 3 tasks"**, the same notice as Hand over all, to a new
  member for their starter tasks.

Stuck, unblocked and Done go to whoever handed the task out, or whoever made
it when nobody did, to the task's followers, and to the project's lead. That way the person who hands
work out hears when it's finished or moving again without asking. Marking
several rows Done sends one notice per task.

Two come from teammates about the check-in rather than a task, and open the
Team dashboard on that day: **"Maya answered your blocker"** and **"Leo
mentioned you in their check-in"** (see
[The morning check-in](morning-check-in.md)).

Two come from a project's chat and open it on its Chat tab: **"Anna tagged
you in a project chat"** and **"Anna replied to you in a project chat"** (see
The project's chat above). One comes from the team: **"Maya posted an
announcement"** to everyone on the team, which opens the Team dashboard (see
[Teams and invites](teams-and-invites.md#the-teams-announcement)). A reaction
sends no notice.

Four more come from the app itself, with nobody as the sender:

- **"Due tomorrow"** with the task's title, to the person assigned, at their
  own check-in time on the work day before the due date. When the next work
  day is after a weekend it names the day: a task due Monday says "Due Monday"
  on Friday.
- **"Overdue"** with the title, at their check-in time on the first work day
  after the date passed. Dates more than a week gone don't send one, so
  turning this on didn't flood anyone's bell with old dates.
- **"5 of 6 checked in, 1 blocked"** to the site admin, once per work
  day (see [The morning check-in](morning-check-in.md)).
- **"Reminder: Write the About page"** to whoever set Remind me on that task,
  on the day they picked (see Planning ahead above).

Each task sends each reminder once per due date, and moving the date sends a
fresh one for the new day. Done tasks, tasks in archived projects and tasks
with nobody assigned send none. When more than three of one kind come at
once, such as four tasks due tomorrow, they arrive as one notice, "4 tasks due
tomorrow", which opens My dashboard.

Nobody is told about their own action, and nobody gets two notices for one
change: a tagged person gets "asked you about" instead of "commented on", and
a follower who also handed the task out gets one. A notice only goes to
someone who can still see the project, so a person who has left the team or
the project never gets a task's title in their bell. The words live in
`src/lib/project/notices.ts`, and the shell's bell reads them back to draw each
row without asking the server. Each notice sits under a Tasks tab in the bell.

### Switching a kind off

Each person picks which kinds reach their bell, in **My notices** on
[My dashboard](my-dashboard.md#left-me). Tyler's choices on 12 Oct 2026:

- **A kind switched off is never sent to that person.** Everyone else still
  gets theirs. The app checks the switches as it writes each notice, so the
  shell's bell, and its site-wide switch for app admins, are untouched.
- **Three kinds always arrive and aren't listed:** "Time to check in", a
  person's own "Reminder: …", and tags ("asked you about a task", "tagged you
  in a project chat", "mentioned you in their check-in").
- **Every other kind has a switch**, "Due tomorrow" and "Overdue" included.
  "Gave you a task" also covers "gave you 3 tasks". The morning summary and
  "joined the team through the link" go only to the site admin, so only
  they see those two switches.
- **Everything starts on.** Only switched-off kinds are saved, one row each
  in `project_notices_off`. Reminders a switched-off kind would have sent are
  still used up, so switching it back on never brings a pile of old ones.
- **Where it lives:** the list in `src/lib/project/notice-switches.ts`, the
  check in `withoutSwitchedOff` in `src/server/project/notices.ts`, and the
  saving in `src/server/project/notice-switches.ts`.

## My tasks

Every task assigned to me, across every project I can see, is in the middle
of [My dashboard](my-dashboard.md), with Today, Open and Done tabs. The Open
tab is grouped by when each task is due, with Waiting for my answer first. Ticked rows can be marked Done together. A
task picked on 3 or more check-ins and still not Done shows "Picked on 4 days"
(see [History](history.md)).

## The left menu

The shell keeps its menus in the database, and an app can't edit the shell code
that writes them. So a background job (`src/server/project/navigation.ts`,
listed in `src/app/server-options.ts`) adds a "Work" section with My dashboard,
Projects and Team to the members' menu and to each admin menu.

- **Each menu gets the section once.** The job writes down which menus it has
  done in `project_navigation_added`. An admin who later removes a link in
  Settings keeps it removed.
- **My dashboard is first in the admins' menus again** since 23 Oct 2026,
  when the site admin got a My dashboard of their own (see
  [My dashboard](my-dashboard.md#the-site-admins-my-dashboard)). It had left
  them on 16 Oct 2026 by a pass marked `workspace:<id>:no-my-dashboard`; the
  pass marked `workspace:<id>:admin-my-dashboard` puts it back first where it
  is missing.
- **A link added or taken out later gets its own pass.** Task templates
  went after Team in menus that already had the section on 12 Oct 2026, and
  left every menu on 6 Nov 2026 by the pass marked `members:no-task-templates`
  and `workspace:<id>:no-task-templates`. A menu whose admin removed the whole
  Work section stays without it.
- **Why not a migration.** On a brand-new install the first admin menu doesn't
  exist until the first admin signs in, which is after the migrations run.

## Where it lives

- **Tables:** `drizzle/0094_project_teams_projects_tasks.sql`, the chat's
  tags, followers and files in `drizzle/0097_project_task_chat_and_files.sql`,
  the old sections, the order, `completed_at` and pins (stars) in
  `drizzle/0099_project_finding_and_sorting.sql`, and the new history kinds
  in `drizzle/0100_project_making_and_changing.sql`,
  repeating, snoozing, waiting, "Just me" and the bin in
  `drizzle/0101_project_planning_ahead.sql`, and a project's due date and the
  Activity tab's kinds in `drizzle/0102_project_projects.sql`, and priority,
  the newer repeats, `project_task_waits`, the due-date move kind,
  and `project_task_reminders` in
  `drizzle/0111_project_planning_tasks.sql`, described to the code in
  `src/server/project/schema.ts`. A task's `start_date` is in
  `drizzle/0113_project_nine_features.sql`. The old manual project status, the lead,
  client and "Everyone on the team", milestones, project events and
  templates are in `drizzle/0117_project_more_for_projects.sql`. The old single `waiting_on_task_id`
  column is still in the database, unread, until the move to
  `project_task_waits` is proven on the live database; a later migration
  drops it. Steps' tables and columns were dropped in
  `drizzle/0151_project_remove_steps.sql`, and task templates' tables and
  columns in `drizzle/0153_project_remove_task_templates.sql`.
- **Search and saved views:** `src/server/project/search.ts` and the
  search's indexes in `drizzle/0110_project_finding_and_seeing.sql`, its
  endpoint in `src/lib/api/project/finding.ts`, screen
  `task-search-header.tsx`. Views are the shell's (`src/server/saved-views.ts`,
  the table `saved_views`, `src/components/shared/saved-views.tsx`); Project's
  `src/server/project/saved-views.ts` registers its two screens in
  `src/app/server-options.ts` (who may keep views, which filters a view keeps,
  the names it records) and `src/components/project/saved-views.tsx` adds the
  task filters' wording and Edit view's rows. `drizzle/0129_project_saved_views_to_shell.sql`
  copied the old rows across. The search's indexes need Postgres's `pg_trgm`; where
  it can't be loaded (the in-memory test database) the search runs without
  them and gives the same answers.
- **Rules:** `src/server/project/projects.ts` and `src/server/project/tasks.ts`,
  with the chat, followers and files in `task-chat.ts`, `task-followers.ts` and
  `task-files.ts` beside them, and pasting, duplicating, moving and bulk
  changes in `task-changes.ts`, and repeat, waiting and the bin in
  `planning.ts`, with its jobs in `planning-jobs.ts` and "Just me" in
  `personal.ts`. Remind me is in `task-reminders.ts`, sent by
  `sendTaskReminders` in `reminder-jobs.ts`, with its endpoint in
  `src/lib/api/project/planning.ts`. Copy project is in `projects.ts` and
  the Activity tab in `project-activity.ts`.
- **Endpoints:** `src/lib/api/project/`.
- **Screens:** `src/components/project/`. A task's right panel, on the
  project page, My dashboard and the Team dashboard, with its ⋮ menu, is
  `task-side-panel.tsx`. The Filter popover is `task-filter-popover.tsx` and
  the header's due-date, search and members dropdowns `task-header-controls.tsx`.
  New task's dropdown is `quick-new-task.tsx`, and a task made from a Board
  column moves there through `src/lib/project/new-task-status.ts`. Project
  settings' Members card is `project-members-card.tsx`. The Board is
  `task-board.tsx`, the Calendar tab `task-calendar.tsx`, the Timeline tab
  `task-timeline.tsx` and the Files tab `project-files.tsx`.

## Sample data to look at

`node scripts/project-sample-data.mjs you@example.com` puts a sample team on the
local database, owned by the account you name: three made-up teammates, two
projects, twenty tasks across every status (four of them Waiting), and three
weeks of check-ins.

- **The check-ins** cover the last 15 work days, with weekends as days off.
  "Set up redirects from the old site" is picked on five days in a row and
  ends Stuck, so it shows "Picked on 5 days". Leo is late now and then, drops
  two tasks with reasons, and Priya missed one day. Your own last check-in
  leaves two tasks unfinished, so your check-in window opens with them.
- **Done tasks have finish dates.** "Cookie banner" finished three weeks ago,
  so the Board's Done column shows "Show 1 older".
- **On a work day** Maya and Leo have already checked in today (Leo late) and
  Priya hasn't, so the Team dashboard's check-ins have all three states on it.
- **The team uses this machine's time zone**, so "today" is your today.
- **Local only.** It refuses any database that isn't on this machine.
- **Your account must not be on a team yet.** It refuses otherwise and changes
  nothing.
- **The made-up teammates have no password**, so nobody can sign in as them.
- **It makes no workspaces and touches no menus.**
