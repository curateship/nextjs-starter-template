# Stop screens and limits

## Screens that stop everything

Out of likes, a verification wall, the account under review, banned, an update Tinder insists on, signed out, and Tinder not installed. Facebook Dating has its own list (`../facebook/facebook-dating.md`). A chat app stops, alone, when it is signed out, blocked or asks for an update (`../chats/chat-apps.md`). Any app stops for buttons that went missing after an update (below).

- **The app is marked stopped** with the reason and a picture of the screen, its swipe loop is switched off, and its walks and the phone's actions waiting are cancelled. Since 22 Oct 2026 the stop is the app's, not the phone's: the other app on the same phone carries on.
- **Nothing runs for the app until Resume** in the dashboard's phone panel, or the red line over the lead list.
- **Out of likes is the one that ends by itself**, since 24 Dec 2026. Date looks at the app again a minute after the wait it named, and swiping that was running starts again (`../ai/swiping-and-scoring.md`). A wait the app does not name still needs Resume.
- **Resume looks at the app again at once.** Still out of likes stops again with how long Tinder says is left.
- **Only a screen the app itself shows counts**, so another app's words never stop it.
- **The words name the app**, such as "Facebook Dating is asking you to confirm it's you" (`stopReasonWords` in `src/lib/dating/options.ts`). The stored reason for an app not installed is still `tinder_missing`, whichever app it is, because a stored value is never renamed.

## After the app updates

When the phone reports a new version of an app (Tinder's or Facebook's), a read-only check runs before that app swipes again (part 7 of `../../tasks/facebook/01-facebook-dating.md`, and part 1 of `../../tasks/features/04-phone-tinder-and-hinge.md`).

- **It looks at each screen the walks use**: the cards' like and pass, the chat tab and the chat list's headings, and one conversation's message box, Send and menu. It never likes, passes, sends or unmatches, and never types.
- **All found**: the version is kept as checked on the phone (`tinder_version_checked` or `facebook_version_checked`, `drizzle/0114_date_app_version_checked.sql`) and swiping carries on.
- **A chat app's check** looks at the message box and the menu of the chat its test uses, and it writes to nobody until the check passes. Send shows only once something is typed, so the next message proves it.
- **Any missing**: the app stops with "Tinder changed after an update, and some of its buttons can't be found", the Phone panel names them, such as "Can't find: Like button, Send button", with a picture of the first screen one was missing from. Resume runs the check again.
- **A chat app's stop has no picture**, because none is kept of one. The red line and the Phone panel name what is missing and say its new label has to go in Date's code: `src/server/chat-apps/screen-words.ts`.
- **A check that fails for another reason**, such as the phone being picked up, is tried again ten minutes later.
- **A phone paired before this** counts its version on that day as checked, so only a later update starts a check.

## Fixing a missing button by clicking it

On Tinder and Facebook Dating, when a button can't be found, by that check or by any walk, the Phone panel shows the picture of the app's screen with its boxes outlined (Part 32 of `../../tasks/features/10-thirty-four-new-features.md`). Until 24 Dec 2026 the only fix was a change to `screen-words.ts`.

- **Clicking a box asks** "Use this as the Send button?" and names the box's own words, because a wrong click teaches the wrong button.
- **Use this** keeps that box's words, label and name for that app. They are looked for before the ones in `screen-words.ts`.
- **A walk that failed for a missing button** has that check run by itself right after it. Either every button is there after all and the picture goes, or the app stops.
- **After a click the check runs again.** Nothing swipes or sends until every button is found. With more than one missing they are asked for one at a time.
- **A box is refused** when it has no words and no label, or when another box on that screen goes by the same ones, because Date could not find it again.
- **Buttons you showed Date**, in the Phone panel's ⋮, lists each one with **Forget**, which goes back to the words in the code.
- **The picture shows only while the phone is paired**, and stays until the button is found.

What was taught is in `date_buttons` (`drizzle/0166_date_buttons.sql`, `src/server/dating/buttons.ts`).

## Stops this week

A card in the Phone panel for each app, with every stop of the last 7 days: why, when and how long, such as "Tue 9:40 PM, for 11h 20m", or "20m so far" while it lasts. It lists what ended swiping, a limit or Stop included, and stop screens while the app was not swiping. A stop ends when swiping starts again. The same reason while its stop is still open is one stop, and an open one is listed however old it is. The daily pass deletes stops older than 30 days (`date_stops`, `src/server/dating/stops.ts`).

## An app that froze

When Android says the app isn't responding, or Facebook's screen comes back empty on a second look 2.5 seconds later, the phone closes the app and opens it again, and the walk starts over, once (part 6). A second freeze fails the walk. A walk that already typed something into the app is never started over, because a message or comment half-typed into a frozen app may have gone: that walk fails and says to check the chat on the phone.

## A message is never sent twice

Promo's rule, kept: "a comment or post is never tried twice".

- **The message is written down before anything is typed**, with a hash of its words.
- **The same words to the same person within a day are refused**, sent or on their way.
- **From the moment Send is tapped it is "unsure"** until it shows in the chat. A walk that fails after the tap leaves it unsure, and the next read of the chat settles it: found means sent, missing means not sent.
- **A read of the chat that finds no messages at all settles nothing**, because calling a sent message "not sent" would let it go again.
- **A message still waiting for its send walk is left alone by a read of the chat.** It was never typed, so it can't be in the chat yet. Until 22 Oct 2026 a read of the chat that ran first marked it "not sent", and its send walk then refused it.

## Limits

Tyler's choice, 17 Oct 2026, the careful ones, with 150 swipes a day added on 18 Oct 2026. The numbers and the quiet hours are under each app's Rules in the Dating settings. Every count is the app's own, so two apps on one phone each keep their own limits.

Facebook Dating is slower, Tyler's choice of 22 Oct 2026 ("50 a day"), because a ban there loses the whole Facebook account: at most 50 swipes a day and 20 an hour, 8 to 20 seconds apart, whatever its Rules say (`FACEBOOK_PACE` in `src/lib/dating/options.ts`, `swipeLimits` in `src/server/tinder/limits.ts`). The settings window will not take a higher number for a Facebook profile.

| Limit | Default |
| --- | --- |
| Gap between swipes | 4 to 9 seconds, drawn at random (8 to 20 on Facebook) |
| Swipes a day, from midnight on the phone's clock | 150 (at most 50 on Facebook) |
| Swipes an hour | 60 (at most 20 on Facebook) |
| Likes a day, which ends only the AI's swiping | no limit until the member sets one |
| Messages an hour, in each app | 20 |
| New numbers looked up in chat apps, over every app | 2 an hour |
| Quiet hours, on the phone's own clock | 1am to 7am |

- **Quiet hours stop every walk.** The swipe loop pauses through them.
- **A walk a limit stops is refused before anything is written**, with which limit and when it is allowed again, such as "Quiet hours on the phone, 1:00 AM to 7:00 AM. Allowed again at 7:00 AM."
- **Samples never count**, in any of them.
- **A message on its way has its place in the hour.** It is written down before it is sent, and only the messages before it count against it. Until 24 Dec 2026 it counted itself, so the 20th message of an hour was refused with only 19 gone.
- **The gap only delays a swipe**: it waits its turn on the list.
- **Hitting the daily or hourly swipe limit ends the swipe loop**, saying so in the Swiping section of the dashboard's phone panel, with when it is allowed again, such as "150 swipes today, the most allowed. Allowed again at 12:00 AM." A Like, a Super Like and a Pass all count. With a swiping schedule, the schedule starts the loop again once an hourly limit allows (`../ai/swiping-and-scoring.md`).
