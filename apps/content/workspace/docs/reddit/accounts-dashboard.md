# Accounts

Every account on every platform in one list, with its status, the project it
comments for, the browser profile or phone it runs on, and how that goes
online. Since 12 Nov 2026 it is the Accounts section of the
[Projects dashboard](../projects-dashboard.md)
(`/admin/projects?section=accounts`). Tyler: "We need to consolidate
projects, voices, accounts, archive and messages into one cohesive 3 panel
design."

Tyler, 15 Oct 2026: "I think accounts should be on its own dashboard with
platform filtering". It had been a window inside each project for a day, after
the Reddit accounts page left the left menu on 14 Oct 2026
([Networks as modules](../network-modules.md)).

- **Each network is a tab** in the middle header, All first, then YouTube,
  then Reddit, Instagram, TikTok, Medium, X, LinkedIn and Threads (Tyler,
  26 Nov 2026: "we need tabs for all the networks starting with "All" then
  "Youtube""). Each row names its platform after the account ("u/name · Reddit",
  "@name · Instagram", "in/name · LinkedIn"). Reddit, Instagram, TikTok,
  Medium, X and LinkedIn accounts are listed.
- **A Medium account's row** says how long it has been on Medium and its
  followers, and has a key button that opens Medium's emailed sign-in link in
  its own browser, at the top of the account on the right ([Medium accounts and signing in](../medium/signing-in-and-accounts.md)).
  Add account offers each network the browser profiles with none of that
  network's accounts in them yet, never the reader and never a profile that
  searches X or LinkedIn.
- **An X account's row** says how long it has been on X, shows the daily
  look's guess whether X hides it, and has a key button that sends X's
  sign-in code when its authenticator secret is saved. Its right panel
  holds Paid, Follow the people it replies to, every Nth reply starting as Help
  only, and its followers and views week by week ([X accounts](../x/accounts.md)).
  Check now takes the daily look straight away.
- **A LinkedIn account's row** says when Promo first saw it signed in, shows
  the weekly look at whether its comments still show, Premium, and a line when
  LinkedIn wants its emailed code. Its right panel holds Premium, the box
  for the code, the comments look, and its followers, connections, profile
  views and impressions week by week ([LinkedIn accounts](../linkedin/accounts.md)).
  Check now takes the comments look straight away.
- **The filters live in the address** as `?platform=reddit`, `?status=`,
  `?importance=`, `?tag=` and, on Retired, `?reason=`, so a reload or a link
  always shows what the address says. **Manage accounts**, the last item in
  the **Comment as** dropdown above a project's comment box, comes here that
  way. A platform Promo does not offer is ignored.
- **The old addresses** `/admin/accounts` and `/admin/reddit-accounts` are gone
  since 13 Nov 2026. Bell notices that held them now open this section with
  the same `?platform=` and `?open=` ([Old addresses](../old-addresses.md)).
- **One project's accounts** are each network's Accounts choice on that
  project's page; this list shows every project's (the Projects block that
  narrowed it went on 27 Nov 2026).
- **Windows that stay:** Add account, from New account; Help-only posts, from
  the account's ⋮; and Retire, which asks why. One window at a time.
- **Each action speaks its account's network.** Add account asks for the
  network first, Check now takes Reddit's reading or Instagram's and TikTok's
  ([Instagram and TikTok accounts](../instagram/accounts-and-the-daily-reading.md)),
  and Help-only posts shows on Reddit rows only.

Tyler's words, 12 Oct 2026: "build a dashboard for reddit profiles with status
(like warming up, ready etc...) show what profile and proxy as currantly
attached to the account".

Built so far: several accounts, the list, and the status (parts 1, 2 and 5 of
`workspace/tasks/Reddit/reddit-accounts-dashboard.md`), then how each
account's comments did, warnings on its row, an account filter on Sent and a
page for each account (Features task Part 5, below). Swapping the profile or
proxy, and Reddit's own karma totals, are not built.

## How its comments did

Tyler picked all four on 4 Dec 2026
(`workspace/tasks/Features/01-content-features.md`, Part 5).

- **Counted from each comment's last reading** (`redditAccountResults` in
  `src/server/social/reddit/account-results.ts`): every comment it sent on a
  post, its answers to replies left out, as Sent lists them. Upvotes, replies
  and removed add up only the comments a check has read; a comment nobody
  checked counts toward Sent and nothing else. A comment the app deleted on a
  person's press is not removed.
- **On the list:** Reddit's tab has a **Comments** column, "3 sent, 2
  removed", sortable by how many were sent. The other tabs leave it out.
- **On the right:** an **Its comments** card under the account's other cards
  with Sent, Checked, Upvotes, Replies, Removed, each subreddit that took its
  comments down ("r/officeworkers, 2 of 3 removed"), and **Open its
  comments**.
- **The warning on its row:** once two or more of its checked comments are
  gone in one subreddit, the status's line says "2 of 3 checked comments
  removed in r/officeworkers", with "and in 1 more" when another subreddit
  has done the same. One removal alone is a moderator's bad day and says
  nothing. A more serious line already there (a ban, a shadowban, a sign it
  is at risk) wins, as with every status line. It never changes the status.
- **Suspended:** an account Reddit reads as suspended is already Banned and
  stopped (above, and [Bans](../bans.md)); Part 5 adds nothing to that.
- **A page per account:** a double click on a Reddit account's row, or Open
  its comments, opens Sent on Commenting with Filter's **Account** set to it
  (`?commenting=reddit&view=comments&project=…&sender=<id>`). Its numbers lead
  the list in one line, "u/sample_birch: 3 sent, 3 checked, 13 upvotes, 3
  replies, 2 removed.", with **Every account** beside it. Its status stays on
  its row and right panel. An account in no project has no page, since Sent
  lists a comment in the project its account is in now; its card says so.

## Several accounts

**Add account** asks for the network (Reddit, Instagram or TikTok, starting
on the network tab showing), where the account runs, and which voice
it drafts with. "Runs on" is one list of browser profiles and phones from the
[Anti Detect dashboard's Phones](../phones/racks-dashboard.md); for Instagram and TikTok it
lists phones only, since they never run on a browser profile. One account of a
network per profile and per phone, so one already holding one, and the reader
browser from Settings → Behaviour, are not offered. A phone may hold a Reddit,
an Instagram and a TikTok account at once. The account is then signed in
there, and starts in no project.

An Instagram or TikTok account's right panel also has its **Profile**: the
name, bio, link and picture the phone types into the app
([an account's profile](../instagram/profile.md)).

An account runs on a profile or a phone, never both. An account on a phone has
its jobs run on the phone ([Jobs on phones](../phones/phone-jobs.md)).

Every account is important or a throwaway, and starts as a throwaway
([important and throwaway accounts](../accounts/important-and-throwaway.md)).
A phone that is not ready for an account is listed with why, such as "needs
wiping", and picking it is refused with what to do
([making each phone look like one person's](../phones/looking-like-a-real-person.md)).

Settings → Reddit account still edits one account: the oldest one in use.
Which account a comment goes out from is picked per comment on the
[Projects dashboard](../projects-dashboard.md).

## The status

Tyler's answers, 12 Oct 2026, replacing the 30-day warm-up and the Aged status
of 11 Oct:

- **Warming up** lasts as long as the warm-up setting in Settings → Behaviour,
  3 days, counted from the day Reddit made the account.
- **Working:** past the warm-up, and Promo sent a comment from it in the last 7
  days.
- **Ready:** past the warm-up, with no Promo comment in the last 7 days.
- **Banned:** Reddit marks the account suspended, or a ban screen or page
  stopped it. Since 3 Nov 2026 a suspended reading stops the account: its
  jobs are refused, the ban is recorded and the bell rings once
  ([Bans](../bans.md), part 8). Before that date it was only shown.
- **At risk** (added 3 Nov 2026): shadowbanned, its reach read hidden, a
  locked or "confirm it's you" screen in the last 7 days, or an account on
  its phone, proxy or SIM banned in the last 2 days. The line under it names
  the sign.

And from 11 Oct, still standing: the app works the status out, and a person can
set it by hand.

- **The app works it out every time the list is read** (`accountStatus` in
  `src/lib/social/account-status.ts`). The warm-up uses the same
  `warmUpEndsAt` that Post uses, so the dashboard and Post never disagree about
  whether an account is warming up.
- **Age never read** shows "Not read yet" in place of a status, since nobody can
  tell.
- **A profile that only fails to load for a stranger is not Banned.** It shows
  as an amber line under the status, in the words the health card uses, and the
  app never calls a shadowban certain.
- **Set by hand** shows under the badge until "Let the app decide" clears it.
  The hand-set status is a label and nothing more. Post and the warm-up still go
  by the account's age, so setting a warming account to Ready does not let it
  comment early.
- **Separate from profile labels.** The warm-up moves a profile's label from
  Warming to Ready; the account's status never reads or writes that label.

## The list

The middle header has the network tabs, then search, Select, Filter and
**New account**. All carries the count of accounts in the list showing. A tab
row too long for the header scrolls sideways, as every dashboard's tabs do;
in a header narrower than 1,024px the tabs are one dropdown, "All 5 ⌄", as a
project's own Accounts tab has. The nine tabs need about 1,020px beside the
buttons, so from 672px they ran under the buttons, "Threads" cut by the
search icon (polish batch 9, 30 Nov 2026). In use and Retired
were the tabs until 26 Nov 2026 (Tyler: "This 2 tabs should be in the filter
dropdown") and are now Filter's **Show** row. Columns:
the account (u/name, or "YouTube account" and the like while it is not signed in) with its platform, its
status, its project or "No project", where it runs ("Phone:" and the phone's
name, or "Nowhere" in red), and its last comment or post. Columns drop out as
the middle narrows, the last first.

- **The platform beside the name is left off** when the name already says it:
  "YouTube account" has no "YouTube" after it, while "u/sample_birch" keeps
  "Reddit" (polish batch 17).
- **Ready or Working with nobody signed in says "Signed out"** beside the
  badge, in amber, on the list and at the right panel's foot (polish batch
  16). Ready alone read as able to post while the panel said "Signed in: Not
  yet". It is the status's warning (`SIGNED_OUT_WARNING`, set in
  `server/social/account-list.ts` for an account with no handle read), so a
  more serious warning already there wins, and the stored status never
  changes.
- **The same amber place says what an account has no copy of,** such as "No
  password saved, no authenticator", or "Same password as u/sample_birch"
  when another account has its password. A ban, At risk, a shadowban and
  "Signed out" come first. The column cuts a long line, and pointing at it
  shows the whole line ([Account passwords](../accounts/passwords.md)).

- **No counts strip.** The cards of counts per app that sat above the list
  (Bans task, part 17) went on 12 Nov 2026, so the middle keeps one header.
  The same counts are All's count, Filter's Status choices and Overview's
  Accounts by status widget.
- **Filter** by Show (In use, the default, or Retired), status (Warming up,
  Ready, Working, At risk, Banned, or Not read yet for an account whose status
  the app cannot tell, `?status=unknown`), important or throwaway, the profile's or
  phone's tag, **Missing** (No password saved, No authenticator, No email
  linked or Still seller's password, `?missing=`), and on Retired why it was
  retired in place of Missing. Clear filters leaves the
  network tab as it is. **Rows group** under their profile's or phone's
  folder, with "No folder" last; with no folders anywhere there are no
  headings. Nothing new is stored for either.
- **Select, tick many, then act** from the "N selected" menu. Each is one
  request.
  - Check now: the same health reading as Settings → Reddit account, for each
    one. One already being checked, or retired, is skipped.
  - Set status, or Let the app decide.
  - Pause, and Resume.
  - Retire, which asks why in its window. On Retired, Bring back.
- **A row's right-click menu** has Mass select, Check now, Pause or Resume,
  and Retire, or Bring back on a retired one.

## The account on the right

Pressing a row opens the account on the right with `?open=<id>`, which is
where a phone's Accounts card, a phone's History tab and the Anti Detect dashboard's Bans
lead. A link to a retired account opens Show: Retired on it. It replaced the
settings window on 12 Nov 2026.

- **The header** has its name and platform, its project (or when and why it
  was retired), Medium's sign-in key on a Medium account, and the ⋮.
- **The status is said once**, as the badge at the panel's foot beside Check
  now, with the account's amber line beside it when it has one. The panel's
  top holds only what the status leaves out, one line each
  (paused and why, slowed down, important, shadowbanned and the like), and
  takes no room when there is nothing to say. "Ready" used to show at the
  top and again at the foot (polish batch 9, 30 Nov 2026). A stopped
  account's ban is said once too, as the title of the "Stopped by a ban"
  card; the red line at the top said it again until 5 Dec 2026.
- **The ⋮'s General tab** has Project, Voice, Runs on, Email and Status as
  rows that save on a pick, then Check now, Send X's sign-in code (an X account in a
  browser with its secret saved), Help-only posts (Reddit), Pause or Resume,
  and Retire in red, or Bring back. Runs on moves the account to another
  profile or phone, where sign-ins do not move with it; an important account,
  and an Instagram or TikTok one, is offered phones only, and the test phone of
  the daily self-test never.
- **The ⋮'s Setup tab** holds what was in the body until 26 Nov 2026
  (Tyler: "all these goes into the 3 dot dropdown top right"), as grey
  grouped rows like General, with no white cards since 1 Dec 2026 (Tyler:
  "wrong ui"):
  - **Important or throwaway:** a Kind row. A throwaway on a phone has
    **Mark important** under it. One on a browser profile has a **Move to a
    phone** row whose pick starts the move, then **Check sign-in** and
    **Cancel move** while it moves ([Reddit on phones](reddit-on-phones.md)).
    A move's progress reads itself again only while the ⋮ is open.
  - **Password:** a Password row whose box takes the password, saved when it
    is left or on Enter; once saved, dots, the eye, Copy while it shows, a New
    password row, and **Remove the password** under it. A YouTube channel
    shows its Google email's, and Medium has none
    ([Account passwords](../accounts/passwords.md)).
  - **Two-factor code:** an Authenticator secret row whose box takes the
    secret, saved when it is left or on Enter; once saved, a Code row with the
    seconds left and Copy, and **Remove the secret** under it.
  - **Where it came from:** Made or bought, picked in one press, and Seller
    and Price in dollars once it was bought, each saving itself.
- **Last read's rows** show each label whole, "On the network", "Goes online
  through", with the value beside it or, under a narrow width, under it from
  the left and in full. Both were cut at once before: "On ... / Videos not
  r...".
- **The ⋮'s History tab** starts with **Last read**: its age or joined date,
  karma or followers, last comment or post, and how it goes online. Under it,
  **History** lists what happened to it: added, moved, banned, appealed, let
  run again, retired and cleaned up, and a password saved or removed (never
  the password), newest first.
- **Last read and History left the body on 1 Dec 2026** (Tyler: "all these
  should be in the 3 dot dropdown", then "last read should merge to
  history"). Last read's Runs on and Email lines went rather than say twice
  what General's rows say; they were links to the profile and the email in
  Anti Detect.
- **The body** has its status with every line it adds (set by hand, paused
  and why, half pace, important, moving to a phone, stopped by a ban,
  shadowbanned or not, X's reach and Paid, LinkedIn's comments look, Premium
  and the emailed code, and the status's own warning), then its cards, the
  right panel's folding cards one under the next (On X, On LinkedIn and
  Profile were white boxes until 1 Dec 2026): a ban's card with its words, picture, appeal, **Let it run again** and
  **Clean up** ([Bans](../bans.md)); an app's Profile; and X's,
  LinkedIn's and YouTube's own. **On YouTube** says whether it is signed in,
  its subscribers and its last upload, and until it is signed in, how to sign
  it in: a YouTube account that was Ready showed only its header and its
  footer (polish batch 12). Project, Runs on and the rest stay in the ⋮.
  An account not signed in yet is named by its network, "YouTube account",
  where it said "Not signed in" beside "Ready". Every list names it the same
  way since polish batch 14 (Accounts, Messages, Reddit's lists, Failed),
  and a picker says "Reddit account, not signed in" (`accountNameWords` in
  `src/lib/social/networks.ts`).
- **The ban card** says "Appeals are sent by hand in the app. Content only
  keeps the record."; it named Promo until polish batch 12.
- **With no account showing,** the right panel says so from the rows the list
  shows: "No accounts in this project yet. Make one with New account." on an
  empty project, "No account matches that." when Filter or search hides
  them. It said "Click an account" with nothing to click (polish batch 13).
- **The footer** has its status and Check now, or Bring back.
- **Half pace** shows in amber under the status while the account goes at
  half its limits: shadowbanned, for 7 days after Let it run again, or for 2
  days after a ban on its phone, proxy or SIM.

The section is `src/components/social/projects-dashboard/accounts-section.tsx`
and the account `src/components/social/accounts/account-record.tsx`.

## Pausing

A paused account stays in the list and every picker, and does not post, warm
up or take a health reading until it is resumed. Its Status column says
**Paused**, or **Project paused** when its whole project is paused, which is
resumed from the project's own dashboard instead, or **Network paused**.
The account's own status follows it there when it has one, "Paused" then
"Ready"; one not read yet says "Paused" alone, and its "Not read yet" is at
the foot of its right panel. "Paused" was a badge beside the name until
30 Nov 2026, apart from Ready, At risk and Banned (polish batch 9). Post says why it is off.
A comment pressed before the pause waits and can still be cancelled. Unlike
retiring, a pause is meant to end. A retired account cannot be paused.

## Help-only posts

Help-only posts, in a Reddit account's ⋮, opens that account's help-only posts: the newest
posts in the subreddits it has joined, to answer with help and never a word
about what you make. Tyler, 12 Oct 2026: it lives here, on the Reddit accounts
dashboard. The window shows the subreddits the account has joined with **Read
new posts**, then the posts to help with. Pressing a post opens it in the
comment box, and **Done** shuts the window. [Behaving like a
person](../accounts/behaving-like-a-person.md) has why and how.

## Retiring

A retired account leaves the list, the Projects dashboard, every picker and
Settings → Reddit account. It never posts and never warms up, and the daily
health reading skips it. Its comments stay, on the Comments dashboard and
counted against it. A comment already waiting when it was retired is refused
when its time comes. **Show retired** brings retired accounts back into the
list, with "Retired", when, and why under the name, and **Bring back** undoes it.

Retire asks why in its window (Bans task, part 15): Banned, Sold, Given up,
or Other with a short note. Clean up after a ban fills in Banned. Accounts
retired before 3 Nov 2026 read "Not recorded". With Show retired on, a filter
splits them by reason. Bringing one back clears the reason.

## What holds it up

`promo_accounts.status_override` holds a hand-set status and
`promo_accounts.retired_at` the retirement, both added by
`drizzle/0206_promo_projects.sql`. `promo_accounts.paused_at` is the pause,
added by `drizzle/0208_promo_new_features.sql`, with its rules in
`src/server/social/pause.ts`. The page is
`src/components/social/accounts/accounts-dashboard.tsx`, the endpoints
`src/lib/api/social/reddit-accounts.ts`, and the server
`src/server/social/account-list.ts`.
