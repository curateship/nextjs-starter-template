# Tasks

Today's plan and the six days after it, at `/tasks`, and today's plan in the
Tasks card on `/timer`. A task has a title, a Low/Normal/High priority, an
optional estimate of 1 to 20 sessions, a done count shown as
`done/estimate sessions` ("2/4 sessions"), an optional repeat rule, an optional project
([Projects](projects.md)), up to ten steps and up to three tags.

## How the page looks

Drawn to Tyler's design of 7 Oct 2026
(`assets/pasted-image-1791402542044283000.png`), in
`src/components/pomodoro/tasks-page.tsx`.

- **The header:** a 36px "Tasks" title and one line under it, with All tags
  on the right.
- **Seven day cards** in a row: the weekday, the date in large type, and an
  orange dot per task (up to five). Today's weekday reads TODAY in the darker
  text orange (`--p-accent-2`), 4.73 to 1 on a card that is not selected. On
  the selected card the tint is see-through and the background photo shows
  behind it, which still reads under 4.5 to 1 in light mode,
  and the chosen card has an orange border. Underneath they are still a tab
  row, so the arrow keys move between days.
- **The day's panel** reads "Today · Wednesday", with a bar and "0 / 3 done"
  on the right (or "2 planned" for a later day). Its rows have no frame of
  their own, and the add box sits under a full-width line with an Add task
  button. Today and the days ahead are drawn the same way, and so is the
  Tasks list on the front page, because they share the rows and the add box.
  The front page draws the rows larger, with a round tick and the project as
  a pill; see [Timer](timer.md).
- **The tick takes a press a little outside it.** An invisible area
  (`rowTapArea` in `lib/pomodoro/tap-area.ts`) makes the 20px tick a 37 by
  33px target on a phone without changing how it looks. It reaches about 8px
  left and right, short of the drag handle and the title, and about 6px up
  and down, so two rows' areas stop 1px apart and a press never ticks the
  wrong task.
- **Days are written in English, the way Stats writes them** ("Tue, Oct 6"),
  whatever the browser's language, through `lib/format/calendar-day.ts`.
- **A row lightens under the pointer**, on every one of those lists, because
  the wash sits on the shared row frame (`TaskRowFrame` in
  `today-task-list.tsx`). It shows mid-focus too, while the task cannot be
  picked.
- **Projects** as cards, then **Past tasks**. See [Projects](projects.md) and
  [Rollover and archive](#rollover-and-archive).

## How it behaves

- **Create** with the "Add a task" field: press Enter, or click Add beside it.
- **Rename by double-clicking the title**, on the timer's Tasks card and on
  every day of the Tasks page (Tyler, 16 Oct 2026: "Double clicking on task
  should let me rename it"). The title becomes a box with the old title
  selected. Enter or clicking away saves, Escape puts the old title back, and
  a blank or unchanged title saves nothing. A failed save raises the error
  toast and leaves the box open with what was typed. Renaming works
  mid-focus too, while picking another task does not (`TaskTitleRename` in
  `today-task-list.tsx`).
- **Edit from the settings button** on a row. It opens a small window under
  the button, and the list stays where it is. The window holds labelled
  fields for title, priority, estimate, due date, repeat, project and tags, and ends
  in Cancel and "Save changes". Tyler asked for this on 7 Oct 2026 in place
  of the row turning into fields (`TaskSettingsWindow` in
  `today-task-list.tsx`). The window keeps 16px from the edge of the screen
  on a phone.
- **Closing the window drops what was typed.** Cancel, Escape or a click
  outside close it without saving, and the keyboard lands back on the
  settings button. Picking from a dropdown inside it does not close it.
- **What you typed is never thrown away.** Enter on an empty or all-spaces
  box sends nothing, keeps whatever was in the box, marks it with
  `aria-invalid` and raises the error toast saying a task needs words. The box
  clears only when a task was actually added. The same holds in the timer's
  task list and on the Tasks page (`addTask` returns false for a blank title).
- **The window stays open until its save has landed.** Save shows a
  spinner while the request is out, and a second press does nothing. On
  success the window closes. On a failure it stays open with your edits
  still in it, the error toast says what failed, and Save can be pressed
  again. A blank title is refused before anything is sent, the same way.
- **The repeat is checked too.** It is saved after the task, and if the repeat
  is refused the toast says "The task was saved, but its repeat could not be",
  and the window stays open so it can be picked again.
- **Reorder by drag** on the Tasks page and on the timer — mouse, touch or
  keyboard — with dnd-kit, announced to screen readers (`src/components/pomodoro/today-task-list.tsx`). The server
  only accepts an order that names today's full active list exactly once
  (`TASK_ORDER_MISMATCH` in `src/server/pomodoro/tasks.ts`); a refused order
  rolls back on screen and reloads the list.
- **A tick releases fireflies.** Six small teal glows, the logo's, lift off
  from the tick box, drift apart and fade in about a second and a half
  (Tyler, 15 Nov 2026: "Build the fireflies lifting off from the tick box").
  They are drawn where the tick box was at the press, so they stay put while
  the row drops to Done today. Taking a tick back off releases none, and none
  are drawn with the device's reduce motion setting on. A tick the server then
  refuses has already had its fireflies. `flowfly/release-fireflies.ts` draws
  them. See [The Flowfly logo](brand-logo.md).
- **Complete and reopen** with the row checkbox. Completing adds one to the
  day's `tasks_completed` stat, reopening takes it back. Completed tasks
  sit in their own group under a "Done today · 2" heading, struck through,
  with the same repeat, project and priority marks as an active row. A
  completed row has no edit button, because the server refuses edits to a
  finished task; reopen it first.
- **The timer and the Tasks page draw the same list.** Both use
  `TodayTaskList` and its one `TaskRow` in `today-task-list.tsx`, built from
  the shared Checkbox, Button and Input, and the same `NewTaskForm` add box.
  The two are the same down to the drag handle: Tyler asked for dragging on
  the timer page too on 7 Oct 2026, and before that the timer's rows had
  none. The timer used to keep its own copy with a tick drawn in CSS, bare
  buttons and a native input, and the two had drifted apart. A fix to one
  list is now a fix to both.
- **Remove** marks the row `abandoned`; it keeps its finished sessions.
  An open task and a done one can both be removed. A done task's tick stays
  in that day's done count, because the work was finished.
- **The X asks before it removes.** A window titled "Remove this task?" says
  the task comes off the list and its finished focus stays in History, and
  for a repeating task that it still comes back on its next repeat day.
  Cancel, Escape or the window's own X keep the task. Tyler asked for this
  on 7 Oct 2026 (`RemoveTaskButton` in `today-task-list.tsx`, used on today's
  list, the timer card and days planned ahead).
- **A tick, and a removal once confirmed, land on the press, not on the
  answer.** The row moves straight away and the request goes afterwards, so
  three tasks ticked in a row keep up with how fast you press. A guest always
  worked this way; an account used to wait for the round trip, which made
  signing in feel slower than not bothering.
- **The server's answer is still the truth.** `togglePersistentTask` answers
  with the row's status and its done count, and both are written on top when
  they arrive, so a tick the server disagrees with is corrected rather than
  kept.
- **One press sends one request.** While a row's own request is in flight its
  checkbox and its X are switched off (`pendingTaskIds` in
  `src/lib/pomodoro/use-pomodoro.ts`), so a fast double press cannot send two.
- **A failed tick or removal puts that one row back** and says why in the
  shared error toast: "The task could not be updated." or "The task could not
  be removed." Only the row that failed moves, because another row's answer may
  have landed while this one was in the air. A removal that failed comes back
  where the ordering rules put it, and gets its selection back only if it still
  held it when it left.
- **While the list is loading it says so.** "Loading your tasks…" stands where
  "No active tasks." would, and the archive says "Loading past days…", because
  an empty state and a loading state mean opposite things and the empty one
  arrived first on every visit. The card keeps its own frame around the line so
  nothing jumps when the rows land. A guest is never loading: those tasks come
  out of the browser's own storage in the same breath as the page.
- **The focus task:** clicking a row's title picks it, only while the timer
  is fully idle. The next focus session carries its id, and completing that
  focus adds one to the task's count (`completeProductivitySession`).
- **A row you cannot pick says why.** While a focus is counting down the title
  button is off and reads "Pause or finish the focus to choose a different
  task". A finished row has no pick button at all, only its struck-through
  title. The sentence comes from `src/lib/pomodoro/disabled-reasons.ts`.

## Using the list by keyboard

- **The reason on a greyed-out row is reachable by Tab**, not only by mouse.
  A disabled button cannot take focus, so `ui/disabled-reason.tsx` puts the
  tooltip on a wrapper that can.
- **The drag handle is a 28px target with a visible focus ring.** It had no
  size or padding class at all, so it was a 16px icon to aim at and nothing
  showed when a keyboard landed on it — even though the keyboard reordering
  behind it already worked. Space or Enter picks a task up, the arrows move
  it, Space or Enter drops it, Escape cancels.
- **The repeat rule is part of the row's name, not a tooltip.** The old
  tooltip hung off a bare `<svg>`, which nothing can focus, so the rule was
  mouse-only; a focusable trigger inside the title button would not be valid
  HTML either. A screen reader now reads "Chapter three. Repeats Monday to
  Friday" as one name, and the small repeat icon stays as the visual cue.

## Planning the week ahead

Seven day cards sit above the list on `/tasks`: Today, then the next six
days ("Thu 8", "Fri 9" and so on). Pick Thursday and the panel shows
Thursday's list, with its own "Add a task, press Enter…" box. A day holding
tasks shows an orange dot for each, up to five. Tyler picked seven days on
7 Oct 2026.

- **A task planned for Thursday is on Thursday and nowhere else.** It is not
  on today's list, the timer cannot pick it, and it cannot be ticked. On
  Thursday morning it is simply part of Thursday's list.
- **A day ahead can be edited, given steps and tags, and cleared.** The
  editor there has no repeat picker, because a repeat is made by the
  morning's rollover from the day's own copy. Drag-to-reorder is today's
  only.
- **The window is enforced by the server.** A tick on a task planned for a
  later day is refused, so it can never add to today's completed count. A
  create or an edit for a date in the past or more than six days ahead is
  refused
  (`PLANNED_DATE_OUT_OF_RANGE`, `isPlannableFutureDay` in
  `src/lib/pomodoro/plan-ahead.ts`), worked out against the account's own
  today, not the browser's.
- **Nothing planned ahead means nothing changes.** Today's screen, the timer
  and the rollover behave exactly as before.
- **The timer is today only.** Its focus-task picker reads today's list and
  the server refuses a focus on any other day's task.
- **Guests do not get the strip.** A guest's tasks live in the browser and
  there is no server today to plan from.

The future day is loaded on its own by `loadPlannedDay` and kept out of the
timer's store (`src/lib/pomodoro/use-planned-day.ts`); the counts on the strip
come with the day's load (`countPlannedDays` in
`src/server/pomodoro/tasks.ts`). The list is
`src/components/pomodoro/planned-day-list.tsx`.

## Steps inside a task

A task can carry a short checklist of up to ten steps, each a line of words
and a tick. The list button on a row opens them; once a task has steps the
button reads "3 of 5". It is a checklist, not a second task system: a step
has no estimate, date or focus count.

- **Done beside the "Add a step" box folds the steps away**, the same as
  pressing the row's steps button again. Tyler asked for a close button on 7
  Oct 2026; it was a small X until the remove button beside each step was an
  X too, and a slip of the finger deleted a step. Now close is the word Done
  and remove is the bin (`Trash2Icon`), so the two never look alike.
- **Ticking the last step does not complete the task.** The task's own tick
  stays separate and manual.
- **An eleventh step is refused** by the server under a lock on the task row,
  so two quick presses cannot both get in (`TOO_MANY_STEPS`).
- **A finished task's steps are frozen.** They show as they were left, with
  nothing to press, and the server refuses changes to them.
- **On a phone the first step starts from the settings window.** The row
  has no room for an empty steps button, so until a task has a step the
  window shows an "Add steps" button that closes it and opens the steps.
- **Deleting a task deletes its steps**, through `on delete cascade`.
  Removing a task (the X) keeps both, as it always kept the row.
- **Guests have no steps.** They need a table on the server.

The steps table is `pomodoro_task_steps` (migration
`0117_pomodoro_tasks_and_planning.sql`), the server logic is
`src/server/pomodoro/task-steps.ts`, and the list is
`src/components/pomodoro/task-steps.tsx`.

## Tags

A task can carry up to three short labels, such as "admin", "email" or
"reading", that cut across projects. They are added in the task's editor:
type one and press Enter, or press one of the tags you used lately, which
appear as buttons while you type. Tyler set the cap at three on 7 Oct 2026.

- **Tags read as quiet labels**, small and grey after the title ("#admin"),
  and are left off the row on a phone, so they never compete with the title.
  A screen reader hears them as part of the row's name.
- **One spelling per tag.** Names are trimmed, spaces squeezed and lower
  cased (`normalizeTagName`), so "Admin " and "admin" are one tag, unique per
  account by a database index.
- **The picker offers the tags used in the last 30 days.** A tag nobody used
  for 30 days leaves the picker but is never deleted, so History can still
  filter by it, and typing it again brings it back.
- **The Tasks screen has a tag filter** beside the day strip. Picking
  "admin" shows only the tasks tagged admin on the day you are looking at.
  Dragging is off while a filter is on, because a drag must name every task.
- **History's sessions table filters by tag too**; see
  [Focus history](history.md).
- **The whole set is saved in one request**, after the task's own save, so a
  row never holds half an edit. If only the tags fail, the toast says "The
  task was saved, but its tags could not be" and the window stays open.
- **Guests have no tags.** The box in the editor is shut with the reason.

- **An admin can delete a member's tag** on Flowfly → Tasks → Tags (admin
  task 06, 8 Oct 2026), which lists every tag with its owner and how many
  tasks carry it. Deleting it takes the label off those tasks and leaves the
  tasks alone, and History stops offering it as a filter. The member is not
  told. One `pomodoro_audit_logs` row per press, resource `task_tags`. These
  are task tags, not the background and sound tags on the Backgrounds and Sounds pages.

The tables are `pomodoro_tags` and the join `pomodoro_task_tags`; the logic is
`src/server/pomodoro/task-tags.ts`, and the admin list is
`src/server/pomodoro/admin-tags.ts`.

## Due dates

A task can say when it has to be done by, apart from the day it is planned on.
Tyler picked this on 7 Nov 2026.

- **Set in the task's window**, in the Due field under Priority and Estimate:
  a calendar, and Clear beside it once a date is picked. No due date is the
  default.
- **The row says it in words**, after the project: "Due Nov 14", "Due Fri"
  inside the coming week, "Due tomorrow", "Due today", "Due yesterday" and
  "Overdue since Nov 3". The words are always there, so the colour is never
  the only sign.
- **Grey, then amber, then red.** Grey until the day before, amber on the day
  before, red on the day and after. Read against the account's own today, the
  same day boundary goals use (`dueDateMark` in `src/lib/pomodoro/tasks.ts`).
- **A finished task drops the mark.**
- **Moving to the next day keeps it.** The rollover copies the due date with
  the task. A repeat rule's fresh copy never has one, because a deadline
  belongs to one piece of work, not to the habit.
- **A guest's due date** lives in the browser and comes across with the
  one-time import on the first sign-in.
- **Kept private.** The due date is never on a public profile or in a room's
  people list.

The column is `tasks.due_date`, migration `0163_pomodoro_task_due_date.sql`.

## Where things live

Rows live in the `tasks` table (`src/server/pomodoro/schema.ts`, migration
`0083_pomodoro_tasks.sql`, which also points `focus_sessions.task_id` at it —
a deleted task keeps its sessions through `on delete set null`). Endpoints
are in `src/lib/api/pomodoro/productivity.ts`, all guarded. Tasks belong to
one calendar day (`planned_date`).

## Rollover and archive

Opening the app copies every still-active task from an earlier day onto
today's list — priority, estimate, project, repeat rule, done count, steps,
tags and order intact — and marks each original as `carried`, linked to its
copy (`rollOverTasks` in `src/server/pomodoro/tasks.ts`, run by the load
itself; there is no scheduled job).

- **Steps come with their ticks.** A carried task is the same unfinished
  job, so 3 of 5 yesterday is 3 of 5 today. Tyler's call on 7 Oct 2026.
- **Tasks planned for today stay on top.** Only earlier days are read, so a
  task planned ahead for today is never copied twice. Yesterday's leftovers
  land under it. Tyler's call on 7 Oct 2026: carry the leftovers, below the
  plan, rather than skip them.
- **A repeat rule's copy starts with no steps** and wears the tags of the
  rule's last copy.

The Past tasks panel at the foot of the page groups past days newest first.
Each row has a dot and a word on the right: green (`--p-success-text`) for Done, grey for
Abandoned. Hide folds the list away for the visit, and Show brings it back.

- **A carried task is listed once.** Its copy is in Today, or further up the
  archive if it moved again, so the carried original is not drawn at all, and
  the archive's count leaves it out. The focus it earned before it moved still
  counts in History, which adds up sessions rather than this list. A run of
  days that only held unfinished tasks says "Nothing was finished or abandoned
  on these days. Unfinished tasks moved on to Today." Until 7 Oct 2026 these
  rows showed as an orange "Carried over", so the same task sat in Today and
  in the archive.

- **It loads whole days, about 50 tasks at a time.** The page runs on to the end
  of the day the 50th task falls on, so a day is never cut in half
  (`listArchivePage` in `src/server/pomodoro/tasks.ts`). A cut at exactly 50
  rows used to drop the rest of the last day without saying so.
- **The label says when it is a cut-off.** "Past tasks · 52+" while older
  days exist, the plain "Past tasks · 12" once everything is shown, and no
  number while nothing is listed (`src/lib/pomodoro/task-archive.ts`). It used
  to read "50 past tasks", which looked like a total.
- **Show older loads the days before the oldest one on screen.** When nothing
  older is left, the button goes and a line says "That is everything, back to
  your first day." A member with one page or less never sees the button.
- **A day never shows twice.** Each press asks for days strictly before the
  oldest shown. If the page's own load returns a first page ending on a
  different day, which only the midnight rollover does, the older pages are
  dropped and Show older starts again.

## Repeating a task

A task can come back every day, Monday to Friday, or on days you tick. The
repeat is set in the task's own editor, next to the project, and a repeating
task shows a small repeat icon after its title, and which days it repeats on
is read out as part of the row's name.

- **The rule is a row of its own**, `pomodoro_task_repeats` (migration
  `0093_pomodoro_task_repeats.sql`), not a column on the task. A task belongs
  to one calendar day and a rule outlives every day it makes.
- **The picked days are one seven-bit number**, bit 0 Sunday through bit 6
  Saturday, so "every day" is all seven bits rather than a separate kind and
  two fields can never disagree. `src/lib/pomodoro/task-repeats.ts` holds the
  arithmetic and is the only place that reads a weekday.
- **The rollover asks each rule for the day's copy**, after it has carried
  yesterday's unfinished tasks. That order is what stops one task arriving
  twice: a carried copy keeps the rule's id, so the rule finds it and adds
  nothing. A unique index on `(repeat_id, planned_date)` backs that up, for
  the case of two browser tabs loading the day at the same moment.
- **Completing today's copy never touches the rule.** Tomorrow's copy still
  arrives, with a done count of zero.
- **Ending the repeat deletes the rule row**, which stops future copies. The
  days it already made stay exactly where they are, through
  `on delete set null` on `tasks.repeat_id`.
- **Editing a repeating task edits the rule too.** Rename it and tomorrow's
  copy has the new name, because the rule keeps its own copy of the title,
  priority, estimate and project (`updateTaskPlan`).
- **Removing today's copy does not bring it back on reload.** The removed row
  still holds the rule's id for that day, so the unique index refuses a second
  one. The rule resumes tomorrow.
- **Guests cannot repeat a task.** The copy is made on the server each
  morning and a guest has no rollover, so the control is shut with that reason
  rather than hidden.
