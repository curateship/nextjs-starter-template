# Focus rooms

Shared rooms at `/rooms`: several people run one timer, the host drives
the phases, and the server is the only clock.

## Your three rooms

The top of `/rooms` is three columns, drawn to Tyler's design of 7 Oct 2026
(`assets/pasted-image-1791399800306436000.png`), in
`src/components/pomodoro/room-columns.tsx`.

- **My personal room, Room I joined, My hosted room**, left to right. Tyler:
  "Only one of this room should be highlighed because I can only be on one
  room at a time."
- **The room you are in is lit** with an orange border and a "You're here"
  label at the foot of the card (Tyler, 13 Oct 2026,
  `assets/pasted-image-1791913006622591000.png`), so the small capitals
  title at the top has the card's width. Its Open room button goes to `/`,
  where the room is drawn.
- **The dashed boxes say one short line** (Tyler, 13 Oct 2026, "condense the
  text"): "Join an open room below.", "Start your own room." and "No room
  open in Study Buddies."
- **The personal room always has a card**, because it can never be deleted.
  It reads "<first name>'s room · Always open · just you". While you are in
  another room it is unlit and its button is Go back to it.
- **Go back to it leaves the room you are in.** It asks first. A member is
  told they go back to their own sound and background. A host is told leaving ends
  the room, and for how many other people.
- **The room you are in has a Leave button beside Open room.** Tyler, 9 Oct
  2026: "add a leave room button here". It reads Leave room on Room I joined
  and Close room on My hosted room, and asks the same question Go back to
  it does, because it does the same thing.
- **A room you are not in is a dashed box** with the way to get one. Room I
  joined has Browse open rooms, which scrolls down to Open to join. My hosted
  room has Host a room.
- **Host a room never disappears.** Tyler, 9 Oct 2026: "The host a room
  button should not disapear here ... it should just tell me on a tooltip".
  The page header and the hosted box both keep it, with a tooltip naming the
  room hosting takes you out of: "Hosting a room makes you leave Manila
  mornings.", or "Hosting a room moves you out of your personal room." Making
  the room leaves the one you were in, on the server. Only a room you already
  host stops it: the header button is then disabled and says "You already
  host <room>. Close it first."

## Group rooms

Groups task 01, parts 11 and 12. Tyler, 13 Oct 2026: "If I joined a group.
Add another card in rooms." He picked one card with a switch between groups,
and ruled that only the group's members can join a group room.

- **A fourth card, Group room**, sits after My hosted room for anybody in at
  least one group (`GroupRoomColumn` in `room-columns.tsx`). Somebody in no
  group sees the three cards as before. With four cards the row is two
  across on a tablet and four on a wide screen.
- **One group at a time.** A small switch at the top picks between your
  groups, each marked "room open" when it has one. Until you pick, the card
  shows the group whose room you are in, else one with a room open, else
  the first.
- **A group with a room open** shows who hosts it, how many are in it, and
  Join, which asks first when you are in another room, the same as any join.
- **A group with none** is a dashed box with Start a group room. It opens
  Host a room as "Start a room for Study Buddies", with the group picked and
  the room's name filled in. Hosting is still Pro, the same as any room.
- **You are in exactly one card.** A group room you are in lights the Group
  room card, with Open room and Leave room or Close room, and Room I joined
  or My hosted room stays a dashed box.
- **Members only.** A group room is unlisted, so it never shows in Open to
  join, and only the group's members can join it, even somebody else holding
  its link. The invite page tells them "This is a group's room". The check
  is made inside the join's lock, so somebody removed from the group a moment
  ago cannot slip in. Somebody already in the room when they leave the group
  stays until they leave the room.
- **One open room per group.** Start a group room while one is open puts you
  in that one instead of making a second.
- **The bell:** every other member hears "Sam started a room for Study
  Buddies.", at most once an hour per group, never across a block with the
  host.
- **For a group in Host a room.** With Starts at set to Now, the field lists
  every group you are in. With Every week it lists only the groups you own,
  because only the owner books a weekly group room (Tyler, 13 Oct 2026). A
  set time is never a group room. Picking a group hides Visibility, because
  a group room is always unlisted.
- **A weekly group room invites the group as it is each week.** When the
  worker books a week's room, a day ahead, it adds every member's verified
  email to the typed ones, each once, through the same invite rows a booking
  always uses. Somebody who joined since is invited; somebody who left is
  not.

## Open to join on the front page

Tyler, 7 Oct 2026: "add the open to join on the index under the task. If user
is not logged in, that should link to the login page."

- **Under the Tasks card on `/`**, with 40px above it so it reads as its own
  block. The same heading and cards as `/rooms` (`OpenRoomsSection` in
  `src/components/pomodoro/open-rooms.tsx`), read on arrival and every minute
  while the tab is on screen.
- **Join moves you straight into the room.** The front page is your personal
  room, so it then draws the joined room in its place. Leaving puts the timer
  and this list back.
- **A logged-out visitor sees the same Starting soon and Open to join rows**,
  on `/` and on `/rooms`. Tyler, 9 Oct 2026: "Logged out users should be able
  to see the open to join or starting soon rows but clicking on the card will
  take them to the login page". A press anywhere on a card opens the login
  page and comes back to the page it was on. Pointing at a card still plays
  its film. On `/rooms` they see only these rows under a short Sign in card,
  not the room columns or Upcoming.
- **A logged-out visitor's list never carries an account name**
  (`listRoomsForGuest` in `src/lib/api/pomodoro/rooms.ts`, `listPublicRooms`
  with no viewer). A host or member shows their public display name only when
  their profile is public; anybody else is "Member", drawn as initials. Photos
  follow the same rule as for members. It needs no sign-in, so one copy is
  kept for 15 seconds and shared by every visitor.
- **It only shows on the timer.** While you are in a room the front page is
  that room, so there is nothing to join from there.
- **Your own rooms are never in it**, on `/` or on `/rooms`. Tyler, 8 Oct
  2026: "The open to join shouildnt show the room I hosted". The server leaves
  out the room you host and the room you are sitting in (`listPublicRooms` in
  `src/server/pomodoro/rooms.ts` takes the viewer). Both already have their
  own column on `/rooms`. Leave a room and it comes back to your list.
- **Some hosts are made-up accounts** (live activity task 02). Their rooms are
  ordinary rooms a real member joins and is treated in like any other, and the
  worker that runs them never closes a room with a real person in it. See
  "Rooms" in [Made-up members](made-up-members.md).

## The header follows your room

The timer pill in the header changes with where you are (rooms task 03).
Tyler, 10 Oct 2026: "We need to make it contextual to the room i am in. So
we'd need to show a different dropdown for "Room I am in" and "Hosting a
room"".

- **Alone, it is your personal timer**, with the Timer settings dropdown as
  before. A guest only ever sees this one.
- **In a room, the pill reads the room's time left on every page**, ticking
  with the ring, with the music bars as on your own timer. A waiting room
  shows the focus length, as the ring does.
- **"Room I'm in"** is a member's dropdown: the room's name, its phase
  (Focus, Short break, Long break, Waiting or Starting in) and time left,
  "Session 2 of 4", the rhythm and who set it ("25 · 5 · 15 · long after 4,
  set by Maya"), Go to the room, and Leave room, which is the room page's
  own leave. Nothing in it can change the room's clock.
- **"Hosting a room"** is the host's: the same reading, the ring's own
  buttons for the phase (Start in 5 seconds and the countdown choice while
  waiting, Start now and Cancel while counting down, Start break, Start
  focus, Next phase), and Go to the room. The ring and the dropdown draw
  their buttons from one component (`RoomHostButtons` in
  `room-clock-controls.tsx`), so they can never differ. **During a focus,
  Start break and Next phase ask first**, "End this focus for everyone?",
  because both move the whole room on before the clock runs out. On a break
  or while waiting they act at once. If the focus runs out while the
  question is open, the question closes, so a late yes can never skip the
  break. Close room stays on
  the room page behind its confirm window. There is no pause, because rooms
  have none, and the room's minutes are read-only, because changing them
  means making a new room (Tyler's answers, 10 Oct 2026).
- **Your personal timer freezes while you are in a room.** Joining or
  hosting pauses it with the timer's own pause, so your account records a
  paused session, never a finished or abandoned one, and another signed-in
  device sees the pause as it sees any. Leaving, closing the room, or being
  removed puts it back as it was, still paused, with the same time left,
  mode and session count. A timer that was already paused stays paused.
- **One live connection per tab.** The room's snapshot and its connection
  live in one store for the whole tab (`src/lib/pomodoro/room-clock-store.ts`),
  which the header, the room page and `/rooms` all read. It is held only while
  the tab is on screen, as before. A dropped connection keeps the last known
  clock and reconnects by itself; it never falls back to the personal timer.
  The room closing, or you being removed or banned, ends it on whatever page
  you are on, with the same toast as on the room page.

## How it behaves

- **A real host's public room gets company.** One or two made-up members join
  it a few minutes after it opens, say hi, and leave on a break; never in an
  unlisted room, and never one the host blocked, banned or removed. See
  "Touching real members" in [Made-up members](made-up-members.md).

- **Browse** shows "Open to join" (waiting or on break) under the three
  columns, three cards across on a wide screen. A room mid-focus is not
  listed, because nobody can join it until its break. Tyler removed the "In
  session" list and the "My rooms" list on 7 Oct 2026. Cards show the faces
  of the people inside (see below).
- **Starting soon comes first, then Open to join, six at a time.** Tyler,
  9 Oct 2026: "Show the 'Starting in ***' first and then 'Open to join'
  follows it" and "Show 6 with a load more". A room whose host started a
  countdown of a minute or more is listed under Starting soon. It shows
  three at most, the soonest ("Only 3 starting in.. shows"); any other room
  counting down stays under Open to join, its card saying "starting in".
  Open to join shows six cards and a Load more button that adds six each
  press. Both on `/rooms` and on the front page (`OpenRoomsSection` in
  `src/components/pomodoro/open-rooms.tsx`).
- **The lists stay current on their own.** While the Rooms tab is on screen,
  the open rooms and the booked ones are read again every minute, and once
  more the moment you come back to the tab, so a room that has closed leaves
  the page within a minute. These reads are quiet: one that fails keeps the
  cards already showing and puts up no toast. A hidden tab reads nothing.
- **Nothing is called empty before the first read answers.** On `/rooms` and
  on the front page, Open to join shows "Loading rooms…" until the list
  arrives. If that first read fails it shows "Rooms could not be loaded." with
  Try again, which reads at once. "No rooms here yet." is only for a read that
  worked and found none. Once a list is showing, a failed refresh keeps it.
- **An Open to join card**, drawn to Tyler's design of 7 Oct 2026
  (`assets/pasted-image-1791404158696439000.png`, `OpenRoomCard` in
  `src/components/pomodoro/room-card.tsx`), has a tall picture with the LIVE
  VIBE pill, then the host's initials overlapping the picture's foot beside the
  room's name in large type. Under the name: "waiting to start" in green,
  "starting in 1:23" while a countdown runs, or "on break · 3:12" in amber,
  each counting down every second; then the faces of up to three people
  inside and "3 in the room"; then "Next: 25 min focus" beside a black Join
  pill. The dot on the host's picture is green or amber to match.
- **"On break" has its own warning colour, `--p-warning` in `theme.css`.**
  Light mode uses a dark amber (#b45309), which reads at 4.9 to 1 on the
  card. Dark mode keeps the old bright amber (#fbbf24), so it looks as it
  always did. The old fixed bright amber read at 1.6 to 1 on a light card,
  which was close to invisible.
- **A head count is always "N in the room".** The card, your room's column on
  `/rooms`, the invite page and the chat's "In the room · N" all use the same
  words. The cards only list rooms that are waiting or on a break, so they never
  say "focusing" (Polish 3 task 06). An invite to a room mid-focus still says
  "3 focusing right now", because they are.
- **The faces are real.** Tyler, 9 Oct 2026: "this need to show real
  avatars" and "The cards show the avatar". The host and the first three
  people in show their own uploaded photo, or their coloured initials when
  they have none (`PersonAvatar` in `initials-avatar.tsx`). Until that day the
  list sent a count and never names, a rule kept since a real leak; Tyler
  chose to show faces, so `listPublicRooms` now sends the names and photos of
  the people in each public room. The photo follows the profile: somebody who
  switched their profile off, or whose profile an admin hid, shows initials,
  the same rule that keeps their handle from linking. A photo that will not
  load shows initials too.
- **When every room is counting down**, Starting soon holds them and Open to
  join is left out rather than saying "No rooms here yet". A room leaves
  Starting soon the moment its countdown ends.
- **The picture is the room's own background**, with its sound named in the top
  right corner, so people can pick a room by its mood. A room from before
  rooms carried a pair keeps one of four gradients, picked from the room's own
  id so a card keeps its colour when the list shuffles. The section heading is
  "Open to join" in large type, and an empty list shows a dashed box saying
  so. Upcoming still uses the shorter card.
- **Pointing at a card plays its background's film.** Tyler, 9 Oct 2026: "hovering
  over the card should play the clip", the same as the background cards on
  Backgrounds. Only while the mouse is on the card, so a page of cards loads
  no films until one is pointed at; never on a phone, and never with reduced
  motion. A room without a background keeps its still gradient. The gradients live in
  `src/lib/pomodoro/room-vibe.ts` and the two animations in
  `src/components/pomodoro/theme.css`.
- **Hosting is Pro** (`requirePomodoroPerk("hostRooms")`): name, public or
  unlisted, three durations, auto-start, a sound and a background. One room per
  person; hosting again or joining another room closes the old one so nobody
  is stranded hostless.
- **A room has its own sound and background, and both are required.** Tyler, 7 Oct
  2026: "User must select sound and theme." Nothing is picked to start with,
  and Create room stays pressable: pressing it with a pick missing names the
  missing one and marks its field. The picks are the Live sounds and backgrounds
  in the catalogue, shuffle, one tag, or a shared file (below), chosen as
  cards; see "Picking the sound and the background". House presets an
  admin keeps come first in the Rhythm picker, and a featured room sits first
  on Browse rooms; see [Rooms in the admin](rooms-admin.md). A host may shuffle
  the room (Tyler, 8 Oct 2026); each device then picks for itself. Everyone in the room gets the pair; see
  [The personal room](personal-room.md).
- **A Rhythm picker fills the timers in one pick.** It lists the three
  built-in presets and your own, from the same list as Settings → Timer, and
  sets focus, short break, long break and auto-start. The boxes stay
  editable; change any one so it matches no preset and the picker reads
  Custom, the timer's own rule. A room always takes its long break after
  four focuses, so a preset's own "long after" count is left out of the match
  and the summary ("50 · 10 · 30 min"). The room stores plain numbers, so
  nothing downstream knows a preset was used. If your own presets fail to
  load, the built-ins are still offered and a line says so
  (`matchRoomPreset` in `src/lib/pomodoro/timer-presets.ts`). If the house
  presets an admin keeps fail to load, a muted line says "Pomoder presets
  could not be loaded." and the rest of the window works.
- **The dialog's three minute boxes are the shared ones**,
  `RhythmMinutesFields`, the same component the Settings card and a custom
  preset use. [Timer settings](timer-settings.md) has what they do. Two
  things this fixed here: clearing a box used to read
  `event.target.valueAsNumber` with no guard, which killed the Create room
  button with no message; and the boxes' ids were built from their labels, so
  `room-Focus minutes` had a space in it and the label above pointed at
  nothing. The ids are now `room-focus`, `room-short` and `room-long`.
- **Create room is pressable with a box empty.** The field keeps the last good
  number, so the press creates the room with that rather than going dead.
- **The window opens clean every time.** Cancel, the X and Escape all close it
  through one handler, which waits while a save is running. Whichever way it
  closed, and after a room is made or booked, the next opening starts from the
  defaults: no name, Public, Classic timers, no sound or background, Now, no
  addresses and no red line (`HostRoomDialog` in
  `src/components/pomodoro/rooms-page.tsx`).
- **A problem is said once.** A missing sound or background is one red line
  under the form. A bad booking time or address is drawn live under the form,
  and pressing Book with it showing does nothing more, so the same sentence
  never appears twice.
- **Invite links** live at `/rooms/$slug` (the `rooms_` route file keeps
  it from nesting under the browse page — the old routing trap) with the
  old seven states: checking, failed, not found, closed, banned, already a
  member, locked mid-focus, joinable. The lookup endpoint works signed out
  (listed in `src/app/open-endpoints.ts`) and answers a status, a name,
  a member count, and the room's sound and background, which the page shows as
  the background's picture and the sound's name. Joining from an invite lands on
  the front page, inside the room. Check again (on a booked or mid-focus room)
  and Try again spin and read "Checking…" until the answer arrives, and for
  at least 0.8 seconds, because the answer usually takes a tenth of a second
  and only flashed (Tyler, 11 Oct 2026). Neither can be pressed twice. A
  pressed Check again then says what it found, with the time, even when
  nothing changed: "Checked at 10:42 PM. Still in a focus session, so joins
  open at the next break.", "The room has not opened yet." or "The room is
  open to join now." Tyler asked for this the same day, because a press that
  changes nothing on screen reads as broken. A refused join reads exactly as on Rooms, from one place
  (`joinRefusalMessage` in `src/lib/pomodoro/room-join.ts`).
- **Logging in brings you back.** Signed out, "Log in" on `/rooms` and "Log
  in to join" on an invite carry `?redirect=` with the page you were on, so
  after signing in you are on Rooms or on that invite again, not the
  dashboard. Both are router links, so the press does not reload the app. The
  login page only follows a plain path inside the app (`safeRedirectPath`),
  checked again at the moment it navigates, so a crafted link cannot send
  anyone elsewhere. "Create free account" still lands on the dashboard: the
  register page is the shell's and does not read a return address.
- **The front page is the room you are in.** Tyler, 7 Oct 2026: "the index
  page will be replaced with the joined room." Joining, hosting, or opening an
  invite takes you to `/`, which draws the room's panel instead of the timer,
  in the room's sound and background (`HomeRoom` and `JoinedRoom`,
  `src/components/pomodoro/home-room.tsx` and `active-room.tsx`). `/rooms`
  lights that room's column, with Open room. Leaving puts the timer
  and your own pair back on `/`. The panel names the room's sound and background;
  the host is pointed at Sounds and Backgrounds to change them.
- **How the joined room is drawn**, from Tyler's design of 8 Oct 2026 ("revamp
  the room a user joined ui to look like this"), top to bottom:
  - **The room's clock as the timer's ring.** The phase in small capitals (green
    while waiting), the time left (the focus length while waiting), then
    "Waiting for Theo to start" for a member, or the host's Start focus /
    Start break and Next phase. A full-screen button sits under them, and
    under that "1 / 4 sessions" (Tyler, 9 Oct 2026: "move the sessions text
    here"). The full-screen button reads "Full screen" with an expand icon,
    and "Exit full screen" with a shrink icon while the ring fills the screen.
    It follows the browser's own state, so leaving with Escape flips it back
    too. Its tooltip says the same words, but only outside full screen: a
    tooltip draws outside the ring, and the browser shows nothing above it.
  - **The sound, just under the ring** (Tyler, 9 Oct 2026: "move the sound
    control just under the timer"), the same row as on the timer; see "The
    player sits under the clock" in [Sounds](sounds.md).
  - **The host's rhythm under that**, from Tyler's design of 8 Oct 2026
    ("revise the room option set by host"): one chip per focus with its
    length ("25m"; done ones orange, the next one
    outlined, the rest grey), then "5m breaks · 15m long break after session
    4 · set by the host". The host reads "set by you".
  - **One card for the room.** The host's picture, the name with a green
    dot, and under it the phase and "Session 2 of 4". Copy invite link and
    Leave room sit on the right as round outline buttons; the host has
    Close room and the Room settings cog there. See "The room card" below.
  - **Chat on the left, In the room on the right**, under a line across the
    card. In the room carries the head count, a green dot on each picture, HOST
    in orange and YOU in grey. The snapshot marks your own row (`mine` on each
    member). On a phone the people go under the chat.
  - **A round arrow button after Leave room folds the chat away**, people
    and message box included, and opens it again. Folded, the chat is
    hidden, not removed, so a half-typed message survives.
  - **During a focus the chat sits under a blur** that reads "Chatting is
    not allowed while focusing". Tyler, 10 Oct 2026: "instead of collapsing
    the chatbox. Put a gaussian blur over it". The blur covers the messages,
    the people list and the message box, and nothing under it can be pressed
    or typed into. It clears by itself when the break starts. A page opened
    mid-focus shows the blur straight away. Before 10 Oct the chat folded
    itself away at the start of every focus instead. The rule lives in the
    browser only; the server still accepts a message sent during a focus.
  - **The chat has no day lines.** Tyler, 8 Oct 2026: "remove the date".
    Each message keeps only its time.
  - **The message box runs the card's full width** under another line, with no
    frame of its own. Send is never greyed out; pressed with nothing typed it
    says "Type a message first."
  - **Your Tasks** in a card of their own, the same list and add box as the
    timer (`TasksSection` in `today-task-list.tsx`).
  - **"Looking for another room? Browse rooms."** centred under everything.
- **Host actions**: start focus, start break, next phase, close (with
  confirmation). Hosts move through the canonical sequence only; the 4th
  focus earns the long break; a break returns to focus (auto-start) or to
  waiting.
- **The server is the only clock.** The old app queued one delayed job per
  phase; this shell runs one fifteen-second loop, so
  `advanceDueRooms` (registered as the `pomodoro-room-clock` worker in
  `src/app/server-options.ts`) claims every expired phase and advances it.
  The sequence guard is unchanged: any manual host action bumps the
  sequence and a stale claim no-ops. Phases advance with every browser
  tab closed.
- **Live updates by SSE** (`/api/pomodoro/rooms/$slug/events`): every change
  to a room NOTIFYs its pg_notify channel, and the server sends each open page
  of that room a full snapshot; the client reconnects on drop and recomputes the
  countdown locally from server timestamps, so the clock's up-to-15s
  advance lag never shows on the ring. Snapshots carry display names,
  roles, chat bodies and the room's sound and background — never emails or user
  ids. A host changing the pair sends a snapshot like any other change. A viewer whose
  membership ends gets `room_gone`.
- **One database connection serves every open room page.** Each server
  process keeps one listening connection outside the shared pool
  (`src/server/pomodoro/room-events.ts`). It listens to a room's channel while
  at least one page has that room open and stops when the last page closes. A
  dropped connection reconnects and every open page reads its room again.
  Before 13 Nov 2026 each open page held a connection of its own, so 100
  people watching rooms held 100 database connections.
- **At most three open room pages per account.** A fourth answers 429
  (`ROOM_STREAM_LIMIT`). A tab only holds its page while it is on screen, so
  this is only reached with several windows side by side. The refused window
  shows "Reconnecting…", because a browser's live connection cannot read the
  refusal's words, and connects again once it is hidden and shown.
- **A closed room's stream answers only people who were in it.** The host or
  anyone with a membership row, even one that ended, gets one closed snapshot
  and the stream ends, so a tab hidden while the host closed the room comes
  back to "the room has ended". Anyone else gets 404 rather than the room's
  settings. A plain 404 to a former member would have left their tab saying
  "Reconnecting…" for good, because a browser never retries a refused
  connection.
- **A host leaving closes the room for everyone**; a member leaving only
  ends their own membership.
- **A host has one button, Close room**, which asks first. It and the old
  "Leave & close" ended the room for everyone in exactly the same way, so
  Tyler kept one on 10 Oct 2026. The question says how
  many other people are in the room: "The session stops for the 3 other
  people in it, and it cannot be undone." A host alone in the room is still
  asked, since the room still ends, but is told nobody else is affected.
  Cancel leaves the host in the room with the clock running. A member's
  "Leave room" closes nothing and still acts on one click.
- **The whole card joins.** Tyler, 11 Oct 2026: "Link the whole card to the
  room instead of just the join button". A press anywhere on an Open to join
  or Starting soon card joins that room; the Join pill is drawn, not a second
  control, and dims while the pointer is on the card. The pill is black with
  white text in every theme (Tyler, 11 Oct 2026); it used to follow the page's
  ink, which made it light in dark mode. For a logged-out visitor
  the card goes to the login page, as before.
- **Joining while in another room asks first.** Tyler, 11 Oct 2026: "if I join
  a room while I'm in another room then a modal confirmation will popup
  telling me that I would leave the currant room I'm in and also show me the
  room name, background and sound", then "Make what the user leave and what
  the user will join more obvious". The question shows both rooms with their
  picture, name, sound and background: the one you leave on top, faded, under
  a red "Leaving", an arrow, then the one you join, lit, with an orange border
  under an orange "Joining". When you host the room you are in it says
  "Closing" and that joining ends it for everyone in it, and the button reads
  "Close my room and join"; otherwise "Leave and join". Cancel keeps you where
  you are. In no room, or pressing the room you are already in, nothing is
  asked. It is the same on `/`, `/rooms` and an invite page
  (`src/components/pomodoro/switch-room-confirm.tsx`).
- **Join is pressed once.** While a join is out, every Join button on the page
  is disabled and the pressed one reads "Joining…" with the spinner. A second
  press, or a press on another card, sends nothing. Join, Host a room, Locked
  and the booked-room buttons are all the shared `Button` at the standard
  32px height, in the theme's own orange (`bg-primary`, `border-primary/40`,
  `bg-primary/10`), not a pasted colour.
- **Nothing pops up when an action works**, and no line is left at the top
  of the page: the room or booking shows the change. A room that ended under
  you gets a plain notice saying so, because that is often the host's doing,
  not yours. Failures use
  the persistent error toast, which stays until dismissed or until the next
  attempt starts. Nothing is left over from an earlier action.
- **A room ending is announced once.** Your own "You closed the room." and the
  broadcast's "This room has ended." share one toast per room, so whichever
  arrives second replaces the first instead of stacking, and a broadcast
  never overwrites the reason your own action gave.
- **A refused join is also written on the room's own card**, under its
  button, for example "That room is mid-focus. Join again during its break."
  The next join clears it.
- **If the page cannot check whether you are already in a room**, it says so
  in a card with Try again, and the list of rooms stays hidden. Showing the
  list on its own would tell somebody sitting in a room that they had left
  it. Try again asks again, and the room panel comes back if you are in one.
- **Chat, reactions and moderation** sit inside the room panel and have
  their own doc: [Room chat and moderation](room-chat-and-moderation.md).
- **A room can be booked for a later time** instead of started now, in which
  case it has an eighth phase, `scheduled`, and opens itself on its own
  clock: [Scheduled rooms](scheduled-rooms.md).

## What everyone is working on

- **A member can show the task they are focusing on**, beside their name in
  the room's member list. The switch is "Show my task to people in my room" in
  Settings → Profile, off for everyone until they turn it on, because a task
  title can name a client.
- **Only a focus that is counting down shows.** The room reads the person's
  newest focus that is running and whose end time has not passed, and its
  task. A paused focus shows nothing, because paused sessions are left behind
  for days when a tab closes. A focus with no task picked shows nothing.
- **The room's own ring does not start your timer.** The task appears only
  while your own timer on the Timer screen runs a focus with a task picked.
- **The room hears straight away.** Starting, pausing, resuming, finishing or
  resetting a focus, and saving the switch, sends the room a fresh snapshot.
  Turning the switch off takes the line away on that snapshot.
- **Nobody outside the room sees it.** The title rides only on the room
  snapshot, which only members receive, and never on a browse card or invite
  page. User ids still never leave the server.

## Saved rooms are gone

Tyler took the My rooms list off `/rooms` on 7 Oct 2026, and the code behind
it went with it: the list and Leave for good endpoints, and the `saved` flag a
join or a new room used to set. The `room_memberships.saved` column stays,
because stored fields are never removed; nothing writes or reads it now.

## Who you focus with

- **The Leaderboard has a card listing the five people you share the most
  room time with** over the last 12 months, with the hours.
- **The time is the overlap of your two memberships in the same room**, added
  up across rooms. A membership still open counts up to now.
- **Both of you must be on the leaderboard.** Somebody without "Show me on the
  leaderboard" and a display name is named to nobody and sees nobody, and the
  card tells them which switch to turn on. Display names only.
- **The read is bounded.** One query starts from your own memberships of the
  last year on the user and date index, then matches the others per room.
- **A membership counts until it ends.** Somebody who leaves a room open in a
  tab for two days is counted for two days, because the membership row does
  not know when the screen was last looked at.

Server logic: `src/server/pomodoro/rooms.ts` (ported nearly whole from the
old app). Endpoints: `src/lib/api/pomodoro/rooms.ts`. Tables (rooms,
memberships, messages, reactions, bans, reports and the session room
link): migration `0089_pomodoro_rooms.sql`. The task switch, the `saved` flag
and the "focused with" index: `0116_pomodoro_rooms_that_stick.sql`.

## Notices

The host hears in the bell whenever somebody joins or leaves, folded per room,
and gets a pop-up while the site is on screen. Followers of the host hear when a public room opens, at
most three a day, and the notice disappears if the room closes before they read
it. Opening your room from the Rooms page marks that room's notices read. The
live connection that keeps a room on screen is also what tells the server you
are looking at it, and it is held only while the tab is visible. See
[Notifications](notifications.md).

## The room card

Under the clock, the card for the room you are in (Tyler, 10 Oct 2026):

- **The host's picture sits left of the room's name**: their photo while
  their public page is on, their initials otherwise, the room cards' rule.
  The room snapshot carries each member's photo by that same rule.
- **The line under the name** says the phase, the session and the breaks,
  short: "Waiting to start · Session 1 of 4 · 5m short, 15m long breaks". The longer
  "5m breaks · 15m long break after session 4 · set by you" under the session
  chips is gone, and the line no longer names the room's sound and background.
- **A cog after Close room** opens Room settings, for the host only: the
  Countdown before a focus (see "Starting in" below) and People in the room,
  from 2 to 50 or No limit (`rooms.max_people`, migration 0151). Each saves
  the moment it is picked. The admin's site-wide limit on Settings → App
  settings → Rooms still applies and the lower of the two wins; the host
  always gets back into their own room, and lowering it takes nobody out.

## Starting in

Tyler, 9 Oct 2026: "there should be a default timer of 5 seconds for hosted
room for everyone until they change it", and joining a waiting room "should
not start right away. It should obey the starting in... timer". Also: "We also
need some sort of indicators that shows the user the starting in... countdown
while they're in the room".

- **Start begins a countdown.** In a waiting room the host's button reads
  "Start in 5 seconds". Countdown picks 5 seconds or 1, 2, 3, 4 or 5
  minutes, kept on the room (`rooms.start_delay_seconds`, migration 0132). It
  sits in the room card's Room settings cog, not inside the clock, and
  the clock shows no "Waiting to start" over the time; the card's own line
  already says it (Tyler, 10 Oct 2026).
  Pressing it sets `starting_at`; the room stays waiting, so people can still
  join, and the ring shows "STARTING IN" with the time counting down for
  everybody in the room.
- **The host can start at once or stop it.** While it counts, the buttons are
  Start now and Cancel.
- **The room starts itself when it runs out.** The request that began it sets
  a timer for that moment, and the room clock's 15-second loop
  (`startCountedRooms` in `src/server/pomodoro/rooms.ts`) covers a restart.
- **Joining never cuts it short**, and joining a waiting room with no countdown
  starts nothing: a real room waits for its host as it always has.
- **Starting from a break** is unchanged: Start focus starts at once, and a
  room with auto-start goes from its break straight into the next focus.
- **Under Starting soon** go rooms counting down a minute or more, the three
  soonest. A 5-second countdown is over before anybody could see it, so it
  stays under Open to join.
- **Made-up hosts keep three there.** Their countdowns run 8 to 15 minutes,
  longer than a real host can pick; why is under "Rooms" in
  [Made-up members](made-up-members.md).
- **The last 10 seconds tick.** Tyler, 7 Nov 2026: "Add a ticker sound when
  room starts coutdown to start", the last 10 seconds. Everyone in the room
  hears a soft tick each second from 10 down to 1, so the default 5-second
  countdown ticks all the way through. Cancel or Start now stops it at once.
- **The tick plays wherever you are on the site.** It comes from the header's
  room control, which is on every page, so it plays once per tab, never twice.
  A tab that wakes with 3 seconds left ticks once, not a burst for the seconds
  it missed (`startTickDue` in `src/lib/pomodoro/room-countdown.ts`).
- **Silent means silent.** The tick plays whether or not Completion alerts is
  ticked, and stays quiet when the "When a break ends" chime is Silent,
  because the countdown ends where a focus starts, the moment that chime marks.
  A page that has not been clicked since it loaded cannot make sound yet, and
  the tick is skipped there (`playRoomStartTick` in
  `src/lib/pomodoro/completion-alerts.ts`).

## Did you finish?

When a room's focus ends, everyone who sat through it is asked "Did you
finish?" under the ring, with Finished and Not yet. Tyler picked this on 7 Nov
2026.

- **It never holds up the break.** It is two buttons in the page, never a
  window, and ignoring it leaves no mark.
- **The answer shows beside your name** in the room's people list, Finished
  with a tick or Not yet, for everyone in the room until the next focus
  starts. A second press changes it.
- **It only marks the check-in.** Tyler, 7 Nov 2026: Finished never ticks a
  task off, because some tasks need more sessions.
- **Only somebody who was in the focus is asked.** A person who joined during
  the break was not there for it.
- **A task stays as private as it was.** Someone who does not show their task
  shows only their answer, never the task's name.
- **The server checks it all again.** Only a person in the room may answer,
  only during the break after a focus, and at most 20 presses a minute
  (`answerRoomCheckIn` in `src/server/pomodoro/rooms.ts`).
- **The break names the answers.** Each answer is kept against the room's
  `sequence` during that break, so the next focus moving the sequence on leaves
  the ticks behind with nothing to clear (`pomodoro_room_check_ins`, migration
  `0164_pomodoro_room_check_ins.sql`).
- **Made-up members answer too**, so a room of them does not look as if
  nobody did anything. See [Made-up members](made-up-members.md).

## Picking the sound and the background

Host a room shows the sound and the background as pictures, not names in a
list. Tyler, 11 Oct 2026: "I'd have no idea what i picked when the media is
just text."

- **Each field shows the pick.** The Background field shows its picture and
  name, and the Sound field its waveform and name. The waveform is the play
  button, inside the field (Tyler, 11 Oct 2026: "Maybe put it inside the
  selection"), so the host can hear the pick without opening anything; the
  rest of the field opens the cards. Nothing is picked to start with, and the
  empty field reads "Pick a sound".
- **Pressing a field turns the window into cards.** The form gives way to a
  grid in the same window, with Done at the bottom. The X, Escape and a click
  outside also go back to the form instead of closing the window (Tyler, 11
  Oct 2026: the X "should only close the sound or background modal"); on the
  form they close it as before. Everything typed in the form is kept. It is
  the same window because the UI standard has no window on top of a window.
- **The cards come in groups:** Mixes, Catalogue, Your uploads, and Saved from
  members. A background mix shows up to four of the backgrounds it shuffles
  through.
- **Mixes are made from the catalogue's tags, never by hand.** Shuffle is
  every Live catalogue item, and each tag an admin put on a Live item becomes
  one "Only <tag> sounds" card. Each device in the room picks its own item from
  the mix, and the next one when the sound ends, so two members can hear
  different sounds. A member without Pro only gets the free items, and nobody's
  uploads join a room's mix. See [Shuffle and tags](shuffle-and-tags.md).
- **Pressing a sound card picks it and plays it.** Pressing it again stops it.
  The preview plays on the window's own player, never the header's, so it
  cannot start or stop the room you are in. It stops at Done, at Escape and
  when the window closes. A mix has no one sound to play.
- **A background card plays its film while the pointer is on it**, and once
  pressed, so a tap on a phone shows it moving too. Reduced motion keeps the
  still.
- **A Pro card stays pressable for someone without Pro**, and leads to the
  plans page instead of being picked. A host always has Pro, so in practice
  every card picks.
- **The uploads are read when the window opens.** Until they arrive the
  picker says "Loading your uploads and saved files…". A failed read says so
  with Try again, and the catalogue still works.

The cards are `RoomMediaPicker` and the fields `RoomMediaField` in
`src/components/pomodoro/room-media-picker.tsx`. What each card offers is
`roomMediaChoices` in `src/lib/pomodoro/room-media-choices.ts`.

## Shared files in a room

A host can play their own shared file, or a shared file they saved, as the
room's sound or background (uploads-and-sharing task 04, 10 Oct 2026). Host a room
lists them after the catalogue, and each snapshot resolves the file for its
viewer with the owner's credit under the player and "Add this to mine" beside
it. Once the file stops being shared, the room plays silence or the default
background for everybody within a second or two. See "Rooms" in
[Shared sounds and backgrounds](shared-media.md).
