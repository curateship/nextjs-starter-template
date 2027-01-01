# The member's apps

One member has one Dating dashboard, and every dating app they use is in it. An app is one account: a Tinder login or a Facebook Dating login, with its own phone, rules, cards, chats and swipe loop. Everything else is the member's, once: the list of leads, what is typed under You, the AI spend cap, Google Calendar, the left page and the saved views.

The file keeps its old name. Until 23 Dec 2026 an app was one of several "profiles" the member switched between, and the dashboard showed one profile at a time.

## Tyler's decisions of 23 Dec 2026

They outrank the code. He said: "a big problem with this app is that there's not a clear either a full seperation or a clear unification of all the dating apps. Its like half half. We'd need to esttablished a clear direction". He picked unification, then:

- **"You once, Rules per app"**: who he is and who he looks for is typed once. How each app swipes and replies is its own.
- **"One account per app"**: one Tinder, one Facebook Dating. A second account on an app he already had was deleted in the change ("Delete it in the change").
- **"One row after you confirm"**: the same person on two apps becomes one lead only when he says so.
- **"A small menu to pick"**: a button that works one app, such as **Start swiping**, asks which when there are two.
- **"One cap for everything"**: one monthly AI cap over every app.
- **"It becomes an Apps block"**: the Profiles block's place on the left page. It ended on 24 Dec 2026: "Remove the apps block and its codes". Its Pause and Delete moved to the left ⋮, which he picked.
- **"All apps together"**: Overview counts every app.
- **"A fresh page"**: one left page, started again.
- **""Dating" and the apps"**: what the left header says.
- **"Each app, and everything"**: Pause is on each app's row, and there is a Pause everything.

What still stands from 20 and 22 Oct 2026: only its owner sees and runs any of it; one phone can run Tinder and Facebook Dating, in swiping hours that do not overlap; Pause and Delete; Facebook's break goes on with a pause. What ended on 23 Dec 2026: several profiles of one app, a name for each, "Everything per profile", the Open profile switch, New profile, and "No limit" on how many.

Hinge is not built (`../tasks/features/04-phone-tinder-and-hinge.md`), so it is not offered.

## The apps in the ⋮

**Dating apps**, a toggle in the Settings tab of the left ⋮, has a row for each dating app. The chat apps have a toggle of their own under it (`chats/chat-apps.md`).

- **A row** says "On", "Paused", or "Paused until Jan 5".
- **Clicking a row** opens that app in the same box: **Pause**, its rules, and **Delete Tinder** in red at the foot (`settings.md`). A chat app has no Delete.
- **Add an app** is the last row, while there is an app not set up yet.
- **The app's tab** in the middle header is what narrows the list to it (`dating-dashboard.md`).

A member with no app yet sees **Add an app** in the list and in the ⋮.

## Add an app

It asks which app, offering only the ones not set up. A click sets it up and shows the pair code with its steps, in the same box. You can go back and pair later under Phone and profile.

- **You carries over by itself**, because it is typed once.
- **Its rules start as a copy** of the app added first. Facebook Dating starts at its own pace, first or second: at most 50 swipes a day and 20 an hour. Tinder added after it copies that pace, until you raise it in its own settings.
- **A second account is refused**, by a unique index in the database as well as in words: "Tinder is set up already. Date runs one account per app." Two clicks at once make one app.
- **A phone already paired** can run the new app too: **Pair a phone** under Phone and profile offers **Use Pixel 8a**, with no new code.

## Pause

- **Pause asks until when**, for an app and for everything: **Pause until I click Resume**, **Until tomorrow**, **For a week**, or a day picked on a calendar. At 12:00 AM on that day on the phone's clock the pause ends by itself, the way Resume ends it, so Facebook Dating's break goes off with it and nothing starts swiping. The app's row in the ⋮ says "Paused until Jan 5" (`drizzle/0162_date_pause_until.sql`, `endDuePauses` in `src/server/dating/accounts.ts`).
- **Pause on an app's row** stops that app's loop and calls off its walks waiting on the phone. The background pass skips it: no swipes, no automatic sends, no AI calls. The other app carries on.
- **Pause everything**, in the same Settings tab, stops them all. It is a switch of its own beside each app's, so **Resume everything** leaves an app that was paused by itself still paused, and Resume on one app does not get round Pause everything.
- **While everything is paused** each app's row says "Paused", and the Pause everything row says the day it ends when there is one, with **Resume everything** inside it.
- **On Facebook Dating a pause also turns on Dating's own break**, so nobody sees you there while Date isn't answering, and Resume turns it off (Tyler, 22 Oct 2026: "Yes, both ways"). The phone reads the switch back, and the phone's Details say what it read.
- **A walk or an AI call asked for while paused is refused**, clicked by hand too: "Tinder is paused. Click Resume on its row in the Dating settings first." or "Everything is paused. Click Resume everything in the Dating settings first." Ask Date is about every app, so only Pause everything stops it.
- **Resume starts nothing.** Start swiping does, or the app's swiping schedule.

## Chat apps are not dating apps

WhatsApp, Zalo, Viber, Text, Instagram and Telegram are set up under Chat apps in Settings (`chats/chat-apps.md`), and are listed apart everywhere. Nobody swipes there.

- **Pausing or stopping Tinder** leaves the leads who moved running in their chat app. **Pause everything** stops them too.
- **Unmatching**, by either side, ends only the dating app's chat. A lead with a live chat elsewhere is not Over.
- **Deleting Tinder keeps the leads who moved**, their photos and what they said there. The confirm says how many stay. Their card and chat then belong to the chat app's row, and `from_app` remembers "tinder".
- **A chat app is never deleted**, only paused.

## Delete

**Delete Tinder**, in that app's view, asks first, naming how many leads and chats go and the phone that is unpaired. It removes the app's cards, chats, messages, walks, rules and own profile, and the pictures nothing else of yours still shows. Its phone is forgotten, unless another app runs on it, so it can be paired again. A person joined across two apps keeps the other app's half. You, the cap, Google Calendar, the left page and saved views stay.

## The same person on two apps

Date notices when a card's name and first photo match somebody on your other app, and only asks.

- **On their Profile tab**: "You met Noor on Tinder: you chatted there." with **Same person** and **Not the same person**.
- **Same person** makes them one lead: one row, both app names, and a switch in the Chat tab between the two chats. What they told you in either chat shows together, and the AI knows both when it drafts.
- **Not the same person** drops the mark, and the pass it had forced; the AI's score decides the card again.
- **Split into two leads**, in the lead's ⋮, undoes a join. The two rows and the question come back.

## Two apps on one phone

The phone runs one app at a time, so saving swiping hours that share an hour with either window of the other app on that phone is refused: "Tinder swipes on this phone from 7:00 PM to 10:00 PM. Pick hours that don't overlap it." **Use Pixel 8a** refuses the same way. **Start swiping** is refused while the other app swipes: "Facebook Dating is swiping on Pixel 8a now. Stop it first; the phone runs one app at a time."

Each app has its own loop: running or not, the schedule's day, when a limit allows it again, its distance and ages owed, and a stop screen. A stop screen on Facebook leaves Tinder running, and Resume clears only its own app. The limits count each app's own swipes, likes and messages. While one app swipes, the other's chats wait to be read until it ends.

## How it is kept

- **`date_accounts`** is an app set up: its member, site, app, phone, `paused_at` and loop. `ux_date_accounts_member_app` allows one per app for a member on a site (`drizzle/0152_date_one_account_per_app.sql`). Its `name` column stays and is not shown.
- **Every record of an app carries `account_id`**: cards (`date_profiles`), chats (`date_matches`), walks, rules (`date_settings`) and the own profile. Deleting the app cascades to them.
- **`date_members`** is the member on a site: You and the cap, and when Pause everything was clicked. `date_member_pages` is the left page. `date_google_calendars` and saved views (`dating:<site id>`) are the member's too (`drizzle/0153_date_one_dashboard.sql`).
- **`date_same_people`** is what the member answered about two cards, the same or not. `seen_on_profile_id` on a card is the card it was noticed against (`drizzle/0154_date_same_people.sql`).
- **The move** kept each member's oldest account per app and deleted any newer one with everything in it. You and the cap came from the oldest account overall. This month's AI spend was marked with its site and app first, so a deleted account's spend still counts against the cap. A saved view gained its app as its tab. Left pages written per profile were dropped.
- **Nothing is "open" on the server.** Every server function works out the member from the sign-in and their site, then proves the app, card, chat or phone it was given is theirs (`src/server/dating/members.ts`, `accounts.ts`, `owned.ts`). Somebody else's is refused in the same words as one that was deleted. `src/server/dating/ownership.test.ts` calls every one of them as another member and as the same member on another site, and fails when a new one is not on its list.
- **The code** is `src/server/dating/accounts.ts` and `same-people.ts`, `src/lib/api/dating/apps.ts`, and `src/components/dating/apps-menu.tsx` for the ⋮'s rows.
