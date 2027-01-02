# The Dating dashboard

`/admin/dating`, under Dating in the left menu. It is built from the shell's shared three-panel pieces, the same ones Directory's dashboards use, since task `../tasks/Polish/01-dating-three-panel-and-polish.md` (31 Dec 2026). What every dashboard does the same way is in the repo's `docs/shell/three-panel-pieces.md`: the frame, both ⋮ menus, the table and its column ⋮, Select, the arrow keys, the open record, its status dot and its footer. This file says only what is Date's own.

A test (`src/components/dating/dashboards-share-their-ui.test.ts`) fails when a file here draws its own panel, table, ⋮ or window.

## Tyler's rules, which outrank the code

> "the left panel summarizes, middle is a list of all the leads and its status and right shows the profile and the chatbox is below it" (20 Oct 2026)
>
> "RIght panel always has something, it opens the first lead on the table or it remembers where I was" (20 Oct 2026)
>
> "This needs to be in header [the grey band with their photo, name and status] and the tabs to be subheader." (18 Nov 2026)
>
> "move the start swiping button here [after Views in the list's header]" (18 Nov 2026)
>
> "the first tab still needs to be an "All" tab" (23 Dec 2026)
>
> "star user should go on top" (24 Dec 2026)
>
> "All table col must be editable to change its value" (31 Dec 2026)

His other answers of 31 Dec 2026:

- **Phone and My Tinder profile**: "A row on the left". This replaces his 24 Dec answer, which put both in the left ⋮.
- **The Leads block and the Matches row**: "Remove both". Matches is a tick in Filter.
- **A lead's photos**: "At the top" of the Profile tab.
- **Changing Status**: "Do the real thing". Liked really likes them on the app.
- **Swiped by and Last change**: "Keep those two read-only".
- **A changed Score**: "Only the list". The AI goes on using its own.

Older answers that still stand: "chat tab first" and "the chat field needs to be 3 row" (20 Oct 2026), and one dashboard for every app (23 Dec 2026; `profiles.md` has his ten answers).

## A lead

A lead is one person: the card the phone read, and their chat once they match. A chat whose card Date never read is a lead of its own. `?open=` holds the card's id, and a chat's id opens the same lead. Someone you said is the same person on two apps is one lead, and either card's id opens it. The rules are in `src/lib/dating/leads.ts`.

Each lead has one status:

- **New**: a card not swiped yet.
- **Liked** or **Passed**: a swiped card with no chat.
- **Matched**: a chat with no messages yet.
- **Chatting**: a chat with messages.
- **Date set**: they said yes to a date.
- **Dated**: you said the date went well. The AI goes on drafting (`chats/dates-and-calendar.md`).
- **Over**: the AI read the chat as over, somebody unmatched and there is no chat elsewhere, you blocked them, there was no spark after the date, or it was moved to text the old way, before 24 Dec 2026. Or you marked it as over. The grey line says which.

A joined person's status is the furthest of the two, and they wait on you when either app's half does.

A lead **waits on you** when its chat has a draft you send yourself, a flag from the AI, or the AI's question about you, when a date was three hours ago and you have not said how it went, when they answered the times you offered and the date has no time, or none they can make, when they want to move, asked you out or want another day and none is on offer, when a message you set for later is held because they wrote first, when nobody can be reached on any app, when a new number may be theirs, or when their card is on Facebook Dating's Second Look (below). A draft that automate sends by itself waits on nobody.

**Later** puts a lead that waits on you off (Tyler, 24 Dec 2026: "Until tomorrow morning"). It is at the foot of the open lead, on a right-click of its row, in its Needs cell, and for every ticked lead. The lead leaves Needs you until 7:00 AM the next day on the phone's clock, sits under its own status meanwhile with "Later, 7:00 AM" in Needs, and comes back at once when they write. With no phone paired the hour is on UTC. **Bring back now** takes its place. A chat flagged as a scam can't be put off.

**Second Look** is part of Needs you (Tyler, 24 Dec 2026; a block of its own until then). It is the cards the AI passed on Facebook Dating by 5 points or fewer under the like line in the last two weeks, the 20 best (part 14 of `../tasks/facebook/01-facebook-dating.md`). Such a lead keeps the status Passed, its Needs says "Second look", and its grey line "Passed by the AI, just under your line". Opening it shows the photos, with **Like** at the foot, which has the phone open Facebook's Second Look and like them there. Nothing is liked until you click Like. **Later** puts it off like any other, and Like is still there meanwhile. Not liked, it goes back under Passed after the two weeks. Somebody you said is the same person as a chat on your other app does not wait because of it, since the chat says what they need; Like is still on their Profile tab. Send never moves on to a Second Look card, since there is nobody to write to.

**A star** marks the leads that matter most. It is at the foot of the open lead, and a starred lead has a small star in its row. A starred lead is first under its own heading, and first in a list sorted by a column. The headings keep their order. Nothing goes out by itself to a starred lead: the draft waits for your Send and says why. A person joined across two apps has one star.

## Every app at once

The dashboard shows every app you set up together (`profiles.md`): one list of leads, one Overview, one page. A tab narrows the list to one app. Nothing has to be switched.

**Start swiping** starts the app whose tab shows. On All with two apps it asks which, and while anything swipes there it is **Stop swiping** and stops it all. When something is missing, one dropdown at the button says what, with a button that opens the right place:

- **"Pair a phone first"** opens Phone and profile.
- **"Fill in Looking for first"** opens that row in the left ⋮. Nothing swipes while it is empty.
- **"About me is empty"** has **Fill it in** and **Start anyway** (`ai/how-the-ai-decides.md`).

## The left panel

- **The +** adds a lead, for somebody you met outside the dating apps (`chats/chat-apps.md`).
- **The page** is one per member for the whole dashboard, kept in `date_member_pages`, and is there on the first paint. Its one fixed block is **Dashboards**: Overview, Leads, Dates, and Phone and profile, each with its count. A page saved with the old Leads block opens without it, and every word around it stays.
- **The ⋮** has three tabs. `settings.md` lists what each holds: **Settings**, **You** and **Widgets**.

## Overview

When a screen stopped an app, the same notice as over the leads sits above the widgets. Every widget counts all your apps together. How a widget counts is behind the "i" after its title.

- **Needs you**: how many leads wait on you, and since when the longest has. A click opens that tab. Second Look cards count, and never as the longest wait.
- **Today**: the day's swipes against the apps' limits added up, likes, matches, messages sent and dates suggested, with **Profiles**, which has the phone read the card on the app's screen without swiping, and **Chats**, which has it read the app's chat list. With two apps each asks which. A line under them says where a read stands.
- **AI spend**: the month against the one cap, cost per match and per date, and with two apps what each spent. From the 5th a line says where it is heading, "At this pace the cap is reached on Jan 19." (`ai/spend.md`).
- **Last 7 days**: swipes, likes and matches each day.
- **Openers**: the AI's first messages by kind, how many got an answer within three days, and which kind the AI now leans to.
- **What's working**: liked cards by band of 10 points, how many matched and how many dates went well. When the like line looks too low it says so. **Change like line** opens that exact row in the left ⋮.
- **Compare apps**: each app's month, a column for each app. When one clearly does better, a line suggests moving hours, and **Change hours** opens that row.
- **Where chats end**, **Why cards get passed**, **Best hours to swipe** and **After the move** are offered and never placed by Date (Tyler, 24 Dec 2026: "I place them"). What each counts is in `ai/swiping-and-scoring.md`.

The first visit lands on Leads, not Overview. A new layout has Needs you, Today and AI spend on top, then Last 7 days, Openers and What's working. One arranged before 31 Dec 2026 stays as it was.

## The list of leads

Leads and Dates share one list (`leads-section.tsx`).

- **Tabs**: **All**, **Needs you**, then a tab per app once two are set up. A joined person counts once under All and once under each of their apps. Dates has no Needs you tab.
- **Needs you** holds every lead that waits on you, from every app, samples and cards with no chat too. Its number is its rows. Starred first, then the longest wait, and Second Look after everybody. It has no headings. A wait starts at the last message, when the card was read for Your call, or three hours after the date for "How did it go?" (`waitStarted` in `src/lib/dating/leads.ts`).
- **Elsewhere the rows fold under their status**: New, Liked, Passed, Matched, Chatting, Date set, Dated, and Over while Show over is on. This browser remembers which are folded, for each list. Over is never remembered. Sorting a column takes the headings away. The × after its arrow clears the sort and brings them back, and so does a third click on the column (Tyler, 1 Jan 2027: "There is no way to clear the sorting to go back to the default view").
- **Filter**: Status, Swiped by, Score, Chat app, and ticks for Matches (leads with a chat), Starred, Gone quiet (no message either way for 7 days), Show over and No samples. Needs you also has App.
- **The search** finds names, yours and the app's, last lines and every message. A row found by a message shows the line with the word and opens at it. Names are found at once and messages a moment later, so an empty list says "Looking in messages" until both have answered.
- **The grey line** under a name is the last line, the date's place, or what happened to the card. A last line of ours starts "You:", and one that has not gone says so instead. While the Needs column is hidden, for lack of room or from the table's ⋮, the line starts with what Needs says.
- **Needs** turns orange for what is urgent or has waited three days. Second Look never does.
- **A lead opens at once**: it is read while the pointer heads for its row.
- **Keys**: **L** likes and **P** passes the open lead while it is not swiped yet and has no chat. They do nothing while you type, or while a cell, a dropdown or a form is open.
- **Select** has **Send 3 drafts**, which shows every draft's words first, **Star**, **Later**, which skips those that can't be put off and says how many, and **Unmatch dead chats**, which asks the server which are dead and names them first. Cards are never swiped together, because an app swipes only the card on the phone's screen.
- **A notice across the top** for each app a screen stopped: the reason, what the app showed, and **Resume**.
- **Dates** has a month above the list, with a handle between them that drags (Tyler, 21 Oct 2026: "make the bottom panel draggable"). `chats/dates-and-calendar.md` says what the month does.

### Changing a lead in the table

A click on a cell that can change opens it. A click anywhere else on the row opens the lead. A cell that can't change for this lead is plain text. Details in the open lead changes the same things.

- **Lead**: the pencil beside the name. It is your own name for them, on every list, header and month here. The phone, the AI and Google Calendar go by the app's name, because the phone finds the chat by it. An emptied box goes back to the app's.
- **Score**: 0 to 100. Yours shows, sorts and filters, and decides nothing. AI analysis still shows the AI's own. An emptied box goes back to the AI's.
- **App**: Move to another app, or back to the dating app.
- **Needs**: what the lead waits for, such as Set the time or Later. When the answer is in the chat, it opens the chat.
- **Status** does the thing that leads to it, and asks first when that reaches an app:

| Now | Offered | What it does |
| --- | --- | --- |
| New | Liked, Passed | the phone swipes |
| Passed, on Second Look | Liked | the phone likes them there |
| Matched, Chatting | Date set, Over | the date form, or "Mark as over?" |
| Date set | Date set, Dated (once its time came), Over | the date form, "How did it go?", or "Mark as over?" |
| Dated | Dated, Date set, Over | another answer, the next date, or "Mark as over?" |
| Over, the chat ended | Not over | takes it back |
| Over, no spark | Dated | another answer |
| Liked, Passed for good, unmatched, blocked | nothing | |

- **Date set with no yes in the chat** is your word that they said yes. It saves the yes and the day together, drops the waiting draft, and moves nobody to another app (`yes_by_hand`, `src/server/dating/date-with-yes.ts`). A later yes read from the chat takes the mark off.
- **Over** has a box, "Also unmatch on Tinder", not ticked. Without it nothing changes in the app. The AI stops writing to them, and the chat says "You marked this as over" (`ended_by`).

What is kept: `own_name` and `own_score` on the card and the chat, `ended_by` and `yes_by_hand` on the chat (`drizzle/0176_date_lead_changes.sql`).

## The open lead

- **The header**: their photo, name and age, the apps they are on and when the card was read.
- **The dot** has the status' colour and says it on hover. It turns orange when something needs a look: the AI's question, a flag, a new number that may be theirs, nobody reachable, somebody you met on your other app, or a draft the AI could not write. A click on what it says goes to the card that answers it.
- **Tabs**: **Chat** first for a lead with a chat, then **Profile** and **AI analysis**. The tab picked stays while other leads open.
- **A lead with more than one chat** has a tab for each over the chat, by the app's name. They follow Settings → Styling → Dashboard tabs, pills or underline, like every other row of tabs. When they don't fit they slide sideways.
- **The footer** is one row on every tab. **Star** and **Later** are out to start with, and the rest is in its ⋮, each with an eye that puts it out. A card not swiped yet has **Pass** and **Like** at the end, and a chat has **Send later** and **Send**.
- **In the ⋮**: Move to or Back on Tinder, Open in WhatsApp, Read the chat again, Have the AI read the card, **Wrong call** or **Undo wrong call** (`ai/swiping-and-scoring.md`), **Split into two leads** for a joined person, Unmatch, Block, and **Forget this person** (`chats/chat-apps.md`). A right-click on a row has the same, for that row's lead.

**Profile**: **Before your date** or **Your date** once they said yes (`chats/dates-and-calendar.md`), the photos one at a time, then two blocks with tabs (Tyler, 1 Jan 2027: "Consolidate them into as one blocks with 3 tabs that make sense"). A tab with nothing in it isn't there.

- **Details**: **General** has the lead's lines. **About** has the bio, the prompts and every line the app showed. **Instagram** has their Instagram pictures, three across.
- **From your chat**: **Told you** has what they told you, **Jokes** the jokes you share, and **Photos** the photos they sent, three across. A fact or joke is clicked to change it and saves when you leave the box. Escape leaves it as it was, and a deleted one has **Undo**.

Until 1 Jan 2027 each of these was a block of its own: About, From their Instagram, What they told you, Jokes you share and From your chat.

**AI analysis**: one block with two tabs. **Score** has the AI's score with its reasons, flags and dealbreakers. **The chat** has the chat's counts and whether it is warming up or cooling off. The AI's question or flag is under it.

**Chat**: a line for each day, "Today", "Yesterday" or "Sat, Oct 18". Messages sent together share one "You" and one time. A photo keeps its shape. What waits on you is a card at the bottom of the chat. `chats/chats-and-replies.md` says what the reply box does. The chat opens at its newest message and follows new ones only from the bottom.

- **Words typed and not sent** stay with their chat while you look at other leads or tabs, until they are sent or the browser tab closes. A refresh never touches them.
- **After Send** the next lead that waits on you opens, ready to type. Its **Undo** follows you there for ten seconds.

## Phone and profile

A row for each phone, then My Tinder profile once Tinder is set up (`devices-section.tsx`). **Pair a phone** is in the list's header, with "No phone yet" beside it until there is one. It asks which app, offers the phones already paired, and shows the code with the steps from installing the app on. Whether Date is in control is changed in the row.

- **An open phone**: **Details**, with each app on it, both switches, Facebook Dating's break, and two lines about the AI once a dating app runs on it: **AI spent this month** and **AI learning from**. Then **Swiping**, **Stops in the last 7 days** and **What the phone did**, for the apps on that phone. The two AI lines were a block of their own, AI, until 1 Jan 2027.
- **The two switches**: "On the dashboard" is this one, and "On the phone itself" is the one in the phone's app. Each reads "Date is in control" or "Date is not in control".
- **Its footer**: Screen window, Picture of the screen, New code, **Delete buttons** (the ones you showed Date, `tinder/stop-screens-and-limits.md`) and Unpair.
- **Its dot** turns orange when an app on it stopped or a button is missing, and a click goes to that notice.
- **My Tinder profile** is in `your-profile.md`.

Two things open in a window, because both are for looking at something big: a photo at full size, which stops at both ends, and the phone's live screen.

## Addresses

| Part | What it opens |
| --- | --- |
| `?tab=` | `overview`, `dates` or `devices`. Leads has none. |
| `?open=` | a card's id, a chat's id, a phone's id, or `me` for My Tinder profile |
| `?group=waiting` | the Needs you tab, whatever row the address names with it |
| `?app=`, `q`, `by`, `score`, `over`, `real`, `matches`, `starred`, `quiet`, `chatApp`, `sort`, `direction` | the filters and the sort |

Old ones still work: `?tab=matches` opens Leads with Matches ticked, and `?open=phone` the first phone. Saved views follow the same rules. Each row on the left keeps its own filters while you visit another.

## Refreshing

The dashboard reads everything again every 4 seconds while the phone or the AI is busy, and every 15 otherwise. While its browser tab is hidden it asks nothing, and it reads at once when the tab shows again. A refresh never changes the open lead, what is half typed, the ticks, the folds or an open dropdown.

## Times

Every day reads "Oct 18", with the year once it is not this year, and every time 7:00 PM, the swiping and quiet hours included. Hours are still saved as 0 to 23.

## Sample data

Add sample data, in the left ⋮'s Settings or on an empty list, adds samples to every app set up. Tinder gets 13 cards and 9 chats: one with a draft waiting and two more to pick from, one flagged, one at five messages each way, a new match with the AI's first message waiting, a date she said yes to with its time, place, number and brief, warming up as it went, Nina, whose date was last night, so she asks how it went, and a chat the AI read as over. Elle was passed three weeks before and came round again, so her card says "Passed again". Some carry facts. Maya asks to go on in WhatsApp, so she says "Wants to move". Once a chat app is set up, Sofia's chat has moved there, a new number, "~Noor", waits as "Is it Noor?", and Noor picked a time, so **Set the time and place** on her Profile tab opens filled in. Set the app up first, then add or reset the samples. The pictures are simple drawings in `public/sample/dating/`, not photos of anybody. Samples are marked as samples, with **Sample** beside the name in the list, and the AI never reads one. A sample's reply box says "This is a sample. Nothing reaches a phone." in grey. A button in its footer that would reach a phone or the AI, such as Like, Pass or Unmatch, opens its dropdown with that line in it. Draft, Shorter, Funnier, Warmer, Tidy, Send, the answer to the AI's question and the L and P keys do nothing. Read the chat again is not offered on one. Until 23 Dec 2026 each of those answered with a red error. Facts, the note, Later, the star, how a date went and the AI drafts here switch do save on a sample, because they reach neither the phone nor the AI. **Reset sample data** puts the samples back as new, so tags and notes added to one are lost. **Delete sample data** deletes only samples. Both ask first.

Facebook Dating beside Tinder gets 7 people, so the list never shows Tinder's thirteen twice. Five are its own: Mila, who liked you first with "Okay but which bakery is the best one?"; Lena, a near miss on Second Look, so she waits on you; Tess, Facebook's weekly surprise match with a first message waiting; Rosa, who asked to FaceTime, with 2 mutual friends, a shared group and an Instagram picture; and Vera, a scam with Report and unmatch. Two you met on Tinder too. **Noor** you chatted with there, so she is Your call. **Ruth** has a chat on both apps, so **Same person** on her shows the switch between two chats. Facebook Dating on its own gets Tinder's thirteen as well.
