# The Dating dashboard

`/admin/dating`, under Dating in the left menu. It is one dashboard in the Admin 3 panel design, the same pieces as the shell's Admin, CRM and Automations dashboards (`.agents/skills/Design/admin-3-panel-design/SKILL.md`), since task `../tasks/features/07-three-panel-design.md`. Tyler's rules, which outrank the code:

> "the left panel summarizes, middle is a list of all the leads and its status and right shows the profile and the chatbox is below it" (20 Oct 2026)
>
> "RIght panel always has something, it opens the first lead on the table or it remembers where I was" (20 Oct 2026)
>
> "Revamp the dating dashboard to the new 3 panel design patters" (18 Nov 2026)
>
> "This needs to be in header [the grey band with their photo, name and status] and the tabs to be subheader. THe left panel cog needs to be changed to a 3 dot dropdown and the modal needs to be a dropdown with the new dropdown ui" (18 Nov 2026)

> "move the start swiping button here [after Views in the list's header] and move the profile swicher inside the 3 dotted dropdown", then "fix the buttons ui" of the ⋮'s rows (18 Nov 2026)

> "Add tabs here to seperate dating platforms", then "the first tab still needs to be an "All" tab" (23 Dec 2026)

> "a big problem with this app is that there's not a clear either a full seperation or a clear unification of all the dating apps. Its like half half." He picked one dashboard for every app (23 Dec 2026; `profiles.md` has his ten answers)

> "Remove the apps block and its codes", "The "phone" block should be in the 3 dot dropdown", "THe "second look" block doesnt need to be a block, it can just be a part of the "waiting on you" status", "remove the my tinder profile block and move that link to the 3 dot dropdown", "Remove the needs you block and its codes" (24 Dec 2026; asked where Pause and Delete for one app go, he picked the ⋮)

> "star user should go on top" (24 Dec 2026)

The left panel's flat sections with no grey boxes, from the 20 Oct mock, gave way to the design's grey block cards on 18 Nov 2026 by Tyler's request.

- **Widths**: each side opens at its narrowest, as every three-panel screen does, and drags wider. The widths are kept in this browser, one set for the three panels and one for Overview's two.
- **Under 1280 pixels** one panel shows at a time, under the shell's pill row.
- **On arrival** the dashboard goes back to your last address in this browser: the section, the app's tab, the search, the filters, the sort and the open lead. With nothing remembered it opens Leads and its first lead. A lead that has gone gives way to the first one in the list, whether it was remembered or named in a link, and so does a link to My Tinder profile once Tinder is not set up. Only a list with no rows shows the empty panel, "Click a lead to see their profile and chat here." A link that names a lead still here wins.

## A lead

A lead is one person: the card the phone read, and their chat once they match. A chat whose card Date never read is a lead of its own. `?open=` holds the card's id, and a chat's id opens the same lead. Someone you said is the same person on two apps is one lead, and either card's id opens it. The rules are in `src/lib/dating/leads.ts`.

Each lead has one status:

- **New**: a card not swiped yet.
- **Liked** or **Passed**: a swiped card with no chat.
- **Matched**: a chat with no messages yet.
- **Chatting**: a chat with messages.
- **Date set**: they said yes to a date.
- **Dated**: you said the date went well. The AI goes on drafting (`chats/dates-and-calendar.md`).
- **Over**: the AI read the chat as over, somebody unmatched and there is no chat elsewhere, you blocked them, there was no spark after the date, or it was moved to text the old way, before 24 Dec 2026. The grey line says which.

A joined person's status is the furthest of the two, and they wait on you when either app's half does.

A lead **waits on you** when its chat has a draft you send yourself, a flag from the AI, or the AI's question about you, when a date was three hours ago and you have not said how it went, when they answered your free evenings and the date has no time, when they want to move, asked you out or want another day, when a message you set for later is held because they wrote first, when nobody can be reached on any app, when a new number may be theirs, or when their card is on Facebook Dating's Second Look (below). A draft that automate sends by itself waits on nobody.

**Later** puts a lead that waits on you off (Tyler, 24 Dec 2026: "Until tomorrow morning"). It is in the lead's ⋮ and on a right-click of its row. The lead leaves Waiting on you until 7:00 AM the next day on the phone's clock, sits under its own status meanwhile, and comes back at once when they write. **Bring back now** takes its place in both menus. A chat flagged as a scam can't be put off.

**Second Look** is part of Waiting on you (Tyler, 24 Dec 2026; a block of its own until then). It is the cards the AI passed on Facebook Dating by 5 points or fewer under the like line in the last two weeks, the 20 best (part 14 of `../tasks/facebook/01-facebook-dating.md`). Such a lead keeps the status Passed, its Needs says "Second look", and its grey line "Passed by the AI, just under your line". Opening it shows the photos, with **Like** at the foot, which has the phone open Facebook's Second Look and like them there. Nothing is liked until you click Like. **Later** puts it off like any other, and Like is still there meanwhile. Not liked, it goes back under Passed after the two weeks. Somebody you said is the same person as a chat on your other app does not wait because of it, since the chat says what they need; Like is still on their Profile tab. Send never moves on to a Second Look card, since there is nobody to write to.

**A star** marks the leads that matter most. It is in the lead's header, and a starred lead has a small star in its row. A starred lead is first under its own heading, and first in a list sorted by a column. The headings keep their order. Nothing goes out by itself to a starred lead: the draft waits for your Send and says why. A person joined across two apps has one star.

## Every app at once

The dashboard shows every app you set up together (`profiles.md`): one list of leads, one Overview, one page. A tab or a filter narrows the list to one app. Nothing has to be switched.

What works one app says which. **Start swiping** starts the app whose tab shows. On All with two apps it drops a small menu, and while anything swipes there it is **Stop swiping** and stops it all. **Profiles** and **Chats** on Overview act at once with one app set up, and with two they drop the same menu: the apps' names and, beside one that can't run now, "No phone", "Paused" or "Stopped". Picking one with no phone opens the Phone panel.

## Left: the page

Your own page, one for the whole dashboard, written on like any page in the design: words, the basic "/" blocks, and Date's own two, Dashboards and Leads (`dating-page-panel.tsx`, `dating-blocks.tsx`). It is kept in `date_member_pages` (`drizzle/0153_date_one_dashboard.sql`) and only its owner saves it. It loads with the dashboard, so it is there on the first paint and there is no loading state. A page that could not be read leaves the Dashboards block, drawn as the real block is, over the error and **Try again**. A page nobody has written on starts with these blocks, in this order. Everybody's page started again on 23 Dec 2026 ("A fresh page"). Needs you, Phone, Apps, Second Look and My Tinder profile were blocks until 24 Dec 2026; a page saved with them is read without them.

- **The header**: the collapse button, **Dating** with the apps you set up in a muted line, "Tinder · Facebook Dating", then the **⋮**. At the panel's narrowest the line is cut short.
- **Dashboards**, fixed: **Overview**, **Leads**, **Matches** and **Dates**, each with its count. Leads is every lead (over leads left out), Matches the leads with a chat, Dates the leads who said yes, dates that went well included. The address keeps the row as `?tab=`. Its ⋮ hides a row or drags the rows into a new order, which is kept; Overview stays first. It cannot be deleted, only moved up and down.
- **Leads**: Waiting on you, New, Liked, Matched, Chatting, Date set and Dated, each with its dot and count. On a list it narrows the list in place, keeping the other filters; on Overview it opens Leads narrowed. Clicking the picked one again lets go.
- **Right-click** in the page opens the "/" list where the click was.

### The ⋮

The design's tabbed menu took the place of the cog's settings window. Four tabs:

- **General** (`dating-menu.tsx`), from the top:
  - **Phone and profile**: a row for each paired phone, "Here, swiping Tinder, 42 of 150", "Away since 9:40", the app's screen that stopped it with a red dot, or "No phone paired". Clicking it opens the phone on the right. Then **My Tinder profile**, once Tinder is set up, which opens your own Tinder profile there and says when it was read. Date reads no other app's. Both close the ⋮.
  - **Apps**: a row for each app, "On" or "Paused until Mon 5 Jan", which drops **Pause** or **Resume** and **Delete** (`profiles.md`).
  - Cover photo (None, Sky, or a picture, which carries on behind the right panel's header) and Google Calendar. Under them **Add an app**, while there is one to add, and **Pause everything** or **Resume everything**, then **Lock blocks** at the foot, all starting at one edge. Locked, the page reads only at full strength and the server refuses a save.
- **You** and **Rules**: every Dating setting, as grouped rows. You is typed once; Rules has a set for each app (`settings.md`).
- **Widgets**: Overview's two rows and which widget sits in each spot.

Coming back from Google Calendar's screen opens the ⋮ at General and says how it went.

## Overview

When a screen stopped an app, the same red line as on the lists sits above the widgets, with **Resume** and what the app showed.

Overview's widgets sit straight on the dashboard, with no middle header and no right panel, in the shell's widget cards (`dating-overview.tsx`). Each widget's ⋮ has **Manage widgets**, which opens the left ⋮ at Widgets. An empty spot is clicked to put a widget there. Every widget counts all your apps together ("All apps together").

- **Today**: the day's swipes against the apps' limits added up, likes, matches, messages sent and dates suggested, with **Profiles**, which has the phone read the card on the app's screen without swiping, and **Chats**, which has the phone read the app's chat list. With two apps each asks which. With no phone paired, either one opens the Phone panel on Leads, where **Pair a phone** is.
- **AI spend**: a bar of what was spent this month against the one cap, then the figures, cost per match and cost per date, and with two apps what each spent, "Tinder $4.20 · Facebook Dating $2.80". From the 5th of the month a line says where it is heading, "At this pace the cap is reached on 19 Jan." (`ai/spend.md`).
- **Last 7 days**: swipes, likes and matches each day.
- **Openers**: the AI's first messages by kind and how many got an answer within three days, and which kind the AI now leans to.
- **What's working**: liked cards by band of 10 points, how many matched and how many dates went well. When the like line looks too low it says so, with **Change like line**, which opens the left ⋮ at that app's Rules.
- **After the move**: for each chat app, the leads moved, how many answered there, and dates. Under 10 moves it says "not enough yet". Date never places it by itself: put it in an empty spot from the ⋮'s Widgets tab.
- **Compare apps**: each app's month as a table, a column for each app and a row each for Likes, Matches out of 100 likes, Replied, Dates and Cost of a match. A number with too little behind it says "Not enough yet". When one app clearly does better, a line suggests moving hours, with **Change hours**, which opens the left ⋮ at that app's Rules. It says "Shows once you have two apps." until then.
- **Where chats end**, **Why cards get passed** and **Best hours to swipe**, since 24 Dec 2026. Date never places them by itself ("I place them"): put one in an empty spot, or swap it in from the ⋮'s Widgets tab. What each counts is in `ai/swiping-and-scoring.md`.

The first visit lands on Leads, not Overview. A layout starts with Today, AI spend and Compare apps on top, then Last 7 days, Openers and What's working.

## Middle: every lead and its status

Leads, Matches and Dates share one list in the shell's table (`lead-list.tsx`).

- **The header**, left to right: the button that brings back a shut left panel, the row's icon and name (or the app tabs, below), the "N selected" button while rows are ticked, the search box, **Select**, **Filter** and **Views**, then **Start swiping** (**Stop swiping** while the phone swipes, or while swiping is due to come back once the likes are) as the one dark button, then the button that brings back a shut right panel. In a narrow header its words drop and the icon stays. Overview has no header, so it has no Start. With no phone paired, Start swiping opens the Phone panel, where **Pair a phone** is. With Looking for empty it opens the left ⋮ at You, bringing the left panel into view first. With About me empty a small window asks, with **Fill it in** and **Start anyway** (`ai/how-the-ai-decides.md`).
- **The app tabs**: with two apps set up the header starts with **All**, then a tab per app, Tinder and Facebook Dating, each with how many leads it would show. They take the place of the row's icon and name, as the shell's rule has it for a middle header with tabs; the left Dashboards row says which list shows. A tab narrows the list and keeps the other filters. The open lead stays open while that app has it too, and otherwise the first row opens. A joined person counts once under All and once under each of their apps. In a list too narrow for them beside the search, such as a phone's, they are a row of their own under the header. One app set up shows no tabs, and Overview has no header, so none either.
- **The search**, "Search leads", finds names, last lines and every message. A row found by a message shows the line with the word, opening it goes to that message, and the app tabs count it.
- **The header's ⋮** has **Add a lead**, for somebody you met outside the dating apps (`chats/chat-apps.md`).
- **Filter** holds the status (or Waiting on you), who swiped (you or the AI), the lowest score, **Starred**, **Gone quiet** (no message either way for 7 days, over leads left out), **Chat app** (any of the six), **Show over** and **No samples**. Clear empties them. Save as view keeps them, with the app's tab.
- **Views** are your own named filter sets, kept by the shell's saved views, one set for the whole dashboard.
- **The rows fold under headings**: Waiting on you, then New, Liked, Passed, Matched, Chatting, Date set, Dated, and Over (while Show over is on), each with its count. A lead waiting on you shows under Waiting on you only. Click a heading to close it. This browser remembers which are closed, for each of Leads, Matches and Dates. Over is never remembered: it opens each time you ask for it, with Show over or the status Over. Sorting a column takes the headings away and shows one sorted list: the first click sorts, the second turns it round, and the third lets go and brings the headings back. Last change, which the headings already sort by, only turns round.
- **A row**: their first photo (the coloured letter when there is none, or once a passed card's photos were deleted after 30 days), name and age, **Sample** on a sample, a dot when something is unread, and the last line, the date's place, or what happened to the card. A last line of ours starts "You:", whether you or the AI wrote it. One read only off the app's chat list has nobody to name, so it says nothing. A date's row leads its grey line with the day while Needs is hidden, "Date Fri 7:00 PM · Bar Lucca". Then the status as a coloured pill, the **App** (on All only, with both names for a joined person), **Needs**, the score, who swiped and the last change. Columns drop away as the panel narrows, and the app and the status move under the name. The open row has the sliding bar.
- **Needs** says what the lead wants from you: "Review draft", "Reply yourself" in red when the AI flagged the chat, "Answer the AI", "Your call" in red for someone you matched or chatted with on your other app, "Date Wed 7:00 PM" for a date in the next week, "Date 3 Aug" for a later one, "How did it go?" once it was three hours ago, "Set the time" for a date with none, and "-" for nothing. Since 24 Dec 2026 also "Wants to move", "They asked you out", "Wants another day", "Send it anyway?", "Can't reach them" and "Is it Noor?" (`chats/chat-apps.md`, `chats/dates-and-calendar.md`).
- **A lead opens at once**: it is read while the pointer heads for its row, and that read is kept for half a minute.
- **Right-click** a row: **Mass select** ("Hide select" while on, and the row starts ticked), then **Later** on a lead that waits on you (**Bring back now** on one put off), then for a chat **Read the chat again** and **Move to** (or Back on Tinder, Back on Facebook Dating), then **Unmatch** in red, naming the app, after the shared confirm. For a joined person it acts on the chat that moved last. A sample has Mass select, Later and Move to only, since the other two reach a phone.
- **Mass select** shows tick boxes. The "N selected" menu offers **Send drafts** (`chats/chats-and-replies.md`) and **Unmatch dead chats** for the ticked chats. Move to is not among them, because each lead needs its own number and first message. Unmatch dead chats unmatches only the ticked chats with no message either way for 30 days, after a confirm, "Unmatch the dead chats among these 4?". Both take all of a joined person's chats. Ticked samples are left out. Cards are never swiped together, because Tinder swipes only the card on the phone's screen.
- **A red line across the top** for each app a screen stopped: the reason, "See what Tinder showed", and **Resume**. Out of likes adds when Date looks again by itself. On one app's tab only that app's shows.
- **No rows**: "No lead matches "x"." with **Clear filters**. A search that also finds leads who are over says "1 lead that is over matches." with **Show over**, under the other rows when there are any. Or "Every lead is over." with **Show over**. With no leads at all it says "No leads yet. Pair a phone to start, or add sample data to look around first." with **Pair a phone**, which opens the Phone panel, and **Add sample data**. With no app set up it says "No app yet. Date runs Tinder and Facebook Dating, one account of each." with **Add an app**.
- **Keys**: the up and down arrows move through the rows as shown and open each lead, and the list scrolls just enough to keep the open row in view. A click never moves the list. On a phone's width, clicking the lead that is already open shows it. **L** likes and **P** passes the open lead while it is not swiped yet and has no chat, and the Like and Pass buttons show their letter on a device with a pointer. Keys do nothing while you type in a box or on the left page, or on a sample.
- **Dates** has a month above the list, a month across the panel's width like Google Calendar (Tyler picked that on 21 Oct 2026). Each date with a time is written in its day, "7:00 PM Sofia", and clicking it opens that lead. A date whose time has passed is grey, and today's mark moves at midnight, without a reload. The month opens on the next date's month, or the latest date's when every date has passed. The handle between the month and the list drags, and the split is kept in this browser (Tyler, 21 Oct 2026: "make the bottom panel draggable").

## Right: the person, the chat below

- **The header is the person** (Tyler, 18 Nov 2026: "This needs to be in header"): their photo or letter, name and age, the app or apps they are on, when the card was read (and "sample"), and the status pill, then the **star**, the lead's **⋮** and the collapse button. In a narrow panel the pill gives way to the name and the muted line starts with the status, then the app, "Chatting, Facebook Dating", so a long app name is what gets cut and never the status. A time is the clock today, "Yesterday 9:16 AM", then "22 Oct 9:16 AM", with the year once it is not this year (`words.ts`). The left page's cover carries on behind it.
- **The tabs are a row under it** ("and the tabs to be subheader"): **Chat** first for a lead with a chat, then **Profile** and **AI analysis** ("AI" in a panel too narrow for the three), drawn as Settings → Styling → Dashboard tabs says. Chat opens first (Tyler, 20 Oct 2026: "chat tab first"). The tab picked stays while other leads open, and a lead with no chat shows Profile when Chat was picked. Chat is there from the first moment for a lead with one, blank until the chat is read.
- **The lead's ⋮**: the lead's Status, Score, Swiped by, Card read and Last change as grouped rows, with **Put off until** while it is, and **The date** to say or change how it went. Then **Later** on a lead that waits on you, **Wrong call** or **Right after all** on a card the AI's score decided (`ai/swiping-and-scoring.md`), Have the AI read the card again, Read the chat again from the phone, **Move to** or Back on Tinder, **Open in WhatsApp**, **Their time**, and **Unmatch** in red at its foot after a confirm, naming the app. A joined person's also has **Separate them**. A sample has no Read the chat again from the phone.
- **A lead that fails to open** says why, with **Try again**.
- **The footer**, on a card not swiped yet: its status, **Pass** and **Like**. On a sample it says "This is a sample. Nothing reaches a phone." and the two buttons do nothing. On a Second Look card: "Passed by the AI, score 64" and **Like**. A chat has no footer; its foot is the reply box.
- **There is no ×**: the right panel always shows a lead, the phone or My Tinder profile.
- **At the foot of the ⋮**, in red under Unmatch: **Block on WhatsApp** and **Forget this person** (`chats/chat-apps.md`).
- **A lead whose chat moved** has a switch above the chat for each app they are in, dating app and chat app, always in the same order.
- **A joined person** with a chat on both apps has the same switch above the chat, "Tinder" and "Facebook Dating". A lead opened from an app's tab opens on that app's chat; otherwise the chat that moved last shows, or the one a link names.

- **The Profile tab**: Before your date at the top once they said yes (their line, photos, when and where, their number and three lines from the chat, with Add to calendar or Set the time and place, and Write it again, `chats/dates-and-calendar.md`). Three hours after the date it asks "How did it go?", and after Went well it is "Your date". Clicking their number copies it. Then the photos with arrows, every line the app showed, the bio and the prompts. On Facebook Dating, under them: "You met Noor on Tinder: you chatted there." in a box when the same person was met on your other app, with **Same person** and **Not the same person** (`profiles.md`), then "Read from your chat, after you matched." on either app, "Liked you first, and wrote on your photo: …", "Facebook Dating's weekly surprise match", "Your like said: …" for the comment the AI sent with the like, "Liked from Second Look", the mutual friends and the groups you share, and the Instagram pictures, each opening full size. Then what they told you as small tags, from both chats of a joined person, and a change is saved in the chat it came from. Clicking a tag changes it (Enter saves, Escape leaves it as it was), its × deletes it, and **Add a fact** adds one. A long tag wraps onto a second line. Under them, who swiped the card and when ("Liked by the AI yesterday at 9:16 AM"), or a swipe on its way. A card not swiped yet says "Not swiped. Pass and Like are at the foot of this panel, or use the P and L keys." An old pass says "Photos deleted after 30 days."
- **The AI analysis tab**: the score "out of 100, you like at 70", the line being that app's own Like at setting, "checked twice" when Opus looked again, its three lines, flags and dealbreakers. For a chat it adds the counts each way, whether a date was suggested, warming up or cooling off with why, and the AI's question with an answer box or its flag with "Let the AI draft here again". The Chat tab shows the same question or flag above the reply box. A Facebook chat flagged as a scam also has **Report and unmatch**, after the shared confirm, and says when it was reported.
- **In the Chat tab** a photo, voice note, sticker, video or GIF shows as "Sent a photo" and the like, in italics with a picture mark.
- **The Chat tab**: a line for each day, such as "Sun, 18 Oct". Theirs sit on the left in grey with the time under them, ours on the right in black with "You · 9:16 AM" or "AI · 9:16 AM", newest at the bottom, with what is still sending, unsure or not sent. A long link wraps inside its message. The chat opens at its newest message and follows new ones only from the bottom; while you read older ones it stays put, and **New message** goes down. Your own Send always goes down. A chat with nothing in it says "No messages yet." with **Read the chat again**. A chat the AI read as over says so with Not over; one moved to text the old way says so with Back on Tinder and Move to. What waits on you is a card at the bottom of the chat, such as "Wants to move" with **Move to** and **Stay on Tinder**.
- **The foot of the Chat tab**, pinned while the chat scrolls, white boxes on a light grey band:
  - **The AI's draft**: "AI draft · 1 of 3" with **Next** to step through the three, **Use this** to put it in your box (with **Undo** after it when the box held your own words, which brings them back), and **Dismiss**. Under them **Shorter**, **Funnier** and **Warmer** write the one showing again. A draft that names a day says it waits for your Send. Dismiss drops the draft and its choices, and the AI writes no new one for the same message, so it cannot come straight back; a new message from them moves it on (`draft_dismissed_for`, migration 0106). **Undo** brings it back (`chats/chats-and-replies.md`). With automate on, the time it goes out by itself, and "switch automate off in Rules", where Rules opens the left ⋮ at that tab.
  - **Your box**, "Write your own reply", three lines tall to start (Tyler: "the chat field needs to be 3 row"), with **Draft** (three new drafts), **Tidy** (your words in your voice, with Undo tidy), **Note** (the note to the AI about this chat, which saves as it is typed) and **Send from phone**, which Cmd+Enter (Ctrl+Enter on Windows) also does from the box. The next lead waiting on you opens after it, ready to type. In a panel at its narrowest the button's key mark drops. Words typed but not sent stay with their chat while you look at other leads, until you send or clear them or close the browser tab. With nothing typed, Send and Tidy put the cursor in the box. On a sample the box says "This is a sample. Nothing reaches a phone.", Draft and Tidy do nothing, and Send only opens the next waiting lead.
  - **AI drafts replies here**, the chat's own switch, and how many drafts are ready (`chats/chats-and-replies.md`).

The dashboard reads everything again every 4 seconds while the phone or the AI is busy, and every 15 otherwise. While its browser tab is hidden it asks nothing, and it reads at once when the tab shows again (`use-visible-polling.ts`); the Phone panel's picture of the screen does the same.

## The phone and My Tinder profile

Tyler, 20 Oct 2026: "We dont need 4 seperate pages. Condense them all into the 3 col dashboard". The Phone, Calendar, Stats and My profile screens are gone, with their links under Dating in the left menu (`drizzle/0107_date_one_dashboard_menu.sql`).

- **The phone**, `?open=phone`, opens on the right from the left ⋮ (`phone-panel.tsx`), in the shell's record frame: the phone's name and where it is in the header, or "2 phones", and a **⋮** with a tab for each phone, holding **Screen window**, **Picture of the screen**, **New code**, **Buttons you showed Date** (each with **Forget**) and **Unpair** in red. Its cards:
  - **A card for each phone**: its details, with the version and "in front" of each app that runs on it, the stop and **Resume** for an app its own screen stopped, the "Date is in control" switch, and Facebook Dating's break when Facebook runs on it. When a button could not be found, the picture to click it on (`tinder/stop-screens-and-limits.md`).
  - **No phone yet**: each app without a phone, with **Pair a phone** and, for every phone already paired, **Use Pixel 8a**.
  - **Swiping**, one for each app with a phone: running since when and who started it, or why it stopped; swipes today and this hour and messages this hour against its limits; what the app's own distance and ages were set to; what the phone is doing now and the last problem. On Facebook Dating, its pace. Likes today against Likes a day, once you set one.
  - **Stops this week**, one for each app with a phone: every stop of the last 7 days (`tinder/stop-screens-and-limits.md`).
  - **AI**: the month's spend against the one cap, and how many of your swipes the score learns from. Both cover every app.
  - **What the phone did**: its jobs, then each single step, with pictures. Each list shows the newest five and any that failed, with **Show all**.
  - **Sample data**: add it, or once it is there **Reset sample data** and remove it, which both ask first. All three work on every app.
  - **When it could not be read**: "The phone's page could not be loaded." with **Try again**. Once it has shown, a failed look says so once, until a look works again.
- **My Tinder profile**, `?open=me`, opens on the right from the left ⋮ (`my-profile-panel.tsx`): your own Tinder profile as the phone last read it, with **Read it again** and **Review again** in its ⋮; the AI's suggested photo order, bio and prompt answers, each with Before, After and Apply; and the first-photo test. A click on any of its photos opens it full size. See `your-profile.md`.
- **Coming back** to the dashboard reopens the phone or My Tinder profile too, if either was open. Opened from Overview, either goes to Leads, which has a right panel.

## Photos full size

A click on a card's photo, or on one of your own, opens it full size with next and previous, the left and right keys and "2 of 5" (`picture-dialog.tsx`). It stops at both ends. The phone's screenshots use the same window, one at a time. The arrow keys never move the list behind it.

## Times

Every time on screen reads 7:00 PM, the swiping and quiet hours included (`hourWords` in `src/lib/dating/phone-clock.ts`). Hours are still saved as 0 to 23, and a reason saved before 24 Dec 2026 keeps its old words.

## Sample data

Add sample data, in the phone's panel or on an empty list, adds samples to every app set up. Tinder gets 13 cards and 9 chats: one with a draft waiting and two more to pick from, one flagged, one at five messages each way, a new match with the AI's first message waiting, a date she said yes to with its time, place, number and brief, warming up as it went, Nina, whose date was last night, so she asks how it went, and a chat the AI read as over. Some carry facts. Maya asks to go on in WhatsApp, so she says "Wants to move". Once a chat app is set up, Sofia's chat has moved there, and a new number, "~Noor", waits as "Is it Noor?". Set the app up first, then add or reset the samples. The pictures are simple drawings in `public/sample/dating/`, not photos of anybody. Samples are marked as samples, with **Sample** beside the name in the list, and the AI never reads one. A sample's reply box and its footer say "This is a sample. Nothing reaches a phone." in grey, and the buttons that would reach a phone or the AI do nothing: Like, Pass, Send from phone, Draft, Shorter, Funnier, Warmer, Tidy, Write it again, the answer to the AI's question, and the L and P keys. The menu rows that only reach a phone are not offered on one (Read the chat again, Unmatch on a right-click). Until 23 Dec 2026 each of those answered with a red error. Facts, the note, Later, the star, how a date went and the AI drafts here switch do save on a sample, because they reach neither the phone nor the AI. **Reset sample data** puts the samples back as new, so tags and notes added to one are lost. Remove sample data deletes only samples.

Facebook Dating beside Tinder gets 7 people, so the list never shows Tinder's thirteen twice. Five are its own: Mila, who liked you first with "Okay but which bakery is the best one?"; Lena, a near miss on Second Look, so she waits on you; Tess, Facebook's weekly surprise match with a first message waiting; Rosa, who asked to FaceTime, with 2 mutual friends, a shared group and an Instagram picture; and Vera, a scam with Report and unmatch. Two you met on Tinder too. **Noor** you chatted with there, so she is Your call. **Ruth** has a chat on both apps, so **Same person** on her shows the switch between two chats. Facebook Dating on its own gets Tinder's thirteen as well.
