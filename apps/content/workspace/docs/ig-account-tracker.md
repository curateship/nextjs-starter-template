# IG Account Tracker

IG Account Tracker is the Research block's third tool, under IG Research. You
paste an Instagram account and it counts the account's reels, carousels and
photos, with the views, likes and comments each got. A tally can be saved,
read again every week, compared with other accounts, and checked every day.
It is YT Channel Tracker ([tools.md](tools.md)) made for Instagram, with
the money taken out.

Tyler, 1 Dec 2026: "I want to same channel tracker for youtube but for IG.
Obviously IG does have not CPM so we can remove that". He ticked 24
features over three batches. The task is
`workspace/tasks/Tools/03-ig-account-tracker.md`.


TikTok Account Tracker is this tracker on TikTok, in the same tables and
screens under a tally's `network`; what differs is in
[tiktok-account-tracker.md](tiktok-account-tracker.md).

## Tyler's rules

His answers of 1 Dec 2026, in his words:

- **Money:** "IG does have not CPM so we can remove that". There are no CPMs,
  no "watched out of 100" box, no Earned, no Unpaid views and no Monetized
  row.
- **Photos:** "Reels, Carousels, Photos". All three are counted. IG Research
  skips single photos; the tracker does not.
- **How far back:** "The whole account". Every post is read in the end,
  however long it takes.
- **Rating:** "Engagement rate". The list's 1 to 10 Rating measures likes
  plus comments for every 100 followers, against the other tracked accounts.
- **No account needed** (24 Dec 2026): "i dont think we need to add an account
  for it to track". He picked "No account needed, but used if there is one",
  "THere is only one working proxy on live so use that", and "500 a day".
- **Daily posts:** "Tracker gets its own number". The tracker has its own
  daily number under Behaviour, so it and IG Research can't use up each other's
  posts.

**Shown and not picked**, never to be suggested again for this tool: Hashtags
that win, Reach beyond followers, Link to its YouTube tally, Accounts it tags
most, Download as a spreadsheet. Notes on an account was on this list until he
asked for it himself on 19 Dec 2026.

**Pins and Notes** work as in YT Channel Tracker ([Pins](tools.md#pins),
[Notes](tools.md#notes)), on accounts and on posts. Instagram's own grey Pinned
mark is a different thing: it says the post is pinned on the person's profile.
His pin is the one in the last column, kept in `kept_on_top_at`, since every
read overwrites `pinned`.

## Where it is

- **The row:** IG Account Tracker in the Research block (`TOOLS` in
  `src/lib/content-app/channel-tracker/tools-search.ts`). It opens at
  `/admin/projects?tool=ig-account`, on the Projects table. Pressed again from
  inside a tally or a project, it goes back to the Projects table.
- **A guest** sent from the Project app has no Research block. Every one of the
  tracker's doors is the signed-in admin's own (`adminGet`, `adminPost` in
  `src/lib/api/content-app/ig-tracker.ts`).
- **The address:** `tally` is the tally open and `open` the post or sound on
  the right. Its own keys stay apart from the rest of the Projects
  dashboard's: `igtab` is the tab (Months, Runs or Sounds; none means Posts),
  `form` is Carousels or Photos (none means Reels), and `by` is the sort (none
  means Most viewed). Flow already uses `tab`, and IG Research uses `ig` and
  `media`.

## What carries over from YT Channel Tracker

Each of Tyler's YT rules in [tools.md](tools.md) holds here, unless it is
about money or YouTube's own reading:

- Save, every run kept, the weekly run, the time dropdown with Custom dates,
  and a month pressed on Months opening Posts on that month.
- Remembered sorts and picks, Grid and List, one click to show a tally on the
  right and a double click to open it, and Compare for 2 to 4 tallies.
- The project picker remembering the last project, one unsaved tally at a
  time, Select and Delete, the ⋮ over the bins hiding columns, the folding
  cards and the collapse-all arrows.
- The time dropdown's last pick is shared with YT Channel Tracker: it holds
  on any tally.
- **Avg views** counts reels only, since carousels and photos have no views.
  A number Instagram hides shows "-", never 0.

## Views, not plays

Instagram's count of a reel's watches says **Views** on every screen of the
tracker and of IG Research (Tyler, 1 Dec 2026: "Plays should be changed to
Views"): the columns, the sorts (Most viewed), the cards, Views run by run,
and Runs' "views on reels". The stored fields keep their names (`plays`,
`content_ig_tally_post_plays`), so older records read the same.

## The Projects table

IG Account Tracker opens on a table of projects, as YT Channel Tracker does
(Tyler, 2 Dec 2026: "do the same feature for IG account tracker"). It is
the same table and the same right panel (`TrackerProjects` in
`src/components/content-app/channel-tracker/tracker-projects.tsx`;
[tools.md](tools.md#the-projects-table) has the rules), with three
differences:

- **Accounts** in place of Channels: the column, the right panel's card,
  "3 accounts" under a name on a phone, and Open accounts.
- **Avg views and Median views count reels alone,** as the list's Avg views
  does, since carousels and photos have no views. Avg views is every reel's
  views over every reel of the project's accounts, pooled. Median views is
  the middle reel's views, with a reel whose views Instagram hides left out
  (`projectIgMedianViews` in `src/server/content-app/ig-tracker/tallies.ts`).
  An account with no reels reads "-".
- **No money:** an account on the right has no Earned figure (Tyler, 1 Dec
  2026: "IG does have not CPM so we can remove that").

Its sort, hidden columns and folded cards are kept apart from YT Channel
Tracker's (`content-ig-tracker-projects`). While any account is reading or
waiting its turn, the table reads itself again every 10 seconds, as the
list does.

## A project's accounts

`?tool=ig-account&project=<id>`, or `project=none` for No project.

- **The header** starts with "Back to projects", which goes back to the
  table with this project picked, then two tabs, **Accounts** and **New
  posts** ([below](#new-posts)). The project's name was there until 25 Dec
  2026, when the tabs took its place, as on YT Channel Tracker. The list had a
  project dropdown until 2 Dec 2026; the Projects table took its place.
- **A tally's back arrow** reads "Back to <project>", with the tally picked
  there. **Compare's** goes to the project when every account compared is
  filed under it, and to the Projects table otherwise.
- **Tally an account** opens on the project that is open. On the Projects
  table it opens on the project last picked there.

The rest of this section is that list. It lives in `ig-tally-list.tsx` in
`src/components/content-app/ig-tracker/`.

- **Columns:** the account with its picture and @handle, then Rating,
  Followers, Engagement, Reels, Last posted, Followers this week, Avg views,
  Carousels, Photos and Last run.
- **Column widths:** each column waits a step longer than it needs, so the
  account's name reads whole: at 1440 "Sample: Desk Stretch Daily" was cut by
  80px (polish batch 11). Rating and Last run come in from a 512px middle,
  Followers from 576px, Engagement from 768px, Reels from 896px, Last posted
  from 1,024px, Followers this week from 1,152px, Avg views from 1,280px, and
  Carousels and Photos from 1,344px.
- **At common window sizes:** at 1440 the middle is 908px and shows up to
  Reels. At 1280 it is 793px and shows up to Engagement. On a phone the line
  under the name reads "Rating 8 · 45.6k followers"; the sample reads "Sample
  · 45.6k followers", and an account with no Rating leaves the Rating out
  rather than saying "Rating -".
- **The list's right panel** says follower growth as the tally does,
  "Follower growth +1,500 since Nov 24" (`followerGrowthText`).
- **Last run** reads "Reading now", "Waiting to be read", or the date, on the
  list, on the open tally and in Compare.
- **Live updates:** while any row is reading or waiting its turn, the list
  reads itself again every 10 seconds.
- **Tally an account** is the one primary button. Its box takes an @handle, a
  plain handle or a profile link (`readAccountInput` in
  `src/lib/content-app/ig-tracker/ig-tally.ts`), with the project to file it
  under. A post or reel link, another site, or a handle with a space is
  refused with one sentence.
- **One account** opens straight away, and its first read starts at
  once. An account already saved runs again in place.
- **Several accounts at once** (Part 15): up to 20, one per line or split by
  commas. They are saved straight away and wait their turn in the tracker's
  number. One wrong handle refuses the whole box, so nothing is half made.
- **When it can't be read,** with no account or on a reading account, the tally
  is still made. The error toast says why, and so does the tally.

## New posts

A project's page has two tabs: **Accounts**, the list above, and **New posts**
(`&feed=new`). It is YT Channel Tracker's New videos on accounts, so
[tools.md](tools.md#new-videos) has the rules, and this section says what
differs. Tyler ticked "New posts tab for IG and TikTok" on 25 Dec 2026
(`workspace/tasks/Features/18-claude-key-walk-colour-and-five-more.md`, Part 5).

- **The list** is every saved account's reels, carousels and photos together,
  newest first, as a grid or a list. Each says its account and its kind. Every
  picture in the grid is square, since the kinds are mixed. Search is by
  caption. A post two followed accounts put up together shows once for each.
- **No heading sort and no Filter.** New videos has both since 28 Dec 2026, and
  these tabs do not.
- **One click** shows a post on the right with the same cards as an account's
  Posts tab, and Open tally at the foot. Against the usual is worked out for
  the one open.
- **A number Instagram hides** shows "-", never 0.
- **The New chip** follows YouTube's rule, by each account's own reads.
  Filling in older posts is no read.
- **Get new posts,** in the ⋮ on both tabs, marks every account and returns at
  once. The tracker's tick then reads them one at a time, each as a daily check
  does: the profile and at least the newest 12. The row counts down, "Reading 5
  accounts…". An account whose older posts are being filled in is read after.
- **New posts every day** is a switch and a time, one for each project in each
  tracker. IG Account Tracker's, TikTok Account Tracker's and YT Channel
  Tracker's times on one project are three separate times.
- **The day's number.** An account takes 12 posts, so 500 a day hold 41. When
  fewer than 12 are left, the accounts not read yet wait, and a line under the
  header says so: "Today's 500 posts are used up, so 20 accounts wait for
  tomorrow. The day starts again at midnight UTC." After Instagram refused, the
  line says they wait within the hour.
- **Before it is switched on,** a project too big for the day's number is
  refused with the sum: "This project's 45 accounts take 540 posts a day, 12
  each. The tracker reads 500, which holds 41 accounts." The sum takes in every
  account read daily elsewhere, by its own Daily check or its project's time,
  each counted once. Daily check counts the same way (`daily-room.ts`). A time
  already on can still be moved once the project has grown.
- **No account is read twice.** At the project's time, one with its own Daily
  check that was read within the last day is left out. Get new posts reads
  every account whatever its last read.
- **An account that can't be read** never holds up the rest, and is named under
  the header. At the project's time, one that is private or gone is left out
  until its week is over.
- **Neither waits for `VIRAL_WATCH_ENABLED`,** since somebody asked for these.

`src/server/content-app/ig-tracker/new-posts.ts` marks the accounts
(`new_posts_wanted_at`) and `schedule.ts` reads them. The times are in
`content_channel_daily_reads`, whose `tracker` says whose each one is
(`drizzle/0325`).

## One tally

`ig-tally-screen.tsx` and `ig-tally-panes.tsx`.

- **The header:** the arrow back, then Posts, Months, Runs and Sounds as tabs.
  Under a 1,024px header the tabs become one dropdown.
- **The header's dropdowns:** the time dropdown, then Reels, Carousels or
  Photos, then the sort. The sort is Most viewed, Most liked, Newest, Most
  comments, Outliers first, Most engaged, or Title, A to Z. On carousels and
  photos, Most viewed reads Most liked.
- **The primary button** is Save while the tally is unsaved, and Run again
  once it is saved. The ⋮ comes last.
- **Posts:** a table or a grid. The table shows Views (reels only), Likes,
  Engagement, Comments and Posted. Every heading sorts: Post is Title, A to
  Z, and Engagement is Most engaged (Tyler, 1 Dec 2026: "Every table header
  should be sortable"). Posted, and a grid card, say the day alone, "Sep 12,
  2026", which gave the title its room; the hour is in the post's panel. A
  post's marks sit under its name: Pinned, Paid partnership, Collab, and its
  outlier figure ("3.2x usual").
- **Engagement says what it counts:** "78 per 100" in a table and on a card,
  "78 per 100 followers" in a panel (`engagementPer100`).
- **Months:** a bar each month for each kind. The bars count posts, views or
  likes, or the month's engagement as one bar. A table under the chart shows
  the same months.
- **Months table widths:** each kind's count comes in from a 768px middle,
  Likes from 512px. A phone shows Month, Views and Engagement. These, and the
  Runs table's, go by the middle's own width, as YT Channel Tracker's do
  (`tools.md`, "Runs").
- **Runs:** what changed since the run picked ("What changed since Nov 24",
  the day alone): posts, views, followers, and
  the profile's name, bio, link and category (Part 21). Then followers run by
  run as a line chart (Part 10), and every run with its kind and the posts it
  read. The chart's labels and each run's row say the day alone, which reads
  whole on a phone.
- **The Runs table** runs to the panel's edges, as the Months table does, and
  every heading sorts (Tyler, 1 Dec 2026: "the runs table needs to be edge to
  edge and header needs to be sortable"). It starts newest first, and the sort
  is kept in this browser (`content-ig-tally-runs`).
- **Sounds** (Part 12): the audio of the reels in the time picked, most used
  first, every heading sorting, with the account's own audio marked Original. One click shows the
  sound's reels on the right, and a reel there opens on a press.
- **The ⋮** (`record-menu.md`): the Account group's Project and Daily check
  (On, read every day, or Off, read every week), each picked at one press,
  with a grey sentence under the group on what Daily check reads. Then come
  Find formats, Save the top 5 to Vault, Open on Instagram and Delete. The
  sample has no Daily check and no Open on Instagram.
- **The right panel with no post open:** Notes, Details, Posts, then Formats it repeats.
  - **Details, General:** followers, following, posts on Instagram, category, link, bio, last
    run, project, saved
  - **Details, Numbers:** Reels, Carousels, Photos
  - **Details, Growth:** Followers with the forecast, and Engagement with the Bought followers
    warning
  - **Posts, Posting:** Gaps, Best time to post with "Days and hours in UTC" as its first line,
    Best length, "Reels, by their average views", and Caption length, "Reels' average views by
    how long their caption is"
  - **Posts, Top:** Top 5 reels, Top 5 carousels, Outliers, Paid and collabs
  - Formats it repeats, whose Find formats button says its price on the line
    under it, so the button fits the narrowest panel, or that the price could
    not be read ([price-before-you-press.md](price-before-you-press.md))
- **Card headings fit the narrowest panel:** what a heading used to say after
  its dot ("· UTC", "· Reels") is the card's first line (polish batch 10).
- **Link in bio** is a link, and breaks after a "/" or "." rather than inside a
  word (`address-text.tsx`).
- **Follower growth** in the Followers card reads "+1,500 since Nov 24", the
  same words as the list's panel. Before the second run it reads "Needs two
  runs"; with two runs or more and still no growth, because the runs could
  not read the follower count, it reads "Followers not read yet". The
  TikTok sample said "Needs two runs" after 4 runs until 5 Dec 2026.
- **A post on the right** (`ig-post-record.tsx`): a reel plays in Instagram's
  own embed, a carousel's slides step through, and a photo shows in
  Instagram's embed. The frame is as tall as Instagram says the post needs, so
  it has no scrollbar and nothing is cut off; in a panel too narrow for
  Instagram the whole post is shrunk to fit (`instagram-embed.tsx`, shared with
  IG Keyword Tracker). Its numbers sit in a box under it. The cards below are
  This post (with Posted, the day and the hour), Views run by run, Top
  comments, and for a reel or a carousel the Analyse section. The panel's
  header says the kind and the day, "Reel · Sep 17, 2026". Open on Instagram
  at its foot is words alone, so it fits.
  The cards sit flush, with no gap between them (Tyler, 24 Dec 2026: "remove the
  gap"), as in every other side panel.

## Reading Instagram

Since 24 Dec 2026 the tracker reads public accounts with no Instagram account
at all. A reading account is optional: it steps in when Instagram refuses a
read, or hides an account's posts from everyone signed out.

This doc said until then that a signed-in account was required, because every
profile was refused on 2 Oct 2026. On 24 Dec 2026 Instagram's own pages
answered again, from the Mac and from the live server through its proxy.

### Which way each read goes

`queueIgRead` in `src/server/content-app/ig-tracker/tallies.ts`, asking
`signed-out-way.ts`:

1. **With no account,** while the day's number has posts left, Instagram has
   not refused within the hour, and the proxy works.
2. **On a reading account,** when there is one and it has posts left of the
   tracker's own share.
3. **Neither:** the tally says why, and what to do.

- **Refused:** the login page, 401, 403, 429 or "Please wait a few minutes".
  No account is read this way again for an hour. Picking another proxy ends
  the rest at once.
- **Hidden:** some public accounts list no posts to anyone signed out, such as
  @torontolife and @blogto. An account with no posts looks the same, so the
  message says both. A hidden account goes straight to a reading account for a
  week (`hidden_until`). With no reading account, Run again still tries.
- **Older posts wait.** When the day's number is used up, Instagram refused or
  the line failed, filling in older posts waits an hour and tries again. It
  does not use up a reading account's posts, since all it needs is time. It
  goes to a reading account when the account is hidden, when these reads are
  switched off, or when Instagram changed its pages.
- **Older posts leave 125 of the 500** for accounts you click and for daily and
  weekly reads (`clickedReserve`: 130, or a quarter of a smaller day). Without
  it one big saved account would use the day up from midnight UTC. The number is
  mine, not Tyler's.
- **Two places in the older posts.** Instagram's page keys work only for the
  way that made them. So `signed_out_cursor` is the place with no account and
  `fill_cursor` is a reading account's. The one that takes over starts at the
  newest. With no account, a post already saved is passed without opening it.

### With no account

It runs on the worker, one account at a time for the whole app, with 0.4
seconds between pages. The read waits on the tally (`read_kind` set, no
`read_job_id`) until the tick claims it. The tick does not wait for it to
finish. A read cut off by a restart is let go after 15 minutes. One read stops
after 10 minutes or 160 pages and keeps what is in.

- **The files:** `signed-out-pages.ts` knows Instagram's pages,
  `signed-out-walk.ts` decides which to open, `signed-out.ts` runs a read and
  saves it, `signed-out-way.ts` holds the settings. All are in
  `src/server/content-app/ig-tracker/`.
- **Three kinds of page, and no one is enough.** The profile page has the
  profile and the list of posts, with no numbers. The list of reels has views,
  likes and comments. A post's own page has its date, likes, comments, sound,
  length and slides, and never its views.
- **A new post** has its page opened once. **A known reel** takes its numbers
  from the list of reels. **A known photo or carousel** is opened again while
  it is among the newest 24, or 12 on a daily check.
- **A read cut off part way** keeps what is in. Each page is read oldest first,
  so what is missing is always newer than what is saved, and the next run finds
  it. The place in the older posts stays, unless newer posts reach past the
  first page.
- **Pins:** the list of posts never says which are pinned. It is newest first
  apart from the pins, so up to three at the top that are older than one below
  them are taken as pinned. An account whose pins are also its newest posts
  shows none.
- **What it can't see:** how many posts the account has, its category, and
  whether a post is a paid partnership. Saved ones stay, and a new post gets no
  Paid mark. With no total, the line under the header reads "340 posts read,
  older ones still to come".
- **A number it can't see** never replaces a saved one.
- **Instagram's own numbers for its lists** (`LIST_QUERIES`) can change. A page
  with neither posts nor a refusal fails with "Instagram has changed its pages"
  rather than saving nothing.
- **What marks a page:** every page of Instagram's lists the names of its login
  and error pages. Only `"pageID"` says which page it is.

### The proxy and the posts a day

The ⋮ of Projects, under Behaviour, under Instagram, "Read with no account":

- **Read Instagram through:** one of the saved proxies, or No proxy. Bad and
  expired ones are left out. The live server's own address is refused by
  Instagram, so there it needs a proxy.
- **Until one is picked,** the only working proxy is used when there is exactly
  one, and it becomes the pick with its first read. On this computer, with none
  or several working, reads go out with no proxy.
- **On the live server a read never goes out from the server's own address**
  unless No proxy was picked. With no working proxy, or when the pick goes Bad,
  expires, fails its last test or is deleted, these reads stop and say so.
- **Posts a day read with no account:** starts at 500, up to 5,000, and 0
  switches it off. Every page asked for counts as one: a post's page, a
  profile, or a page of a list. The day ends at midnight UTC.
- **Data:** pages are asked for compressed. A post's page is about 165 KB, so
  500 are about 80 MB through the proxy.

### On a reading account

A browser profile signed in to a throwaway Instagram account that only reads
([ig-research.md](ig-research.md)).

- **The routine:** `instagram/account` in
  `docker/browser/routines/instagram.py`. It reads the profile when asked
  (`/api/v1/users/web_profile_info/`). Then it reads the account's posts a
  page of 12 at a time with Instagram's next-page key
  (`/api/v1/feed/user/<id>/`).
- **What each post keeps:** photos are kept. Each post keeps whether it is
  pinned, marked as a paid partnership with its brands, and posted together
  with other accounts.
- **Reading the newest posts:** the routine stops at a post already known
  once enough are in. A pinned post never stops it, because it sits on top
  whatever its age.
- **One read is one job:** `ig_account` on the browser program's queue, in a
  reading account's lane. The account is looked at before and after
  (`runIgRead` in `src/server/social/runner.ts`). The browser program allows
  230 seconds for it, and the app waits 240.
- **Its cost:** each read counts the posts it put in front of the reading
  account, against the tracker's own share of that account's day
  (`spendIgPosts` with the `tracker` pool).

### What each read costs, and the order

`src/server/content-app/ig-tracker/read.ts` and `schedule.ts`.

- **A first read** takes the profile and the newest 100 posts. The older
  posts are filled in later, from where its last page ended.
- **Run again and the weekly run** take the profile, then new posts until
  they meet a known one, and read the numbers of at least the newest 24
  again. Older posts keep the numbers of their last read, and a post's panel
  says when that was.
- **A daily check** (Part 16) takes the profile and at least the newest 12.
- **Filling in** (Part 3) takes older posts from the saved page key, 60 at a
  time. It adds no run. It ends once Instagram says there is no older post.
- **No read takes more than is left** of the day's number with no account, or
  of the tracker's share on the reading account that runs it.
- **The tick** (`content-ig-account-tracker` in `src/app/server-options.ts`)
  queues at most one read a person at a time, and only while the tracker has
  posts left today.
- **The order each day:** accounts pasted together and not read yet come
  first. These were pressed, so they read whether or not background reads
  are on. Then a project's accounts asked for with Get new posts or at its
  time each day, on the same terms. Then daily checks, then weekly runs, then
  filling in, oldest tally first.
- **Background reads:** daily checks, weekly runs and filling in run only
  with `VIRAL_WATCH_ENABLED=1`.
- **After a failed read:** the tally waits an hour before the tick tries it
  again. After Instagram said there is no such account, or that it is
  private, it waits a week, since asking every hour would spend a read on an
  answer that will not change (`read_wait_until`). Run again pressed reads at
  once whatever the wait.
- **A job that ends without writing** lets go of its tally with the job's own
  words. That covers a job given up after its last try or cancelled on the
  Jobs list.

**A worked count,** on one reading account's 100 a day. 10 accounts read weekly
at about 24 posts each come to 240 a week, about 35 a day. 3 daily checks at 12
each are 36 a day. That is 71 of the tracker's 100, leaving 29 a day to fill
in. With no account the same sum starts from the 375 that older posts may use,
leaving 304. A 5,000-post account
then takes about 170 days to read whole: 4,900 older posts over 29 a day. If
it were the only account tracked, it would take 50 days. The Posts tab shows
the progress under the header, such as "340 of 820 posts read, rest by
Thursday". The days count this account's posts left plus those of every
saved account ahead of it.

### The tracker's own number (Part 4)

- **Where it is set:** the ⋮ of Projects, under Behaviour, under Instagram, "Of those, IG
  Account Tracker's posts a day". It starts at 100 and runs from 0 to the
  whole day (`saveIgTrackerPostsPerDay` in
  `src/server/content-app/ig-research/readers.ts`).
- **It comes out of each reading account's day, not on top of it.** That way
  Instagram never sees one reading account read more than its posts a day.
  At the starting numbers, the tracker reads at most 100 of a reading
  account's 200, and IG Research keeps the other 100. A second reading account
  doubles both.
- **This is my reading, not Tyler's.** He picked "Tracker gets its own
  number", and its option said "for example 100". Whether the number comes
  out of the day or adds to it was mine to choose, and it is written as mine
  in the task.
- **How each reading account counts:** `tracker_views` counts the tracker's
  posts on the same day as `views`, which counts every post. The tracker
  stops at its number, and IG Research stops at the day less the tracker's
  number.
- **IG Research's list:** "140 of 200 posts today" counts IG Research's share
  only.
- **When the day is lowered under the tracker's number,** the tracker has all
  of it and IG Research reads nothing. Each reading account says so in the
  Behaviour card, with where to lower the tracker's number.
- **Comments:** a post's comments read from the tracker count against the
  tracker's share (`pool: "tracker"` on the `ig_comments` job).

## The picks

- **Engagement rate (Part 8):** likes plus comments for every 100 followers,
  on each post, each kind, the account and each month. Posts whose likes
  Instagram hid are left out of the sum. The followers are the newest
  run's.
- **Rating by engagement (Part 9):** the best account is 10, half its
  engagement is a 5, and nothing goes under 1 (`igRatings`). The sample and an account with nothing read show
  "-".
- **Follower growth (Part 10):** every run keeps followers, following and the
  post count. The summary says the change since about a week ago: "+1,240
  since Nov 24", counted from the newest run at least six days older. Runs
  shows the chart.
- **Track this account (Part 11):** in IG Research, a find's ⋮ and an
  @creator keyword's panel open the poster's saved tally. With none, they
  start a new one, unsaved and filed under the research project's project
  (`trackIgAccount`). Tracking stays a press (Tyler, 29 Nov 2026: "tally
  channel is manually added").
- **Sounds (Part 12):** built from the reels already read, through IG
  Research's `soundsOf`. Nothing extra is read.
- **Paid partnerships and collabs (Part 13):** counted from Instagram's
  "Paid partnership" mark (`is_paid_partnership`), the brands named on it
  (`sponsor_tags`), and the accounts a post was made with
  (`coauthor_producers`). The last was seen on the real Instagram on 24 Dec
  2026. The first two are never shown to anyone signed out, so only a reading
  account can bring them.
- **Outlier posts (Part 14):** a post at 3 times its kind's usual or more,
  plays for reels and likes for the rest. The usual is the middle of the 20
  posts of its kind posted nearest to it, itself left out, and a kind needs
  5 posts with numbers (`outlierTimes`, which uses the rule YT Channel
  Tracker shares, `src/lib/content-app/outliers.ts`, where
  [tools.md](tools.md#outliers) says why it follows the time). Outliers first
  sorts by it.
- **Daily check (Part 16):** a switch in the ⋮. It is refused when the daily
  checks would need more than the tracker's posts a day: 12 posts a check. The
  500 with no account and the reading accounts' share are added up, so 500
  holds 41. The refusal says how many fit.
- **Pinned posts (Part 17):** marked Pinned, and sorted by their real date.
- **Days since last post (Part 18):** "Last posted 9 days ago" and the longest
  gap in the time picked. The list has Last posted.
- **Follower forecast (Part 19):** the pace of the last four runs carried on
  to the next round number, such as "100k by March". It needs two runs a day
  or more apart, and says "Not growing" when the pace is flat or falling. When
  the next round number is more than five years off it says "Barely growing"
  with no date, and a pace under one follower a day is said by the week.
- **Followers this week (Part 20):** a list column, "-" until there are two
  runs.
- **Bio and link changes (Part 21):** Runs lists what changed in the name,
  bio, link in bio or category. The link comes from the profile's website, or
  its first bio link when there is no website.
- **A post's plays run by run (Part 22):** each run that read a post keeps
  its numbers (`content_ig_tally_post_plays`). A post's panel lists them with
  the change from the run before. A post read only while older posts were
  filled in has none yet.
- **Best hour to post (Part 23):** the best day card adds the best hour, both
  in UTC. A kind needs 10 posts, and a day or an hour needs 2.
- **Caption length vs plays (Part 24):** the average plays of reels with
  short (under 50 letters), medium (50 to 300) and long (300 and over)
  captions. It needs 8 reels.
- **When a caption length wins:** a band is named only when its average beats
  the next band's by a quarter or more. Otherwise the card says "No clear
  winner". The quarter is my rule, kept as `CAPTION_LEAD`.
- **Bought followers warning (Part 25):** no published benchmark of
  engagement by account size could be cited. So an account is compared with
  the other accounts Tyler tracks in its size band: under 10,000 followers,
  10,000 to 100,000, 100,000 to 1 million, and over 1 million.
- **When the warning shows:** it needs 3 others in the band. Under a quarter
  of their usual engagement is flagged as possibly bought. The Engagement
  card says it is a guess, and that a real but quiet audience can look the
  same.
- **Bell on a new outlier (Part 26):** a weekly run or daily check that
  finds new posts at 3 times the usual rings the bell once. The bell reads
  "New outlier from @handle" and names the best post. Each post is named
  once (`outlier_rung_at`), and pressing the bell opens the post.
- **Analyse with AI, and Make a draft or a carousel (Parts 27 and 28):** a
  tracked reel or carousel is drawn as a find of the tally's project
  (`igPostAsVideo`). So IG Research's Analyse section works on it unchanged:
  Analyse with AI, Save to vault, Make a draft, and Make a carousel like it.
- **When the tally has no project:** the post's Ideas card has Pick a
  project. It files the tally under the project picked, so it is asked once
  (`vault-project.tsx`). A photo has no video to watch and gets none of these.
- **Read top comments (Part 29):** IG Research's Top comments card, the 20
  most-liked comments, kept for a day. A read counts as one post of the
  tracker's day.
- **Formats it repeats (Part 30):** the writer reads the captions, kinds,
  lengths and numbers of the 24 best posts, and watches nothing. It names up
  to 5 formats seen in two posts or more, each with its parts and the posts
  it was seen in.
- **Formats on the tally:** they are kept on the tally, so opening it again
  costs nothing. The price is on the button. Save to Formats puts a format
  in the person's Formats on the Viral row, which belong to the person, not
  a project. It counts against the project's AI spend limit when the tally
  is filed under one.
- **Save the top 5 to Vault (Part 31):** in the ⋮. It saves the 5 best posts
  of the kind and time showing to the project's Vault, skipping ones already
  there. Nothing pops up when it works; a post that could not be saved is
  named in the error toast.

## The sample

"Sample: Desk Stretch Daily", @sample.deskstretch
(`src/server/content-app/ig-tracker/sample.ts`):

- **Its posts:** 64 reels, 20 carousels and 9 photos over the year before it
  was made, with three named sounds and the account's own audio.
- **Its marks:** a pinned reel, paid partnerships with @deskco, and a collab
  with @posturelab.
- **Its runs:** four weekly runs from 41,200 to 45,600 followers, with the
  link in bio changed at the newest, and every post's numbers at each run
  after it went up, so Plays run by run shows lines on any post.
- **How it is made:** once per person, the first time the list is read. It is
  never read, Run again and Find formats refuse it, and once deleted it stays
  deleted.

## What is proved, and what is not

- **Proved by hand-written answers:** the routine's reading of Instagram's
  answers. That covers photos, pins, paid partnerships, collabs, the profile,
  paging, and stopping at a known post that is not pinned. The tests are in
  `docker/browser/test_instagram.py`, 14 of them new.
- **Not proved against the real site:** those answers were written by hand in
  the shape Instagram's web data is known to have, not captured from
  Instagram. The first read with a throwaway account is the real test.
- **Not proved yet, on the real Instagram:** the profile read (followers,
  bio, link, category, pinned posts), paging past 12 posts with the
  next-page key, and the paid-partnership and collab fields.
- **The browser image must be rebuilt** with `npm run build:social-browser`
  before the browser program can run `instagram/account`.
- **Proved on the server:** `src/server/content-app/ig-tracker/ig-tracker.test.ts`.
  It covers first reads, the tracker's share, runs, the bell, filling in,
  missing and private accounts, several at once, the tick, daily checks,
  Track this account, comments, and the sample.
- **Proved for the sums:** `src/lib/content-app/ig-tracker/ig-tally.test.ts`,
  the worked count included.

## The tables

`drizzle/0271_content_ig_account_tracker.sql`, applied locally and owed live
at the next deploy:

- `content_ig_tallies`: one account tallied by one person, with
  `read_wait_until`, when the tick may next read it.
- `content_ig_tally_runs`: each run's followers, totals and profile words.
- `content_ig_tally_posts`: every post read, with the numbers of its last
  read.
- `content_ig_tally_post_plays`: a post's numbers at each run that read it.
- `content_ig_tally_sample_made`: whether a person's sample was made.
- `content_ig_settings` gains `tracker_posts_per_day`.
- `content_ig_readers` gains `tracker_views`.

`0322`, applied locally and owed live: `content_ig_settings` gains
`signed_out_proxy`, `signed_out_posts_per_day`, `signed_out_views`,
`signed_out_views_on` and `signed_out_paused_until`, and `content_ig_tallies`
gains `signed_out_cursor` and `hidden_until`.

`0317`, applied locally and owed live: `content_ig_tallies` gains `pinned_at` and
`notes`, and `content_ig_tally_posts` gains `kept_on_top_at`. TikTok accounts use
the same columns.
