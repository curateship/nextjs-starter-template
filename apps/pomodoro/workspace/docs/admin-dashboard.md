# The Flowfly admin dashboard

Every Pomodoro admin page is one three-panel dashboard at `/admin/flowfly`,
reached from one "Flowfly" link in the admin left menu.

Tyler, 13 Nov 2026: "I want to consolidate and combine all of the app's
dashboard into one 3 panel dashboard." Then, cutting the first draft's 25
sections: "I think theres way too many dashboards. Try to consolidate them. I
think the backgrounds, sound, ai generations and members upload can be in one
dashboard. We just need filtering and tabs to seperate them. Rooms, room
preset, chats can be in one dashboard." He took all seven sections offered,
then took Chat out of Rooms: "we dont need this tab". Then Focus and
Leaderboard out of Members: "we dont need the focus and leaderboard tab.
instead on profile table, add a focus time col instead". His rule for the build:
"Make sure to follow standard ui protocols. Match design pattern exactly as how
shell does it."

The first build was `workspace/tasks/admin-dashboard/01-flowfly-admin-dashboard.md`.
Since 1 Jan 2027 the frame, the lists, the records, the menus and the forms are
the shell's shared pieces (`workspace/tasks/Polish 6/01-three-panel-design-and-100-polish-picks.md`).
How those work is in the repo's `docs/shell/three-panel-pieces.md`. This file
says only what is Flowfly's own. `dashboards-share-their-ui.test.ts` fails when
a Flowfly file draws its own table, ⋮, window, record or frame, and names it.

## The seven sections and their tabs

The Dashboards block on the left page picks the section. A section's lists are
tabs in the middle's one header.

| Section | Tabs |
| --- | --- |
| Overview | none: five widgets |
| Rooms | Rooms, Weekly rooms, Invites, Room presets |
| Members | Profiles, Badges, Made-up members, Made-up schedule, Made-up chat lines |
| Safety | Reports, Needs you, Bans, Blocks |
| Social | Groups, Follows, Cheers |
| Tasks | Tasks, Sessions, Repeating tasks, Projects, Tags |
| Library | Backgrounds, Sounds, Member uploads, AI generations |

- **Tabs in the middle are Tyler's call for Flowfly.** The three-panel skill
  says sections are never tabs in the middle; his "We just need filtering and
  tabs" overrides it here.
- **Tabs that don't fit sit in a ⋮ after them**, where they can be dragged into
  another order. Each section keeps its own order, saved per admin with the
  hidden and moved sections (`tabs` in `pomodoro_admin_pages`).
- **A tab shows a count only when work waits there:** Reports (reports to
  decide), Needs you (everything waiting) and Member uploads (files to approve).
- **Bans and Blocks hold more than one list each**, picked in Filter under Show,
  where one is always picked: Room bans, Hidden profiles and Suspensions; Every
  block and Most blocked. A pick starts the search and the order again.

## Left panel

- **The ⋮:** Settings first, with Cover photo and every setting Flowfly has
  ([Admin settings](admin-settings.md)), then Widgets. Lock blocks is at its foot.
- **Page:** each admin's own "/" page under the cover, saved in
  `pomodoro_admin_pages` (migration 0183).
- **Dashboards block**, fixed: Overview and the six sections, each with a
  count, hidden and dragged from its ⋮. Safety counts the reports waiting for a
  decision (Tyler's pick "Counts show waiting"). Library counts every
  background and sound, Draft and Live together (Tyler, 15 Nov 2026: "it
  should show the amount of themes and sounds combineed"). Every other section
  counts its first tab's rows.
- **The Waiting on you block went on 1 Jan 2027**, when its work became the
  Needs you tab. A page saved with it opens without it and loses nothing else.

## Needs you

Safety's second tab holds everything that waits for an admin: reports to
decide, shared files to approve and held chat lines, the longest wait first and
orange after three days. Opening one shows it on the right without leaving the
tab, with its answer in the footer: Dismiss and Resolve, Approve, or Let
through. Each of those is always a button and can't be hidden from the ⋮. A
held line names its room and opens it. Deciding one takes it off the
list, the tab's count and Overview's at once. Ticked rows are never approved,
resolved or dismissed from here. The list is `listFlowflyNeeds` in
`src/server/pomodoro/flowfly-overview.ts`.

## The lists

Every list is `FlowflyList` (`flowfly/flowfly-list.tsx`), the shell's
`RecordsList` with its search, filters, order and page kept in the address. A
row, its right-click menu and the footer of its record share one list of
actions.

- **Reports opens on the undecided ones and Rooms on the open ones.** All is a
  pick like the rest, and the address holds it.
- **People look the same everywhere:** initials, name, and "Made up" for one of
  those. A name in a column of its own opens the person on the right; in a list
  of people the first column opens the row.
- **Every table sorts by every column**, apart from ones with nothing to order.
  Presets starts in the order hosts see.
- **Changed in the table:** a project's name, goal and status, and a
  background's or sound's name, status and Free or Pro. Nothing else is, because
  a member's tasks, tags and sessions are theirs.
- **An empty value is a grey "None"**, focus time reads "2h 5m" and never turns
  into days, and money is in dollars.
- **Backgrounds and Sounds** have one New button: New, Upload several, Import
  Pixabay links and Import a YouTube video.
- **Rooms → the list's ⋮** holds "Message live rooms".

## The open record

`FlowflyRecord` is the shell's record frame: Details first, one coloured dot
after the name, the buttons and the ⋮ in the footer. The dot is orange when a
report or a share waits, an AI file failed, a member is suspended or a made-up
member is paused.

- **Footers start with** Close room on a room, Dismiss and Resolve on a report,
  Approve on an upload, Make live on a background or sound, Archive on a
  project, and Warn and Suspend on a member. In a narrow panel a button shows
  only its icon.
- **A member** opens from their name anywhere (`?member=<userId>`), in place of
  the row, and the list keeps its place. See [Members in the admin](admin-members.md).
- **A room:** Details, Chat, and one card named Activity with three tabs:
  Reports, Invites and Bans. Each tab says how many it holds. The weekly rule
  that books the room is three lines at the end of Details. Until 1 Jan 2027
  these were six cards (Tyler, 1 Jan 2027: "Consolidate them into as one blocks
  with 3 tabs that make sense"). See [Rooms in the admin](rooms-admin.md).
- **An upload or an AI generation** shows its picture, its video or a sound to
  play (`flowfly/media-preview.tsx`), the same preview everywhere.
- **A session's note never shows here:** it is private to the person who wrote
  it ([Session notes](session-notes.md)).
- **Nothing on Flowfly opens as a window.** A form or a question drops from the
  button clicked, keeps what was typed after a click outside, and names the
  thing it is about.

## Overview

Two panels: the left page, then the shell's widget grid. Tyler's five widgets,
two on top and three below, changed in the left ⋮ → Widgets:

- **Focus today:** hours, sessions and people, since midnight UTC, real
  members only.
- **Needs you:** how many things wait, and the oldest five. Its saved id is
  still `waiting`, so a layout made before it was renamed looks the same.
- **Rooms live now:** open rooms, the people in them, held lines, and the five
  busiest rooms.
- **Made-up members:** how many of them focused today and the rooms they have
  open, what their chat cost against its limit, when somebody real was last on
  the site, and anything turned off.
- **Top focusers:** this week's top five on the board, real members only.

A number with a list behind it opens that list, and each row opens its record.

## The address

`src/lib/pomodoro/flowfly-search.ts` reads it: `section`, `list` (the tab when
it is not the section's first), `open`, `member`, `settings` (one of the
settings, opened in the left ⋮ and then dropped from the address), and the
tab's own search, filters, sort and page. A bare `/admin/flowfly` goes back to
the last place. A word it does not know is read as nothing, so a link to a tab
that has gone opens its section. The route reads only the tab showing
(`src/lib/pomodoro/flowfly-load.ts`), and opening a record or a setting never
reads the list again.

## Old addresses

Every `/admin/pomodoro-*` page forwards to its tab, keeping the rest of its
address (`OLD_ADMIN_PAGES`). Chat goes to Rooms, Focus and Leaderboard go to
Profiles, each without its old filters; Follows' Cheers tab goes to Cheers. A
saved link to the Made-up tab's Schedule or Lines opens the tab that took its
place. Migration 0183 points saved bell notices the same way and swaps each
saved left menu's Pomodoro links for one Flowfly link.
