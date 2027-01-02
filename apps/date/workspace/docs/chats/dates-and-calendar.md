# Dates and the calendar

What happens once someone says yes to the drink or coffee the AI offered, up to how the date went. Built 18 Oct 2026 from `../../tasks/features/01-chats-and-replies.md`, from 24 Dec 2026 Parts 1 to 4 of `../../tasks/features/10-thirty-four-new-features.md`, section E and Part 22 of `../../tasks/features/12-chats-outside-the-dating-app.md`, and from 25 Dec 2026 Parts 1 to 4 of `../../tasks/features/14-seven-date-and-swiping-features.md`.

Tyler's rule from 17 Oct 2026 holds throughout: the AI never agrees a firm time or place. Only the member sets them. His answers of 24 Dec 2026:

- **When a draft may offer his free evenings:** "Only after a yes".
- **The draft that confirms a date:** "The morning of the date".
- **After a date that went well:** "Stays, AI keeps drafting".
- **After any date:** "Nothing should ever goes out to that lead at all after the date until I record how the date went".

His answers of 25 Dec 2026:

- **What a week away stops:** "Only the evenings".
- **Your usual start time:** "One each", for evenings and for weekend afternoons.
- **When they can't make the other evenings either:** "Offer once more".

## Noticing a yes

The AI's notes call after new messages (`chats-and-replies.md`) also asks whether the member offered to meet and whether they clearly said yes. The offer counts whether the AI's draft made it or the member did in their own words. A maybe, a question back or a change of subject is not a yes. A yes keeps their line and the time it was noticed.

- **They ask you out.** The same call notices them suggesting to meet, and "We should hang out sometime" is not that unless it asks for an answer. Needs says "They asked you out", and the draft is warm and names no day. **Yes, let's meet** on the lead counts as the yes, and so does a yes you send yourself.
- **They want another day**, or can't make it: Needs says "Wants another day". A click opens the form that sets the time, and the draft that confirmed the old time is dropped. The AI may offer other days ("When they can't make it" below), and never agrees one.
- **Their number** is kept when they sent one in the chat. A number counts only when its digits are in one of their own messages, so the AI can never make one up or hand back the member's own.
- **Dates**, a row of the Dashboards block on the dashboard's left page, lists every lead who said yes, with the time and place once set.

## Free times and usual places

Rows under Dates in the You tab: **Free evenings**, a tick for each day of the week, **Free afternoons**, a tick for Saturday and for Sunday, one **Usual evening time** and one **Usual afternoon time**, both empty to start with, and **Usual places**, up to five lines. An evening starts at 4:00 PM or later and an afternoon before it.

- **Before a yes** nothing changes: the AI suggests "a drink sometime?" and names no day.
- **After a yes with no time set**, the next draft offers two free times on two different days, the soonest first, and one usual place, such as "Thursday around 7:30 PM or Saturday around 3 PM, at Bar Lucca?". With no usual time it says "Thursday evening", and with evenings alone and no time it says "Thursday or Saturday". A day with both ticked offers its afternoon, and its evening once the afternoon is taken. The AI picks the place that suits what they told you, from the few words after its name, "Bar Lucca, wine, quiet", and never makes one up. The days start from tomorrow on the phone's clock, because a yes often comes late in the day. With no place typed only the times are offered. With no free time ticked only a place is. With neither, drafts are as they were.
- **Never the same time twice.** One with a date on it, or offered to somebody who has not answered yet, or that somebody picked, is left out. A date at 3:00 PM takes the afternoon and leaves the evening. With no free time left the AI offers none, and no place alone.
- **Your own words count.** An offer keeps the times still in the message as it was sent, so a day you took out of the draft is free again, and one you wrote yourself is taken.
- **Dates a week**, a row under You, has no limit until you set one. With that many dates in the next 7 days the AI suggests no new one, and the line under the draft says why. A yes already given goes on.
- **They are offered once for each yes**, unless they can't make it (below). After that the AI is told to offer and agree nothing, so "Thursday works" gets no time back from the AI. The lead then waits on the member, and Needs says "Set the time".
- **A draft that names a day never goes out by itself**, whatever automate says. Under it: "This draft names a day. It waits for your Send." Date reads the draft for a day itself (`src/lib/dating/date-talk.ts`) and never takes the AI's word for it. It counts in every chat with a date on, so a draft that names a day nobody asked it to is held too.
- **The form that sets the time** shows the usual places as buttons under Place.

## Days off

On the month under Dates, the number of today or a later day opens a menu: **Not free** or **Not free this week**, Monday to Sunday, and **Free** or **Free this week** to undo it. The day turns grey and reads "Not free". It covers every app.

- **It stops only the offers.** Swiping and replies go on. The AI is not told that you are away, because it would tell them.
- **A date already set on the day stays**, and so does its event in Google Calendar.
- **A waiting draft that offers the day is dropped**, and the next pass writes it again with other times. One that already went out is not taken back.
- **The form that sets a time** says "You marked this day not free." and still saves.

Kept in `date_members` beside You and not in it, because You is saved whole from settings that may have been open since before. Days that have passed are dropped at the next change (`src/server/dating/days-off.ts`).

## When they can't make it

They write that they can't do the day that is set, or any of the ones offered. The next draft says that is fine and offers two other free times, never the day they can't make and never one already offered for this date. It waits for your Send, and Needs says "Wants another day" until it goes.

- **Once it is sent, nothing waits on you** until they answer. The old time and its calendar event stay until you set a new one, and the lead's Date card says "They can't make it" beside it.
- **They can't do those either**: two other times once more. After that the AI writes "no worries" and the lead waits on you. Two rounds at most for one date, also when you set a new time in between.
- **They say yes to one**: the lead waits on you to set the time, as after the first offer.
- **With no free time left** the draft offers nothing, and that counts as no round.
- **You answer them yourself** with another day, on the phone or in the box: that is the offer.
- **When the old time passes** before a new one is set, that date did not happen. Nobody is asked how it went, no draft confirms it, and nobody else's messages wait for it.
- **The same day at another hour** is no such case. The AI offers nothing and says you will check.

## The time they picked

When they pick one of the offered times, or name another day, the notes call says which, with their line. The form that sets the time then opens with the day, the time and the place filled in, their line at its top, and "Nothing is set until you save it." (Tyler, 25 Dec 2026: "Answer fills the date").

- **The time** is the hour in their line, or else the one that was offered, or else 7:00 PM for an evening and 3:00 PM for an afternoon. An hour the AI gives counts only when their own line has it.
- **The place** is the usual place your offer named, or else the one already set.
- **"Either is fine"** fills in nothing.
- **It goes** when you save a time, when they can't make it after all, when another day goes out to them, and once its day has passed.

## Before your date

**Before your date**, or **Your date** once its time came, a card at the top of the Profile tab of a lead with a yes: their line, their photos, when and where, their number, and three lines from the chat worth remembering. What they told you is further down the same tab. The three lines come from one small AI call, made when the yes is noticed and again on the day (below). **Write it again**, at the foot of the card, makes them from the whole chat on a click. A call that fails leaves the lines there were, says why on the card, and is not tried again by itself. The button under it opens the form that sets the time, with the line they said yes with at its top, the one asking for another day, or the one picking a time. It says **Add to calendar** once Google Calendar is connected, since saving then writes the event, and **Set the time and place** until then. Clicking their number copies it.

**Three things to ask in person** sit under the three lines, written by the same call.

## The day of the date

At 9:00 AM on the phone's clock on the day of a date with a time, Date does two things, once each (`dayOfDates` in `src/server/dating/dates.ts`). A date before 11:00 AM gets both at 6:00 PM the day before.

- **The brief is written again** from the whole chat, so what they said after the yes is in it. One made since that hour is left as it is.
- **The AI writes one draft that confirms the date**, with the time and place the member set. It is headed "AI message to confirm the date" and always waits for Send: "This draft confirms your date. It waits for your Send." It takes the place of any draft that was waiting, and answers their newest message in the same words.
- **In a chat app it ends with a map link** to the place, never on a dating app, where a link can look like spam. The form that sets the time shows the link first, made from the place, so a wrong spot is caught.
- **None is written** for a chat that is over, moved to text the old way, flagged, or with AI drafts off, nor when their newest message already confirms the date.
- **A date moved to another day** gets both again on that day. A confirming draft nobody sent goes once the date's time has passed.

## How did it go?

Three hours after a date's time the lead waits on the member. Needs says "How did it go?", and the Chat tab and the Profile tab ask it with three buttons. Asked from the lead's Status or from Change, the same three are in the dropdown's grey footer. A chat moved to text the old way is asked too, because the date can still happen. A chat somebody unmatched is not.

**From the date's time until you answer, the AI writes no draft and nothing goes out to that lead**, in any app. A Send later is held too. A message you type and send yourself still goes. A date with no time set changes nothing. Nothing goes out by itself to anybody else from the date's start until three hours after.

**Anything to remember?**, a box with the three buttons, whose words stay with the lead until they are saved, is a note the AI gets in every draft after it, as something said in person.

- **Went well**: the lead moves under **Dated**, a heading of its own after Date set. The AI goes on drafting, told that the date went well. It writes a short message about the evening, which waits for your Send, unless either of you wrote since the date. Three days on, with no new date, one draft suggests meeting again. The card on the Profile tab becomes "Your date", with when, where and their number.
- **No spark**: the lead becomes Over, "No spark after the date", and the AI stops there. Unmatching stays by hand.
- **Didn't happen**: the time and place are cleared, Date's event leaves Google Calendar, and the lead goes back to Chatting.
- **Changing the answer**: **The date** in the lead's Details, its Status cell, or **Not right?** on the line that says how it went.
- **Another yes** after Went well or Didn't happen is a new date. The lead is Date set again, and its time, place, brief and confirming draft start over. Only a yes in a message that came after the answer counts, so the old one is never read twice.
- **What's working** on Overview counts, for each band of scores, how many dates went well (`../ai/swiping-and-scoring.md`).

## Add to calendar

A form with the day, the time and the place, in a dropdown where it was clicked, typed by the member or filled in from the time they picked. Its button has the same words as the one that opened it, or **Save changes** for a date that already has a time. **Delete the time** takes the place with it. It asks first, naming the time, the place and, when there is one, the event it deletes from Google Calendar. A day or a time that has passed says "That day has passed. Date will ask how it went." and still saves, so an old date can be written down. A sample says nothing was saved.

## The month on Dates

Dates shows a full-width month over its list, with each date that has a time written in its day, "7:00 PM Sofia", opening on the month of the next date, or of the latest date when every one has passed (`src/components/dating/dates-month.tsx`). It turns to the month of a date you just set, and stays put when the AI or the phone changes one. Clicking a date opens that lead. One whose time has passed is grey. Dates still waiting for a time are the rows under it. A day's number marks it as not free (Days off above). Google Calendar's connection is in the Settings tab of the left ⋮.

## Google Calendar

Optional, in the Dating settings under Google Calendar. There is one for the whole dashboard, and a date from any app goes to it. Connect remembers who asked and on which site, in the handshake's cookie, and Google's return is refused for anybody else. One way only, as Tyler chose: Date adds, moves and removes its own event for each date with a time, and never reads the calendar.

- **The event** is "Date with Noor", at the place, two hours long, described "Added by Date."
- **Connect** goes to Google and back. It asks only for the permission to manage calendar events, and keeps a refresh token encrypted with the server's key. `state` and a PKCE secret in a ten-minute cookie stop anyone else's link from connecting their calendar to this account.
- **Disconnect** asks first, forgets the token and asks Google to cancel the access. Events already written stay in the calendar.
- **A Google failure never loses the date.** The date is saved in Date first; the toast says "Saved in Date, but not in Google Calendar" with Google's reason, and the card shows the last refusal.
- **It needs setting up on the server.** It uses the same Google app as Continue with Google (`CUSTOM_SHELL_GOOGLE_CLIENT_ID` and `CUSTOM_SHELL_GOOGLE_CLIENT_SECRET`). That app needs the Google Calendar API switched on and `/api/dating/google-calendar/callback` listed as a redirect address. Neither key is set locally, so the row says "Not set up on this site yet." there.

## Where it lives

- `src/server/dating/google-calendar.ts`, and the two addresses `src/routes/api/dating/google-calendar.ts` and `google-calendar_.callback.ts`, which check the session themselves because the guard test does not walk them.
- `src/server/dating/dates.ts`: the day of the date and how it went. The offer is `dateForAi` in `src/server/dating/ai.ts`, with the times and places still free in `draft-plan.ts` beside it, and what a time, an offer, a pick and a round of other days are in `src/lib/dating/date-slots.ts`. An offer counts once its message goes out (`offerWent` in `src/server/tinder/store.ts`). Columns: `drizzle/0155_date_after_the_date.sql` to `0158_date_brief_again.sql`, and `0174_date_offers_and_repeats.sql`. Tests: `src/server/dating/dates-and-drafts.test.ts` and `agreeing-a-time.test.ts`.
- `setDatePlan` and `agreedDates` in `src/server/dating/chats.ts`; the form is `src/components/dating/date-views.tsx`; the month is `src/components/dating/dates-month.tsx`.
