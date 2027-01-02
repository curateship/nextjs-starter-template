# The Dating settings

The ⋮ in the Dating dashboard's left header holds them, and they are nowhere else. They are the shell's own ⋮, so its look and its pieces are in the repo's `docs/shell/three-panel-pieces.md` (since 31 Dec 2026, `../tasks/Polish/01-dating-three-panel-and-polish.md`).

"You once, Rules per app" and "One cap for everything" (Tyler, 23 Dec 2026): what is under You, and the cap, is typed once and used on every app, and each app has rules of its own (`profiles.md`). They are in Settings, never in a tab of their own (Tyler, 1 Jan 2027: "rules should merge to settings").

- **Settings**: Cover photo, with "Use on every dashboard", Background color and Lock blocks, which are the page's. Then **Google Calendar**, **Pause everything**, **Pause swiping at**, **Monthly AI cap** and **Sample data**, which count for every app. Under them are two toggles. **Dating apps** has a row for each and **Add an app** (`profiles.md`). **Chat apps** has the six, dragged into your order, and **Move at score** (`chats/chat-apps.md`).
- **An app's own view**, which its row opens: **Pause**, then the toggles **Swiping**, **Replies** and **Limits**, and **Delete** at the foot. A chat app's has Pause, Test, the number to give and its replies and limits in one list, or **Set up**. The back arrow or Escape goes back to Settings.
- **You**: three toggles. **About you** has About me, Example messages, Learn from my sends, Learned from, Style, Never say, Look at their photos and Try your voice. Then **Busy hours**. **Dates** has Free evenings, Usual evening time, Free afternoons, Usual afternoon time, Usual places and Dates a week. **Who you are looking for** has Looking for, Dealbreakers, Ages, Furthest away and People I know.
- **Widgets**: Overview's rows and spots (`dating-dashboard.md`).

Each setting is a line with its value on the right. Its name is two to four words, so it never touches its value or wraps (Tyler, 1 Jan 2027: "shorten the text label so it doesnt look crowded"). The whole name is on top of the box it opens, or behind a switch's "i". A switch is changed on the line. A few choices drop at the line's right edge, and one field, such as a number, hours or a few lines of words, drops in a small box under it, with the ⋮ still there (Tyler, 1 Jan 2027: "Simple fields in the 3 dot dropdown does not need open its own panel. Those are reserved for settings with a lot of options"). Clicking another line shuts it. Only an app, Add an app, Example messages, Learned from, Try your voice and a set of busy hours open in the ⋮'s place, with a back arrow (`FieldRow`, `DropRow` and `PanelRow` in `settings-rows.tsx`). Nothing in the ⋮ leaves it or opens a window. Coming back from Google Calendar's screen opens the ⋮ at Settings and says how it went. A button elsewhere, such as Change like line, opens the exact line it is about.

They save by themselves: typing 700ms after the last key or when its view closes, a switch or a pick at once. The left header says Saving…, Saved or Not saved. You, the cap and each app's rules are saved apart, so a change to one never writes over another. They are read when the ⋮ opens, and a read never replaces something typed and not saved yet.

Times are picked from a list of quarter hours. One that was typed before, such as 7:10 PM, stays in the list until another is picked.

| Setting | Default |
| --- | --- |
| About me: facts the AI may use about you | empty |
| Your example messages, up to five | empty |
| Learn from my sends, the last 10 | on |
| Style | Like my examples |
| Never say: words the AI never uses, one a line, up to 20 | empty |
| Free evenings, a tick for each day of the week | none |
| Free afternoons, a tick for Saturday and for Sunday | none |
| Usual evening time, from 4:00 PM, and usual afternoon time, before it | empty |
| Usual places, one a line, up to five, each with a few words after a comma, "Bar Lucca, wine, quiet" | empty |
| Dates a week | no limit |
| Busy hours: days with a start and an end, inside which an automatic reply waits twice as long | none |
| Look at their photos: the AI sees photos they send | on |
| Looking for, which swiping can't start without | empty |
| Dealbreakers | empty |
| Youngest and oldest | 18 and 99 |
| Furthest away, in km, copied into Tinder with the ages | 25 |
| People I know, one "Sarah, 31" a line | empty |
| Like when the score is this or more | 70 |
| Swiping hours | No schedule |
| Second hours | None |
| Send by itself: the AI sends its replies | off |
| Soonest and latest reply, in minutes, 5 at the least | 10 and 90 (a chat app: 5 and 30) |
| Reply pace | A random wait |
| Suggest a date at, ask now at, in messages each way | 4 and 6 |
| Swipes an hour, swipes a day, messages an hour | 60, 150 and 20 (Facebook Dating: 20, 50 and 20) |
| Likes a day | no limit |
| Quiet from, quiet until | 1:00 AM and 7:00 AM |
| Monthly AI cap, in dollars | 20 |
| Pause swiping at this many leads waiting on you | no limit |
| Suggest the move at this score or more | 80 |
| The order of the chat apps | WhatsApp, Zalo, Viber, Text, Instagram, Telegram |
| Number or username to give, for each chat app | empty |

- **Reply after takes 5 minutes or more** on every app (Tyler, 24 Dec 2026: "Minimum wait is 5 min"). A lower number saved before that day is read as 5.
- **A youngest age above the oldest**, or a soonest reply later than the latest, is refused with a toast and not saved. The two numbers of a pair are checked when their box closes, so 10 to 90 can become 100 to 120 one field at a time. Refused too is Suggest a date at above Ask now at, a schedule that starts and ends at the same hour, two windows of one app that share an hour, a usual evening time before 4:00 PM or an afternoon one from it, and a window that shares one with the other app's on the same phone.
- **Each set of swiping hours is one row**, such as "7:00 PM to 10:00 PM". Its box has Start and End, and **Delete these hours** in its grey footer once they are set. Picking one when neither is set fills the other three hours away, or two or one when three would run into the app's other window.
- **Quiet hours** is one row too. Its box has From and Until, and **No quiet hours** in its grey footer while some are set.
- **A button at the foot of a box in the ⋮ is in its grey footer** (Tyler, 1 Jan 2027: "make sure bottom buttons in the 3 dot dropdown are in the footer"). A box with one field and no button has none.
- **A list with one line wrong** saves the others. That goes for People I know, Usual places and Never say: a line that is too long, is not a name and an age, or is one too many is named under the box and in a toast when the box is left. It stays in the box until it is fixed, also after the box was closed, until the dashboard is loaded again.
- **Learned from** is not a value. It lists the messages the AI learns the voice from now, and shows only while Learn from my sends is on (`chats/chats-and-replies.md`).
- **Changing the distance or an age** has each app's phone set that app's own filters to match on its next free pass (`ai/swiping-and-scoring.md`).
- **Pause swiping at** is explained in `tinder/stop-screens-and-limits.md`, the free times in `chats/dates-and-calendar.md`. The days off are not here: they are marked on the month under Dates.
- **Google Calendar** is a line under Settings: **Connect**, or, once connected, who it is connected as and **Disconnect**, after a confirm. There is one connection, for dates from every app. On a site whose Google keys are not set, the row says "Not set up on this site yet." and nothing more; the setup steps are in `chats/dates-and-calendar.md`. It is a connection, not a saved value; `chats/dates-and-calendar.md` explains it.
- **Saved as JSON**: You, the cap, Pause swiping at, the days off, the order of the chat apps and Move at score in `date_members`, one row for the member on a site, and the rules in `date_settings`, one row per app. A value that no longer passes its check takes its default, so one bad value never blanks the rest.
- **An old link to Settings → Dating** (`/admin/settings/dating`, where these were until 20 Oct 2026) opens the Dating dashboard. It does not open the ⋮ by itself.
