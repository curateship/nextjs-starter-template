# Profiles

One member can run several dating profiles. A profile is one dating app's account, a Tinder login, a Facebook Dating login or a Hinge login, with its own phone, settings, leads, chats, AI drafts, Google Calendar and AI spend. The Dating dashboard shows one profile at a time.

Tyler asked for it on 20 Oct 2026: "We need to build a profile dashboard so that users can run multiple profiles". His answers the same day, which outrank the code:

- **A profile is one app account.** He asked "One account one phone means one phone can run one of tinder and one of hinge?" and picked that: one phone carries at most one profile of each app. Facebook Dating joined on 22 Oct 2026 (`facebook/facebook-dating.md`). Hinge is not built yet (`../tasks/features/04-phone-tinder-and-hinge.md`), so New profile makes Tinder and Facebook Dating profiles.
- **Inside the Dating dashboard**, not a dashboard of its own: the left panel's header names the open profile, its ⋮ switches, and a Profiles block on the left page lists them.
- **Everything per profile**: About you, who you're looking for, swiping, replies, limits, the AI spend cap and Google Calendar.
- **New profile**: a name and the app, then a pair code, starting with a copy of the open profile's settings.
- **Today's data became the first profile.**
- **Only its owner** sees and runs a profile.
- **Two profiles on one phone keep their own swiping hours**, and hours that overlap are refused.
- **Pause and Delete.** Pause stops swiping, replies and AI spend until Resume. Delete, after a confirm, removes the profile with its leads and chats and frees the phone.
- **No limit** on how many.

## On the dashboard

- **The title** of the left panel is the open profile's first photo (or its letter), its name, and its app and phone. At the panel's narrowest the photo or letter goes, so the name has room. Switching is the **Open profile** row in the ⋮'s General tab, which lists every profile with its app and phone (Tyler, 18 Nov 2026: "move the profile swicher inside the 3 dotted dropdown").
- **The Profiles block** on the left page lists every profile: its name, its app, Paused, and how many leads wait on the member there. The open one is picked; clicking another switches. **New profile** is under the rows.
- **The middle header has a tab per app** once the member's profiles are on two apps (Tyler, 23 Dec 2026: "Add tabs here to seperate dating platforms", then "One tab per app"). A tab opens that app's profile; with two on one app, the one opened last on that app in this browser. `dating-dashboard.md` has the rest.
- **Switching does not reload the page** (Tyler, 23 Dec 2026: "Whenever I click on a profile, the whole page reloads"). Until then it loaded the whole page again, the way the shell's site switcher does. Now the dashboard being left stays on screen as it is while the other profile's leads, left page and saved views are read and waited for, and then the other dashboard takes its place in one step, so nothing of the last profile stays and nothing blinks (`src/components/dating/profile-switch.ts`). Deleting the open profile, and New profile's last step, swap the same way.
- **Each profile remembers its own place**: the place key is `date-dating-place:<profile id>`. A switch arrives at the bare address, so the profile goes back to its own last section, filters and open lead, or to Leads and its first lead.
- **The pick is kept on the server** (`date_account_picks`), so every device opens the same profile, and every server function acts on it. A switch made on another device or tab swaps this one over on its next read, because its buttons would otherwise act on a profile it is not showing.
- **A paused profile** says "Paused. Nothing runs until Resume." in the Phone block on the left page, with **Resume**.

## New profile

From **New profile** in the ⋮'s General tab or under the Profiles block's rows. A window asks for the name and the app: Tinder, Hinge (shown as coming, and can't be picked) or Facebook Dating. **Create profile** makes it with a copy of the open profile's settings, never its Google Calendar, which each profile connects for itself. A Facebook Dating profile starts at Facebook's pace instead, at most 50 swipes a day and 20 an hour. The same window then shows the pair code and the four steps on the phone. **Done** opens the new profile.

A profile with no phone yet works like the dashboard before pairing: no phone, **Pair one** on its line, and sample data to look at. Its Phone panel also lists the member's phones already paired for another profile with **Use this phone**, so a Facebook profile can run on the Tinder phone without a new code.

## The settings ⋮

The ⋮ in the left panel's header holds the open profile's settings (`settings.md`). Its General tab holds the **Name**, which saves like every other setting there, then **Pause profile** (or **Resume profile**) and **Delete profile** in red.

**Delete** closes the ⋮ and asks in the shared confirm, naming how many leads and chats go and the phone that is unpaired. It removes, through the database's cascade, the profile's cards, chats and messages, walks, own profile, settings and Google Calendar link, then its saved views and the pictures no other profile of the member's still shows. A picture that can't be removed is logged, never undoing the delete. Its phone's record is deleted too, unless another profile still runs on it, so the phone can be paired for a new profile. The next load opens the member's first profile, or a new "Tinder" profile when it was the last.

## Pause

- **Pause** stops the profile's loop, calls off its walks waiting on the phone, and the background pass skips the profile: no swipes, no automate sends, no AI calls. Another profile on the same phone carries on.
- **On Facebook Dating, Pause also turns on Dating's own break** so nobody sees the profile while Date isn't answering, and Resume turns it off (Tyler, 22 Oct 2026: "Yes, both ways"). The phone reads the switch back; the Phone panel says what it read, and says so when it could not set it.
- **Walks are refused** while paused, from the dashboard or the AI, with "This profile is paused. Resume it in the Dating settings first." Start says the same.
- **The AI is refused** while paused, clicked by hand too: Regenerate, Show 3, Tidy, Read again, Review and Ask Date say the same sentence and spend nothing. Every Dating AI call asks `aiSpendStopped` (`src/server/dating/spend.ts`) first, which checks Pause before the spend cap.
- **Resume** starts nothing by itself. Start, or the profile's swiping schedule, starts swiping again.

## Two profiles on one phone

The phone runs one app at a time, so saving swiping hours that share an hour with another profile on the same phone is refused, for example "Tinder (Tyler) swipes on this phone from 19:00 to 22:00. Pick hours that don't overlap it." (`hourWindowsOverlap` in `src/lib/dating/settings.ts`). **Use this phone** refuses the same way. A profile with no schedule only swipes when Start is pressed, and Start is refused while another profile on the phone is swiping: "Facebook Dating (Facebook) is swiping on Pixel 8a now. Stop it first; the phone runs one app at a time."

Each profile has its own loop (part 2 of `../tasks/facebook/01-facebook-dating.md`, built 22 Oct 2026): running or not, the schedule's day, when a limit allows it again, the app's distance and ages owed, and a stop screen are the profile's, not the phone's. A stop screen on Facebook leaves the Tinder profile on the same phone running, and Resume clears only its own profile. The limits count each profile's own swipes and messages. The phone still runs one walk at a time, for either profile.

## How it is kept

- **`date_accounts`** is a profile: its member, site, app, name, phone and `paused_at`, and its loop's state, moved there from `date_phones` by `drizzle/0112_date_loop_per_profile.sql` (those columns are still on `date_phones`, unread). Facebook Dating's break, as last read back, is `app_break` (`drizzle/0123_date_app_break.sql`). A unique index allows one profile per app per phone. It is called an account in the code because `date_profiles` already means a card; on screen it is always "profile".
- **Every record carries `account_id`**: cards (`date_profiles`), chats (`date_matches`, and their messages through them), walks, and the own profile, which is now one per profile instead of one per phone. Deleting a profile cascades to all of them.
- **Settings and the Google Calendar** are keyed by `account_id`. Their member and site columns stay; only the primary key moved.
- **A pair code** names the profile it was made for, and pairing sets that profile's phone.
- **AI spend** is the shell's usage meter, whose rows have no column of Date's own, so each call writes `accountId` into the row's `metadata`, and the cap and the costs read it back (`ai/spend.md`).
- **The move**, `drizzle/0108_date_profiles.sql`, made one profile per phone, named after the name on that phone's own profile or "Tinder", and one for a member with Dating records and no phone. Records with no phone (the samples) went to the member's first profile. Settings were copied to each profile of their member, which only matters for a member who had two phones. A Google Calendar stayed with the first profile only, because a copy would share one Google sign-in and disconnecting either profile would cancel it for both. This month's AI calls were tied to the profile whose card, chat or phone they were about, else the first.
- **The code** is `src/server/dating/accounts.ts` (listing, picking, New, Pause, Delete and the Profiles block's counts), `src/lib/api/dating/profiles.ts` (the server functions) and `src/components/dating/profiles.tsx` (the header's title, the Open profile choices and New profile), with the Profiles block in `dating-blocks.tsx`.
