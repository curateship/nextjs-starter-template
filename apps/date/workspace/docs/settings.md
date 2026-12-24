# The Dating settings

The ⋮ in the Dating dashboard's left header holds these, as tabs of the design's dropdown (Tyler, 18 Nov 2026: "THe left panel cog needs to be changed to a 3 dot dropdown and the modal needs to be a dropdown with the new dropdown ui"). Until then a cog opened them in a window (Tyler, 20 Oct 2026: "all the settings needs to be in this cog modal"). They are nowhere else: they left Settings → App settings on 20 Oct 2026, because "we're gonna build a Profiles dashboard so all the settings will be differfent depending on the profile". Coming back from Google Calendar's screen opens the ⋮ at General and says how it went.

"You once, Rules per app" and "One cap for everything" (Tyler, 23 Dec 2026). What is under You, and the cap, is typed once and used on every app; each app has a set of Rules of its own (`profiles.md`). Until then every setting belonged to one profile.

- **General**: **Phone and profile**, which open on the right; **Apps**, each with Pause and Delete (`profiles.md`); Cover photo (the page's) and **Google Calendar**; then **Add an app**, **Pause everything** or **Resume everything**, and **Lock blocks** at the foot.
- **You**: About you (About me, Example messages, Learn from my last 10 sends, Learned from, Style, Words the AI never uses), Dates (Free evenings, Usual places) and Who you are looking for (Looking for, Dealbreakers, Ages, Furthest away, People I know).
- **Rules**: AI spend (Monthly cap) at the top, for every app. Then, with two apps, a tab for each, and under it that app's Swiping (Like at, Swiping hours, Second swiping hours), Replies (The AI sends replies by itself, Reply after, Reply pace, Suggest a date after, Ask now at) and Limits (Swipes an hour, Swipes a day, Likes a day, Messages an hour, Quiet from, Quiet until). It opens on the app the list is narrowed to, or the one looked at last.
- **Widgets**: Overview's rows and spots (`dating-dashboard.md`).

Each field is a row: its name on the left, its value on the right. A short list of choices drops from the row and a pick saves at once. A typed value opens a small box under the row; Escape closes the box and leaves the menu open. A switch is the row's own.

The rows are `src/components/dating/dating-settings.tsx`. They save by themselves: typing 700ms after the last key or when the box closes, a switch or a pick at once. The page header says Saving…, Saved or Not saved. You, the cap and each app's Rules are saved apart, so a change to one never writes over another. They are read again as a tab opens, and a read never replaces something typed and not saved yet.

| Setting | Default |
| --- | --- |
| About me: facts the AI may use about you | empty |
| Your example messages, up to five | empty |
| Also learn from my last 10 sent messages | on |
| Style | Like my examples, no nudge |
| Words the AI never uses, one a line, up to 20 | empty |
| Free evenings, a tick for each day of the week | none |
| Usual places, one a line, up to five | empty |
| Looking for, which swiping can't start without | empty |
| Dealbreakers | empty |
| Youngest and oldest | 18 and 99 |
| Furthest away, in km, copied into Tinder with the ages | 25 |
| People I know, one "Sarah, 31" a line | empty |
| Like when the score is this or more | 70 |
| Swiping hours | No schedule |
| Second swiping hours | No second time |
| The AI sends its replies by itself | off |
| Soonest and latest reply, in minutes | 10 and 90 |
| Reply pace | A random wait |
| Suggest a date after, ask now at, in messages each way | 4 and 6 |
| Swipes an hour, swipes a day, messages an hour | 60, 150 and 20 (Facebook Dating: 20, 50 and 20) |
| Likes a day | no limit |
| Quiet from, quiet until | 1:00 AM and 7:00 AM |
| Monthly AI cap, in dollars | 20 |

- **A youngest age above the oldest**, or a soonest reply later than the latest, is refused with a toast and not saved. So is Suggest a date after above Ask now at, a schedule that starts and ends at the same hour, two windows of one app that share an hour, and a window that shares one with the other app's on the same phone.
- **Each set of swiping hours is one row**, such as "7:00 PM to 10:00 PM". Its box has Start and End, and **Clear these hours** once they are set. Picking one when neither is set fills the other three hours away, or two or one when three would run into the app's other window.
- **A list with too many lines**, or a line too long, is marked and said in a toast when the box is left, and the last list that read cleanly stays in use.
- **Learned from** is not a value. It lists the messages the AI learns the voice from now, and shows only while Learn from my last 10 sends is on (`chats/chats-and-replies.md`).
- **A People I know line that is not a name and an age** is marked and named in a toast when the box is left, and the list is not saved until it reads.
- **Changing the distance or an age** has each app's phone set that app's own filters to match on its next free pass (`ai/swiping-and-scoring.md`).
- **Google Calendar** is a row of General: Connect, or, once connected, a box with who it is connected as and **Disconnect**, after a confirm. There is one connection, for dates from every app. On a site whose Google keys are not set, the row says "Not set up on this site yet." and nothing more; the setup steps are in `chats/dates-and-calendar.md`. It is a connection, not a saved value; `chats/dates-and-calendar.md` explains it.
- **Saved as JSON**: You and the cap in `date_members`, one row for the member on a site, and Rules in `date_settings`, one row per app. A value that no longer passes its check takes its default, so one bad value never blanks the rest.
