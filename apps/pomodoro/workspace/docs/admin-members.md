# Members in the admin

Clicking a member's name on any Flowfly list opens everything about them in
the right panel (admin task 06, 8 Oct 2026, moved out of its window on
13 Nov 2026 with Tyler's picks "Member on the right", "One record per person"
and "Member owns-everything tabs"). The lists themselves are in
[The Flowfly admin dashboard](admin-dashboard.md). This file covers the
member's record and the two repair tools in it.

## The member's record

- **It opens from a name.** Every Flowfly list draws a member's name the same
  way (`MemberName`). Clicking it puts `?member=<userId>` in the address
  and shows them on the right in place of the open row; clicking a row brings
  the row back. Back undoes it, and the address can be handed to another
  admin.
- **Rows that are people open it too:** Members → Profiles and Made-up members, and
  Safety → Blocks' Most blocked. A profile is
  not a record of its own any more.
- **It loads its own data**, so it reads the same wherever it opened. The list
  beside it does not reload. It is `AdminMemberRecord` in
  `src/components/pomodoro/admin-member-record.tsx`, drawn in the shell's
  `RecordFrame` the way the shell's Users list draws a person.

The header: their initials, name, and "Made up" for a made-up member, their
handle and email, and one dot, orange while they are suspended or, for a
made-up member, paused.

**The footer** has Warn and Suspend (Tyler's pick, 1 Jan 2027). Its ⋮ holds the
rest: Fix a streak day, Hide profile or Show profile again, Take off the
leaderboard or Put back, Open in Users, Remove all their follows, and Delete
focus data last. Each form and question drops from the footer.

The body is four folding cards, three of them with tabs under the heading
(Tyler, 14 Nov 2026: "we need to organizie the right panel better because
right now theres too many blocks", then picked "4 cards with tabs" and
"Always the first tab"). The tabs are drawn as Project's Daily habits block
draws Today and History, so they follow Settings → Styling → Dashboard tabs.
Every card opens on its first tab for every member, because the record is
drawn fresh for each person.

The first card is Details, as on every record (Tyler, 30 Dec 2026: "every
panels must have a "Details" toggle"). It was called Profile until 1 Jan 2027.

These tabs are still the member record's own. The shell's tabs for a record
(`RecordTabs`) hold three at most, show no count, and open on the tab picked
last, so Activity's four tabs, the counts and "Always the first tab" wait for
Tyler's answer before the record moves onto them.

- **Details**, with three tabs:
  - **Account:** Handle, Display name and Bio, each changed on its line and
    saved by itself, then the plan, joined date, whether the public profile is public,
    turned off or hidden, whether they are on the leaderboard, and how many
    people they follow. Under that are links to their badges, groups,
    projects, task tags, repeating tasks and who they follow.
  - **Focus:** all-time sessions, focus time, tasks done, last day focused,
    the current and best streak, and any days an admin put back.
  - **Voice**, for a made-up member only. A real member's card has just
    Account and Focus. A half-typed voice survives a look at another tab.
- **Activity**, with four tabs:
  - **Sessions:** the last 10, newest first.
  - **Tasks:** up to ten open tasks, with the count on the tab.
  - **Rooms:** how many they hosted and how many other people's rooms they
    sat in, and the latest of each.
  - **Uploads:** the count on the tab, the total size, and the latest files.
- **Safety**, with two tabs:
  - **Warnings:** warnings and suspensions together, newest first, with the
    count on the tab.
  - **Reports:** how many are about them (and how many still wait, the count
    on the tab), and how many they filed (and how many were dismissed).
- **Admin notes**, untabbed.

Tabs that do not fit the card sit in a ⋮ at the end of the row. The owner is
told which of their fields changed, never which admin changed them. A member
with no handle shows None.

Every tab that lists things ends in a link that opens that tab of Flowfly
narrowed to them, where every row has its Delete: Sessions, Tasks, Rooms they
host, Reports, Uploads, Badges, Groups, Projects, Tags, Repeating, Bans,
Follows. The full lists live there rather than inside the record, so one
member with thousands of sessions never slows the panel.

Each count comes from the same table its list reads, so the two agree. The
focus totals are the `daily_focus_stats` rollup Focus shows.

## Fixing a broken streak

Tyler's case: a member writes in that their 40-day streak broke during an
outage on 3 Oct. The admin opens them, clicks **Fix a streak day** in the ⋮, picks
3 Oct, writes "Outage, 3 Oct", and the streak is whole again.

- **The day counts for the streak and nothing else.** It goes into its own
  table, `pomodoro_streak_fixes`, which only the streak count reads. The
  daily totals are not touched, so History's hours, the leaderboard, the
  public figures and the share card stay exactly as they were. The task asked
  for "one focus session's minutes" on the day and also that the hours not
  move; keeping the day apart is how both hold.
- **Badges never come from a fixed day.** The badge check counts real focus
  days only. A member who reaches 30 days only with a fixed day in the middle
  sees a 30-day streak but does not get the 30-day badge until they earn one
  without it. This is the guard against an admin fix becoming a way to fake a
  ranking or a badge.
- **The day is the member's own calendar day**, in the timezone on their
  profile. The form says which timezone and what today is there.
- **Refused, with a reason:** a day still to come on their clock, a day they
  already focused (it is already in the streak), and a day already put back.
- **The member is told** in the bell: "We restored Oct 3 to your streak." It
  links to History and never says which admin.
- **It is logged** as `fix_streak_day` in `pomodoro_audit_logs`, and the
  reason is kept on the fix itself.
- **There is no undo button.** A fixed day stays. Removing one is a database
  job for now.

Every reader of the streak goes through `loadFocusStreaks` or
`loadFocusSummary` in `productivity.ts`, so the timer, the streak badge
image, the streak reminder, the public profile and the share card all count
the fixed day. Two places do not. The badges panel's progress towards a streak
badge counts real days, because it is the badge check. The year-in-review best
streak is worked out from that year's focus days alone.

## Admin notes

- **Only admins see them.** Nothing a member can reach reads
  `pomodoro_admin_notes`.
- **Each note is stamped** with who wrote it and when, and, after an edit, who
  edited it and when.
- **Any admin can edit or delete any note.** Every add, edit and delete writes
  one row to `pomodoro_audit_logs` (`add_note`, `edit_note`, `delete_note`).
- **A half-written note lives as long as the record.** It survives a look at
  another tab; opening another row or member drops it.

## Hide profile and Remove all their follows

- **Hide profile** hides the public page without a report to hang it on. The
  owner is told in the bell in the same words a hide from a report uses.
  Showing it again is Show profile again, in the same place or on Safety → Bans
  under Hidden profiles.
- **Remove all their follows** deletes every follow this person made, for an
  account that followed people to spam them. Follows of them are kept. Nobody
  is told, the same as an unfollow. Logged as `delete` on `follows`.

## Where the code lives

- `src/components/pomodoro/admin-member-name.tsx`: the clickable name and the
  address change that opens the person.
- `src/components/pomodoro/admin-member-record.tsx`: the record and the notes.
  Its forms are in `flowfly/member-forms.tsx` and `flowfly/safety-actions.tsx`.
- `src/server/pomodoro/admin-members.ts`: the one read behind the record, the
  streak fix, the notes, hide and remove follows. Tested against a real
  database in `admin-members.test.ts`.
- `src/lib/api/pomodoro/admin-members.ts`: the server functions, every one
  behind `adminGet` or `adminPost`. `admin-guards.test.ts` checks that every
  Pomoder admin server function stands behind one of the two.
- Migration `0127_pomodoro_members_admin.sql`: the fixes and notes tables, the
  leaderboard hide on profiles and the revoke on badges.
