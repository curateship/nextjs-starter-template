# Dates and the calendar

What happens once someone says yes to the drink or coffee the AI offered, up to how the date went. Built 18 Oct 2026 from `../../tasks/features/01-chats-and-replies.md`, from 24 Dec 2026 Parts 1 to 4 of `../../tasks/features/10-thirty-four-new-features.md`, and section E and Part 22 of `../../tasks/features/12-chats-outside-the-dating-app.md`.

Tyler's rule from 17 Oct 2026 holds throughout: the AI never agrees a firm time or place. Only the member sets them. His answers of 24 Dec 2026:

- **When a draft may offer his free evenings:** "Only after a yes".
- **The draft that confirms a date:** "The morning of the date".
- **After a date that went well:** "Stays, AI keeps drafting".
- **After any date:** "Nothing should ever goes out to that lead at all after the date until I record how the date went".

## Noticing a yes

The AI's notes call after new messages (`chats-and-replies.md`) also asks whether the member offered to meet and whether they clearly said yes. The offer counts whether the AI's draft made it or the member did in their own words. A maybe, a question back or a change of subject is not a yes. A yes keeps their line and the time it was noticed.

- **They ask you out.** The same call notices them suggesting to meet, and "We should hang out sometime" is not that unless it asks for an answer. Needs says "They asked you out", and the draft is warm and names no day. **Yes, let's meet** on the lead counts as the yes, and so does a yes you send yourself.
- **They want another day**, or can't make it: Needs says "Wants another day". A click opens the window that sets the time, and the draft that confirmed the old time is dropped. The AI never agrees the new one.
- **Their number** is kept when they sent one in the chat. A number counts only when its digits are in one of their own messages, so the AI can never make one up or hand back the member's own.
- **Dates**, a row of the Dashboards block on the dashboard's left page beside Leads and Matches, lists every lead who said yes, with the time and place once set.

## Free evenings and usual places

Two rows under You in the Dating settings: **Free evenings**, a tick for each day of the week, and **Usual places**, up to five lines.

- **Before a yes** nothing changes: the AI suggests "a drink sometime?" and names no day.
- **After a yes with no time set**, the next draft offers the next two free evenings and one usual place, such as "Thursday or Saturday at Bar Lucca?". The AI picks the place that suits what they told you, from the few words after its name, "Bar Lucca, wine, quiet", and never makes one up. The evenings start from tomorrow on the phone's clock, because a yes often comes late in the day. With one row empty, only the other is offered. With both empty, drafts are as they were.
- **Never the same evening twice.** One with a date on it, or offered to somebody who has not answered yet, is left out. With none left the AI offers none.
- **Dates a week**, a row under You, has no limit until you set one. With that many dates in the next 7 days the AI suggests no new one, and the line under the draft says why. A yes already given goes on.
- **They are offered once for each yes.** After that the AI is told to offer and agree nothing, so "Thursday works" gets no time back from the AI. The lead then waits on the member, and Needs says "Set the time".
- **A draft that names a day never goes out by itself**, whatever automate says. Under it: "This draft names a day. It waits for your Send." Date reads the draft for a day itself (`src/lib/dating/date-talk.ts`) and never takes the AI's word for it. It counts in every chat with a date on, so a draft that names a day nobody asked it to is held too.
- **The window that sets the time** shows the usual places as buttons under Place.

## Before your date

A card at the top of the dashboard's right panel on a lead with a yes: their line, their photos, when and where, their number, and three lines from the chat worth remembering. What they told you sits just below it, as tags under the profile. The three lines come from one small AI call, made when the yes is noticed and again on the day (below). **Write it again**, at the foot of the card, makes them from the whole chat on a click. A call that fails leaves the lines there were, says why on the card, and is not tried again by itself. The button under it opens the window that sets the time, with the line they said yes with at its top, or the one asking for another day. Nothing is filled in from it. It says **Add to calendar** once Google Calendar is connected, since saving then writes the event, and **Set the time and place** until then. Clicking their number copies it.

**Three things to ask in person** sit under the three lines, written by the same call.

## The day of the date

At 9:00 AM on the phone's clock on the day of a date with a time, Date does two things, once each (`dayOfDates` in `src/server/dating/dates.ts`). A date before 11:00 AM gets both at 6:00 PM the day before.

- **The brief is written again** from the whole chat, so what they said after the yes is in it. One made since that hour is left as it is.
- **The AI writes one draft that confirms the date**, with the time and place the member set. It is headed "AI message to confirm the date" and always waits for Send: "This draft confirms your date. It waits for your Send." It takes the place of any draft that was waiting, and answers their newest message in the same words.
- **In a chat app it ends with a map link** to the place, never on a dating app, where a link can look like spam. The window that sets the time shows the link first, made from the place, so a wrong spot is caught.
- **None is written** for a chat that is over, moved to text the old way, flagged, or with AI drafts off, nor when their newest message already confirms the date.
- **A date moved to another day** gets both again on that day. A confirming draft nobody sent goes once the date's time has passed.

## How did it go?

Three hours after a date's time the lead waits on the member. Needs says "How did it go?", and the Chat tab and the Profile tab ask it with three buttons. A chat moved to text the old way is asked too, because the date can still happen. A chat somebody unmatched is not.

**From the date's time until you answer, the AI writes no draft and nothing goes out to that lead**, in any app. A Send later is held too. A message you type and send yourself still goes. A date with no time set changes nothing. Nothing goes out by itself to anybody else from the date's start until three hours after.

**Anything to remember?**, a box with the three buttons, whose words stay with the lead until they are saved, is a note the AI gets in every draft after it, as something said in person.

- **Went well**: the lead moves under **Dated**, a heading of its own after Date set. The AI goes on drafting, told that the date went well. It writes a short message about the evening, which waits for your Send, unless either of you wrote since the date. Three days on, with no new date, one draft suggests meeting again. The card on the Profile tab becomes "Your date", with when, where and their number.
- **No spark**: the lead becomes Over, "No spark after the date", and the AI stops there. Unmatching stays by hand.
- **Didn't happen**: the time and place are cleared, Date's event leaves Google Calendar, and the lead goes back to Chatting.
- **Changing the answer**: **The date** in the lead's ⋮.
- **Another yes** after Went well or Didn't happen is a new date. The lead is Date set again, and its time, place, brief and confirming draft start over. Only a yes in a message that came after the answer counts, so the old one is never read twice.
- **What's working** on Overview counts, for each band of scores, how many dates went well (`../ai/swiping-and-scoring.md`).

## Add to calendar

A window with the day, the time and the place, typed by the member. Its button has the same words as the one that opened it, or **Save changes** for a date that already has a time. **Clear the time** takes the place with it. It asks first, naming the time, the place and, when there is one, the event it deletes from Google Calendar. A day or a time that has passed says "That day has passed. Date will ask how it went." and still saves, so an old date can be written down. A sample says nothing was saved.

## The month on Dates

The Calendar screen until 20 Oct 2026, when Tyler folded every Dating page into the dashboard. Dates shows a full-width month with each date that has a time written in its day, "7:00 PM Sofia", opening on the month of the next date, or of the latest date when every one has passed (`src/components/dating/dates-month.tsx`). It turns to the month of a date you just set, and stays put when the AI or the phone changes one. Clicking a date opens that lead. One whose time has passed is grey. Dates still waiting for a time are the rows under it. Google Calendar's connection is in the General tab of the ⋮ in the left panel's header.

## Google Calendar

Optional, in the Dating settings under Google Calendar. There is one for the whole dashboard, and a date from any app goes to it. Connect remembers who asked and on which site, in the handshake's cookie, and Google's return is refused for anybody else. One way only, as Tyler chose: Date adds, moves and removes its own event for each date with a time, and never reads the calendar.

- **The event** is "Date with Noor", at the place, two hours long, described "Added by Date."
- **Connect** goes to Google and back. It asks only for the permission to manage calendar events, and keeps a refresh token encrypted with the server's key. `state` and a PKCE secret in a ten-minute cookie stop anyone else's link from connecting their calendar to this account.
- **Disconnect** asks first, forgets the token and asks Google to cancel the access. Events already written stay in the calendar.
- **A Google failure never loses the date.** The date is saved in Date first; the toast says "Saved in Date, but not in Google Calendar" with Google's reason, and the card shows the last refusal.
- **It needs setting up on the server.** It uses the same Google app as Continue with Google (`CUSTOM_SHELL_GOOGLE_CLIENT_ID` and `CUSTOM_SHELL_GOOGLE_CLIENT_SECRET`). That app needs the Google Calendar API switched on and `/api/dating/google-calendar/callback` listed as a redirect address. Neither key is set locally, so the row says "Not set up on this site yet." there.

## Where it lives

- `src/server/dating/google-calendar.ts`, and the two addresses `src/routes/api/dating/google-calendar.ts` and `google-calendar_.callback.ts`, which check the session themselves because the guard test does not walk them.
- `src/server/dating/dates.ts`: the day of the date and how it went. The offer of evenings is `dateForAi` in `src/server/dating/ai.ts`, with the evenings and places still free in `draft-plan.ts` beside it. Columns: `drizzle/0155_date_after_the_date.sql` to `0158_date_brief_again.sql`. Tests: `src/server/dating/dates-and-drafts.test.ts`.
- `setDatePlan` and `agreedDates` in `src/server/dating/chats.ts`; the window is `src/components/dating/date-plan-dialog.tsx`; the screen is `src/components/dating/dating-calendar.tsx`.
