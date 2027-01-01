# Bans

A ban now leaves a lasting mark on the phone, SIM, proxy and browser profile
it happened on, and Promo keeps new accounts away from places an app has
flagged. One button cleans up after a ban, the Anti Detect dashboard's Bans lists every
ban, and accounts in trouble slow down before they are lost. The task is
`workspace/tasks/Bans/01-ban-features.md`.

## Tyler's numbers (2 and 3 Nov 2026)

- **A phone is kept off an app after 2 bans of that app on it.** The first
  ban only warns.
- **2 bans of one app within 24 hours pause every account on that app.**
- **Instagram and TikTok warm up for 7 days.**
- **A shadowbanned account posts at half pace** until it reads clear.
- **Cleaning up after a ban is one button, never automatic,** so an appeal can
  come first.
- **The appeal reminder comes after 7 days** with no answer.
- **The weekly look opens the banned app once a week** and only reads the
  screen.
- **Retire reasons are banned, sold, given up and other.**
- **Throwaway first:** an important account follows only after a
  throwaway's post there stayed up 24 hours.
- **Slow restart:** half pace for 7 days after "Let it run again".
- **Neighbours go easy:** every account on the same phone, proxy, SIM or
  email goes at half pace for 2 days.
- **A banned proxy is refused for that app.**
- **A banned SIM is refused for that app** (26 Nov 2026: "It should
  refuse"). It only warned before, because a new SIM takes a trip to the
  shop.
- **A browser profile that held a banned account is refused for that app**
  after one ban (26 Nov 2026, Tyler's pick: refuse new YouTube channels on that
  profile).
- **At risk** counts shadowbanned, hidden reach, a "confirm it's you" or
  locked screen in the last 7 days, and a neighbour banned in the last 2
  days.
- **New ban wording stops the account and asks.**
- **An account's source** is made or bought, the seller and the price.
- **A suspended Reddit reading counts as a ban everywhere.**

"Half pace" means half of every hourly and daily limit in the ⋮ of Projects,
under Behaviour, never under one, and half as many automatic actions a day. It
never queues a post: nothing posts without a person pressing Post.

On screen the word "burned" is never used. A phone reads "Banned on:
Instagram twice".

## Which bans count

- **Suspended, restricted and a suspended Reddit reading count.** They mark
  the phone, the proxy and the SIM, and they count toward the brake.
- **A mailbox marked disabled is recorded but not counted** as the kind
  "Mailbox disabled" ([Emails](account-emails.md#the-mailbox-itself-shut)).
  It stops the account like a ban screen, and the weekly look skips it.
- **Locked and "confirm it's you" screens are recorded but not counted.**
  They show in the Anti Detect dashboard's Bans with "· not counted" after their kind, in grey, and make the
  account At risk for 7 days once it runs again. The ban's right panel says
  "Kept on record. It does not count toward pausing every account on this
  app, or keeping the phone off it."
- **This is Tyler's open question.** The default holds until he answers;
  changing it is one list, `COUNTED_BAN_KINDS` in `src/lib/bans/options.ts`.
- **A ban that was let run again still counts,** because the app still saw it.
- **Accounts are counted, not bans.** One account let run again and banned
  again is still one account lost: it never makes a phone read "twice" or
  puts the brake on by itself.

## The ban record

- **One row per ban, written the first time an account is stopped.** A
  phone's ban screen, X's and LinkedIn's lock pages, Reddit's and Medium's
  own suspended pages in a browser, a suspended Reddit reading, and an
  unknown screen a person called a ban each write one.
- **The same stop never writes twice.** While an account's newest ban has not
  been let run again or cleaned up, a second report of the same screen
  changes nothing, so one screen never counts twice toward a phone or the
  brake.
- **Where it ran is copied at that moment:** the phone, the browser profile,
  the proxy (a Wi-Fi phone's or the profile's), the SIM's number and carrier,
  the email and its address ([Emails](account-emails.md)), and the project.
  The proxy's quality then is kept too: its grade, kind, fraud score, network
  and failing checks, shown in the ban's Details, on a tab named Proxy when there are more than two lines
  ([A proxy's quality](browser/proxy-quality.md)).
  A later move, a new proxy, a new SIM or a new email never changes what the
  ban was on.
- **It also keeps** the screen's words, the account's age on its network,
  its posts, comments and replies in the 7 days before, and the picture.

## On the phone (parts 1 to 5)

- **Banned on.** The phone's right panel, and
  its row in the Anti Detect dashboard's Phones say "Banned on: Instagram twice, TikTok
  once". Nothing shows when there are none. A wipe never clears it, because
  a wipe doesn't clear the app's mark.
- **A History line.** Each ban writes a Banned line in the phone's History.
- **Accounts card.** The phone's History tab starts with every account it
  has held: handle, app, from and to, and how it left (moved, banned or
  retired). Each opens the account on the Projects dashboard's Accounts.
  Older phones start with the account on them now; older moves are only the
  free-text lines below. Promo never deletes an account, so "deleted" is
  never a way to leave.
- **Kept off an app.** After one counted ban of an app, the phone pickers say
  "banned on Instagram once" beside the phone and saving goes through. After
  two, the phone is refused for that app: "This phone lost two Instagram
  accounts. Use another phone for Instagram." It stays open to other apps.
  The server refuses it too, from every screen that sets where an account
  runs and from a move to a phone.
- **A banned proxy is refused.** A Wi-Fi phone or a browser profile whose
  proxy was in a counted ban of an app takes no new account of that app
  until it is on a different proxy. The words name the proxy and where to
  pick another. A proxy ticked "Stays the same" also carries the bans of its
  address under an earlier row, so deleting and pasting it again keeps the
  ban.
- **A banned SIM is refused.** A SIM phone whose number was in a counted ban
  of an app takes no new account of that app until it has another SIM: "This
  SIM was used by a banned Instagram account. Put another SIM in the phone
  and type its number on the phone's Settings tab before it takes an
  Instagram account." The phone pickers still list it, with "its SIM was in
  an Instagram ban" beside it. It stays open to other apps, and an empty SIM
  number never matches.
- **So a SIM phone is kept off after one ban.** The phone's own SIM was in the
  ban, so the phone refuses that app until the SIM is changed, even though
  the phone's own count only warns after one.
- **A banned browser profile is refused.** A browser profile that held an
  account lost to a counted ban of an app takes no new account of that app:
  "This browser profile held a banned YouTube account. Use another browser
  profile for YouTube." Clean up still keeps the profile, and it stays open to
  other apps. The refusal shows when saving where an account runs; the
  profile pickers do not mark it in advance.
- **Finding usable phones.** The "Banned on" filter in the Anti Detect dashboard's Phones lives
  in the address as `?banned=instagram`, and the back button undoes it. The
  Map draws a ban mark on each slot with a ban, naming the apps on hover.
- **The proxy.** A proxy that was in a counted ban says "Banned on Instagram." in
  its panel on the Anti Detect dashboard's Proxies. Its row in the list shows
  the same words only while the list is too narrow for the Grade column.

## At a ban (parts 6 to 11)

- **Clean up** is on the ban card of the account's right panel, and in
  the ban in the Anti Detect dashboard's Bans. It asks once in the card, then
  retires the account as Banned, takes it off its phone or browser profile,
  closes its row on the phone as banned, and queues the phone's wipe. A
  browser profile's saved sign-in is forgotten instead, and the profile
  stays; when other accounts still sign in to that profile, nothing is
  forgotten, because forgetting clears every sign-in in it. An iPhone still needs the iCloud check first: the card says so and
  links to the phone, and nothing changes until it has been read signed out.
  A phone that still holds another app's account is cleaned up all the same,
  and its wipe waits, with the reason.
- **Every browser catches its own ban page.** Reddit and Medium in a browser
  now read the page for the account's own suspended or locked lines, the
  same words the rack uses, and stop the account like X and LinkedIn do.
  YouTube, in a browser or on a phone, stops on a strike, a terminated
  channel, a disabled account or Google's "verify it's you"
  ([YouTube](youtube/youtube-module.md#ban-screens)).
  Posts, comments, stories and questions on the page never count. The
  stop survives the next run; only "Let it run again" clears it. Lines about
  somebody else ("This account has been suspended" on another person's
  profile) never count.
- **A suspended Reddit reading stops the account.** The daily reading from
  outside sets the stop with "Reddit reads this account as suspended", drops
  its waiting jobs, records a ban of the kind "read as suspended", and rings
  once. A later clear reading doesn't restart it.
- **New ban wording.** After every app action the rack also looks for
  "suspended", "banned", "disabled", "locked", "violat" or "restricted" in a
  short line spoken to the account ("your account..."), on a short screen
  that matched nothing it knows. A line with "no" or "not" just before the
  ban word ("You have no violations") is the app saying all is well. That stops the account, keeps the picture,
  and asks: the bell says "Promo doesn't know this screen. Is it a ban?" and
  Waiting on you, on the Anti Detect dashboard's Overview, shows the screen
  with **It's a ban** and **Not a ban**.
  The answer applies to every account that same screen stopped, not only
  the last one asked about. "It's a ban" records the ban and teaches the rack the line, which it
  fetches with its next action, so the next copy is a normal ban. "Not a
  ban" lets the account run again at full pace and teaches the rack the line
  is harmless, so the same screen never stops it twice. A question ("Account
  suspended after one comment?") or a line about someone else never asks.
- **A ban email stops the account too.** Mail from a network saying an
  account was suspended or banned, found by the [mailbox read](mailbox-inbox.md),
  stops the accounts of that network on that email, or only the one it names.
  Waiting on you asks "Reddit emailed sam@gmail.com. Is it a ban?" with the
  email's words (Tyler, 22 Dec 2026: "Ask first"), and Read the email opens
  the mailbox's inbox. It's a ban writes a counted
  ban with the email, proxy and profile copied. Not a ban lets it run at full
  pace, and the same words never stop it again. Mail over 7 days old, or older
  than the last Let it run again, is ignored. The rack is never taught these
  lines, because they come from an email and not a screen.
- **The ban picture is kept.** The last step picture of the action that found
  the ban is copied to a key of its own, still encrypted, and the step
  pictures' tidy-up never deletes it. The ban card and the Anti Detect dashboard's Bans
  show it; a click shows it full size.
- **The brake.** A second counted ban of one app inside 24 hours pauses every
  account on that app, on phones and in browsers. The bell says "Two
  Instagram bans in a day. Every Instagram account is paused." Their jobs
  wait and are not failed, like a held phone's, and Post says why. Other
  apps keep running. Release is in Waiting on you, on the Anti Detect
  dashboard's Overview, and in the ⋮ of Anti Detect,
  under Phones; nothing restarts by itself. The brake is its own record, never an
  account's pause, so Release never resumes an account a person paused.

## Records and dashboards (parts 12 to 18)

- **Bans** is a section of [the Anti Detect
  dashboard](anti-detect-dashboard.md) (`/admin/anti-detect?section=bans`;
  the old `/admin/bans` is gone, [Old addresses](old-addresses.md)). Columns: the account, when, the app, the kind, the
  phone or profile, the proxy or SIM carrier, how old the account was, its
  posts in the week before, the seller, the appeal, and what happened since
  (stopped, let run again, cleaned up, looks back). Filters by app, kind,
  phone, proxy, seller and date are in its Filter and the address, and the
  project comes from the dashboard's Projects block. On a phone the line under
  a name wraps, so its date always reads in full. Each row opens the ban
  on the right: the picture, the screen's words, the appeal, Let it run
  again and Clean up, and the phone's last 20 actions before the ban. An
  empty list says "No account has been banned yet".
- **The brake, the screens Promo asks about and the sellers** were cards
  above the list until 12 Nov 2026. They are Overview's Waiting on you and
  Bans in 30 days now (Tyler: "Overview widgets").
- **Each account's own history** is the History card of its right panel:
  added, moved, banned, appealed, the appeal's answer, let run again,
  retired with its reason, and cleaned up, newest first. Lines start from
  this task; nothing older was recorded.
- **Why it was retired.** Retire asks: Banned, Sold, Given up,
  or Other with a short note. Clean up fills in Banned. A retired row says
  "Retired 2 days ago · Sold", accounts retired before read "Not recorded",
  and with Show retired on, a filter splits them by reason.
- **Where it came from.** Made or bought, the seller and the price in
  dollars, in the New account form and on the account's right panel,
  saved as they change. The Anti Detect dashboard's Bans groups bans by seller: "Seller A:
  4 bans out of 10 bought, $120 lost". A seller counts the accounts a counted
  ban hit, and the dollars are what those accounts cost.
- **Counts per app.** The Projects dashboard's Overview has Accounts by
  status, counting Warming up, Ready, Working, At risk and Banned among the
  accounts in use; a press opens Accounts filtered to that status, and
  Accounts' Filter narrows to one app. The strip of counts per app that sat
  above the Accounts list went on 12 Nov 2026, so that list keeps one header.
- **Lost accounts per project.** Each project's row on the Projects list says
  "2 accounts banned in the last 30 days", counting accounts a counted ban
  hit. Clicking it opens the Anti Detect dashboard's Bans filtered to that project and the
  last 30 days. Nothing shows when there are none.

## Keeping accounts alive (parts 19 to 24)

- **Instagram and TikTok warm up for 7 days,** counted from when the account
  was added to Promo, a number in the ⋮ of Projects, under Behaviour, and the account reads
  Warming up on the Projects dashboard's Accounts until then. Post is refused with the
  day it ends. Once a day inside waking hours the phone opens the app,
  scrolls the feed for a few minutes and likes a few posts by pressing each
  post's own Like button found on screen. Nothing else is ever pressed, a
  like counts only once the button reads Liked, and a ban screen ends the
  visit. It never posts, comments or follows. The self-test walks the visit to
  the feed and likes nothing.
- **Half pace.** The account row says why, in amber: "Half pace while
  shadowbanned", "Half pace until 10 Nov" after "Let it run again", or "Half
  pace: an account on the same phone was banned" for 2 days after a ban on
  its phone, proxy or SIM. While slowed, every Post check applies half of
  the limits in the ⋮ of Projects, under Behaviour, whatever the account's age, X follows
  half as many a day, LinkedIn sends half as many requests a week, the
  Instagram and TikTok warm-up likes half as many posts, and the Reddit,
  Medium, X and LinkedIn warm-up visits come every other day. A clear shadowban
  reading lifts it; a reading that could not be read changes nothing.
- **At risk** is a status worked out on each read, in amber. An account is At
  risk when it is shadowbanned, X reads its replies hidden or folded,
  LinkedIn reads its comments hidden, it hit a locked or "confirm it's you"
  screen in the last 7 days, or another account on its phone, proxy or SIM
  was banned in the last 2 days. The line under the status names the sign.
  Banned wins over At risk, and a status a person set by hand stays theirs.
- **Throwaway first.** An important account's first comment in a subreddit is
  refused until a throwaway's comment there has stayed up 24 hours: "Post
  from a throwaway in r/name first." Important accounts only run on phones,
  where the Reddit app only comments, so a comment is the only post there.
  On Instagram and TikTok it covers the first photo, the first video and
  the first carousel of pictures instead. On YouTube it covers an important
  channel's first long video and its first Short. The throwaway must not be banned, and its comment must not be
  removed or deleted. Any throwaway counts, so the apart rules still hold.

## After a ban (parts 25 and 26)

- **The appeal.** The ban card has **I appealed**, which records today and an
  optional note. After 7 days with no answer the bell says "No answer to
  u/name's appeal yet", once. **Answer came: won** offers Let it run again
  (and the slow restart applies); **lost** offers Clean up. Appeals are sent
  by hand in the app; Promo only keeps the record.
- **The weekly look.** A week after the ban, then weekly, inside the
  account's waking hours, the phone opens the banned account's app and reads
  the screen. It never taps, scrolls, posts or types. A browser account gets
  its network's own look at who is signed in. With the app open and signed
  in and no ban screen, the bell says "Looks back: u/name. Let it run again?" and the account keeps its ban
  until a person presses the button. A ban screen still showing rings
  nothing, and neither does an app that opened signed out or showed nothing
  of its own yet, because a disabled account is often only signed out. Retired and cleaned-up accounts are skipped, and a held or
  offline phone waits until the next week.

## What is proved and what is not

- **Proved by tests:** every rule above on the server (`src/server/bans/bans.test.ts`),
  the rack's unknown screens, learned lines, warm-up and look
  (`rack/test_promo_rack.py`, `BansTest`), and the browser ban pages
  (`docker/browser/test_bans.py`).
- **Not proved on a real phone yet.** No real ban has happened, so the ban
  wording, the unknown-screen words, the double-tap like and the weekly look
  all need proving on the first real one. The rack program's version was
  raised to `2026.11.03.1` so racks take the new steps on the next deploy.
- **The browser image needs a rebuild.** Reddit's and Medium's ban pages are
  read by the routines in `docker/browser/routines/`, which the browser
  image copies in, so part 7 reaches a browser only once that image is
  rebuilt.

## Where it is

- **Rules and records:** `src/server/bans/`: `record.ts` (the ban row, the
  picture and the brake), `rules.ts` (counts, refusals, half pace, At risk),
  `history.ts` (account history and phone rows), `clean-up.ts`,
  `phrases.ts` (unknown screens), `appeals.ts`, `look.ts`,
  `throwaway-first.ts`, `browser.ts` (Reddit and Medium ban pages),
  `dashboard.ts`, `upkeep.ts` (on the ticker as `promo-bans`), `schema.ts`.
- **Words and numbers:** `src/lib/bans/options.ts`.
- **Screens:** the Anti Detect dashboard's Bans, `src/components/anti-detect/bans-section.tsx`,
  `src/components/social/accounts/ban-card.tsx`, `retire-form.tsx`,
  `account-source.tsx`, `account-history-panel.tsx`, all shown in the
  account's right panel on the Projects dashboard (`account-record.tsx`); the
  status counts are Overview's Accounts by status widget.
- **Tables:** `drizzle/0225_promo_bans.sql` adds `promo_bans`,
  `promo_phone_tenancies`, `promo_ban_phrases`, `promo_account_events`,
  `promo_app_brakes`, and account columns for the retire reason, the source,
  and the slow restart. Nothing stored was renamed.
