# Rooms in the admin

What an admin does to rooms beyond deleting them (admin task 04, 8 Oct 2026):
close a live one, change one, feature one on Browse rooms, cancel
invites still waiting to go out, keep house presets hosts pick from, and set
room limits. Every change writes one `pomodoro_audit_logs` row in the same
transaction. The code is `src/server/pomodoro/admin-rooms.ts` and
`src/lib/api/pomodoro/admin-rooms.ts`.

## Close

Close room is the first button in an open room's footer. It asks first.

- **It runs a host's own Close without the host check.** Everybody inside is
  taken out, and their screen says "This room has ended." and goes back to their
  personal room.
- **The chat, the members and any reports are kept**, unlike Delete.
- **The host is told in the bell**: "An admin closed your room <name>." It never
  says which admin.
- **A booked room that has not opened is cancelled** the way its host would
  cancel it, with its unsent invites stopped.
- **A closed room cannot be opened again**, and closing it twice is skipped.

## Delete

Delete asks first, and its question counts what goes with the rooms: the chat
messages, the reports and the people still inside. If the count fails, it
says what goes "could not be counted" and still lets the admin delete.
The failure belongs to that one selection, so the next Delete counts
again rather than staying blank until a reload.

## A room on the right

A room opens in the right panel of Flowfly → Rooms (`?open=<id>`), with its
Details, its Chat, and one Activity card with Reports, Invites and Bans as
tabs. Its weekly rule is in Details, with a line that opens the weekly room.
See [The Flowfly admin dashboard](admin-dashboard.md). Room settings in its ⋮
drops the form that changes it:

- **Name and who can find it** (Listed on Browse rooms, or Invite link only).
- **Featured**, see below.
- **The rhythm**: focus, short break and long break minutes, and whether the
  next focus starts by itself. New minutes apply from the next phase, so a
  focus under way keeps its time. A room always takes its long break after four
  focuses; that is fixed in code and not a setting.
- **The sound and background**: one Live item, shuffle, or one tag, the same choices
  a host has.
- **Saving tells everybody inside**, whose screens read the room again, and the
  host hears "An admin changed your room <name>." in the bell.

## Featured

A featured room sits first on Browse rooms with a FEATURED label above its name.
Feature and Unfeature are in a room's ⋮ and in the "N selected" menu on Flowfly → Rooms.
On Weekly rooms the same two buttons feature the rule, and every room it books
is featured with it. A closed room drops off Browse rooms by itself.

## Invites

Flowfly → Rooms → Invites lists every room invite: who it went to, the room,
its host and start, and where it has got to (waiting to send, sent, failed,
cancelled). One still waiting can be cancelled, on its row or over ticked rows;
one already sent, failed or cancelled is left alone and counted as such. An
invitee with an account loses the unread invite in their bell too, as when
the host cancels.

## House presets

A preset's breaks go up to 90 minutes, the same as a room a host opens.

Flowfly → Rooms → Room presets keeps named room setups: a rhythm, whether the
next focus starts by itself, and if wanted a sound and background. Hosts see them
first in the Rhythm picker when they open a room, as "Pomoder: <name>". Picking
one fills the timers, and the sound and background when the preset has them. A room
made from a preset copies it, so changing the preset later does not change that
room.

## Room limits

In Flowfly's left ⋮, under Rooms (see [Admin settings](admin-settings.md)):

- **Limit room size**, off by default. On, People in a room shows under it, and
   the next person is refused with "This room is full." Lowering it never
  takes anybody out, and the host can always come back into their own room.
- **Weekly rooms a host**, 5 until changed.
- **Invites a room**, 20 until changed. The host window reads the number
  when it opens, so it checks the same limit the server does.
