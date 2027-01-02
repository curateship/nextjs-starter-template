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
- **No windows** since 1 Jan 2027: New account opens a dropdown under its button, and
  Help-only posts and Retire open in place of the ⋮'s list, with an arrow back.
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
- **On the right:** **Its comments**, the third tab of the account's On Reddit
  block, with Sent, Checked, Upvotes, Replies, Removed, each subreddit that took
  its comments down ("r/officeworkers, 2 of 3 removed"), and **Open its
  comments**. An account with no results has no such tab.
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
browser from the ⋮ of Projects, under Behaviour, are not offered. A phone may hold a Reddit,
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

Which account a comment goes out from is picked per comment on the
[Projects dashboard](../projects-dashboard.md).

## The status

Tyler's answers, 12 Oct 2026, replacing the 30-day warm-up and the Aged status
of 11 Oct:

- **Warming up** lasts as long as the warm-up setting in the ⋮ of Projects, under Behaviour,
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
  - Check now: a reading of [how Reddit sees it](account-health.md), for each
    one. One already being checked, or retired, is skipped.
  - Set status, or Let the app decide.
  - Pause, and Resume.
  - Retire, which asks why. On Retired, Bring back.
- **A row's right-click menu** has Mass select, Check now, Pause or Resume,
  and Retire, or Bring back on a retired one.

## The account on the right

Clicking a row opens the account on the right with `?open=<id>`, which is
where a phone's Accounts card, a phone's History tab and the Anti Detect dashboard's Bans
lead. A link to a retired account opens Show: Retired on it. Since 1 Jan 2027 it has the
shared record's shape, and everything that was on the ⋮'s General, Setup and History
tabs is a line, a tab or a card on the panel ([record-menu.md](../record-menu.md)).

- **The dot after its name** has its status's colour, "Working", "Paused · Ready". It turns
  orange when something needs a look, and a click says what: paused and why, half pace,
  shadowbanned, X's reach, a missing password, an email's warning. Nothing is said twice.
- **Details** has the tabs General, Sign-in and History. **General:**
  Status (with Let the app decide), Project, Voice, Runs on, its kind, and
  Made or bought, with Seller and Price in dollars on a bought one. Each line saves itself on a pick. Runs on
  moves the account to another profile or phone, where sign-ins do not move with it; an
  important account, and an Instagram or TikTok one, is offered phones only, and the
  test phone of the daily self-test never.
  - A throwaway on a phone has **Mark important**. One on a browser profile has a
    **Move to a phone** line whose pick starts the move, then **Check sign-in** and
    **Cancel move** in the footer while it moves ([Reddit on phones](reddit-on-phones.md)).
- **A ban's card** comes next: its words, picture, appeal, **Let it run again** and **Clean
  up** ([Bans](../bans.md)). "Appeals are sent by hand in the app. Content only keeps the
  record." Then a code the network emailed, while it can still be typed.
- **Sign-in:** its Email, which saves itself (an empty box takes the account off its email),
  its password and its authenticator with the code it shows now
  ([Account passwords](../accounts/passwords.md)).
- **Its network's own cards** are below Details: the app's Profile, On X and On LinkedIn.
- **A Reddit account's block under Details is On Reddit,** with a tab each for Last read, How Reddit
  sees it and Its comments (Tyler, 1 Jan 2027: "Consolidate them into as one blocks with 3 tabs that
  make sense"). Every other network's block is Last read alone, with no tabs.
- **Last read** holds its age or joined date, karma or followers, last comment or post,
  shadowbanned or not, X's reach, LinkedIn's comments look and Premium, what it goes online through, and for YouTube
  whether it is signed in, its subscribers and its last upload.
- **History** is the last tab: added, moved, banned, appealed, let run again, retired and cleaned
  up, and a password saved or removed (never the password), newest first.
- **The footer** has Check now, or Bring back on a retired one, and a ⋮ with Send X's
  sign-in code, Paste a sign-in link (Medium), Help-only posts (Reddit), Pause or
  Resume, Remove the password, Remove the authenticator and Retire.
- **An account not signed in yet** is named by its network, "YouTube account", in every
  list, and a picker says "Reddit account, not signed in" (`accountNameWords` in
  `src/lib/social/networks.ts`).
- **With no account showing,** the right panel says so from the rows the list
  shows: "No accounts in this project yet. Make one with New account." on an
  empty project, "No account matches that." when Filter or search hides them.
- **Half pace** is one of the orange dot's lines while the account goes at
  half its limits: shadowbanned, for 7 days after Let it run again, or for 2
  days after a ban on its phone, proxy or SIM.

The section is `src/components/social/projects-dashboard/accounts-section.tsx`
and the account `src/components/social/accounts/account-record.tsx`.

## Pausing

A paused account stays in the list and every picker, and does not post, warm
up or take a health reading until it is resumed. Its Status column says
**Paused**, or **Project paused** when its whole project is paused, which is
resumed from the project's ⋮ instead, or **Network paused**.
The account's own status follows it there when it has one, "Paused" then
"Ready"; one not read yet says "Paused" alone. "Paused" was a badge beside the name until
30 Nov 2026, apart from Ready, At risk and Banned (polish batch 9). Post says why it is off.
A comment pressed before the pause waits and can still be cancelled. Unlike
retiring, a pause is meant to end. A retired account cannot be paused.

## Help-only posts

Help-only posts, in a Reddit account's ⋮, opens that account's help-only posts: the newest
posts in the subreddits it has joined, to answer with help and never a word
about what you make. Tyler, 12 Oct 2026: it lives here, on the Reddit accounts
dashboard. It opens in place of the ⋮'s list, and shows the subreddits the account has
joined with **Read new posts**, then the posts to help with. Clicking a post opens it in
the comment box, and the arrow goes back. [Behaving like a
person](../accounts/behaving-like-a-person.md) has why and how.

## Retiring

A retired account leaves the list, the Projects dashboard, and every picker.
It never posts and never warms up, and the daily
health reading skips it. Its comments stay, on the Comments dashboard and
counted against it. A comment already waiting when it was retired is refused
when its time comes. **Show retired** brings retired accounts back into the
list, with "Retired", when, and why under the name, and **Bring back** undoes it.

Retire asks why (Bans task, part 15): Banned, Sold, Given up,
or Other with a short note. Clean up after a ban fills in Banned. Accounts
retired before 3 Nov 2026 read "Not recorded". With Show retired on, a filter
splits them by reason. Bringing one back clears the reason.

## What holds it up

`promo_accounts.status_override` holds a hand-set status and
`promo_accounts.retired_at` the retirement, both added by
`drizzle/0206_promo_projects.sql`. `promo_accounts.paused_at` is the pause,
added by `drizzle/0208_promo_new_features.sql`, with its rules in
`src/server/social/pause.ts`. The page is
`src/components/social/projects-dashboard/accounts-section.tsx`, the endpoints
`src/lib/api/social/reddit-accounts.ts`, and the server
`src/server/social/account-list.ts`.
