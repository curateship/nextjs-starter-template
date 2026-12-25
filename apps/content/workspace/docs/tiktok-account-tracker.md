# TikTok Account Tracker

The Research block's fourth tool: IG Account Tracker on TikTok. It follows
TikTok accounts the way IG Account Tracker follows Instagram ones, with the
same screens: the Projects table, a project's accounts, one tally with Posts,
Months, Runs and Sounds, Save, Run again, the time dropdown, Compare,
outliers and their bell (Features task Part 3,
`workspace/tasks/Features/01-content-features.md`). Everything
[ig-account-tracker.md](ig-account-tracker.md) says of a tally holds here
unless this page says otherwise.

## Tyler's rules

- How it reads: "yt-dlp, phone if blocked" (4 Dec 2026).
- No money columns: TikTok has no CPM the app knows.
- A sample tally for each person, made up, as the other trackers have.
- Not in it: a TikTok keyword search (not picked).

## Where it lives

- **One set of tables.** A TikTok account is a tally in IG Account Tracker's
  tables, told apart by `network` (`drizzle/0277`). Its screens are IG
  Account Tracker's own, reading the words they show from `TRACKER_WORDS` in
  `src/lib/content-app/ig-tracker/ig-tally.ts`, so a change to one tracker's
  screens reaches both.
- **Its address:** `/admin/projects?tool=tiktok-account`. Its saved list,
  Projects table, sample and remembered sort are its own; IG Account
  Tracker never shows a TikTok account, nor the other way round.
- **Pins and Notes** are the other trackers' own ([Pins](tools.md#pins),
  [Notes](tools.md#notes)), on accounts and on videos.
- **Paste:** an @handle, a plain handle or a profile link
  (`tiktok.com/@handle`). A video's link is refused with a sentence.

## New videos

A project's page has **Accounts** and **New videos**, the second being IG
Account Tracker's New posts under TikTok's word
([New posts](ig-account-tracker.md#new-posts)), with **Get new videos** and
**New videos every day** in the ⋮. Three things differ:

- **There is no number for the day.** TikTok is read by the worker, out of no
  account's day, so no account waits for tomorrow and a time each day is never
  refused.
- **Pictures are upright,** since every post is a video.
- **When only a phone could read,** no new videos come in, because a phone sees
  no video it was not given. The line under the header says so and names the
  accounts: "TikTok refused the server, so a phone read @a. A phone finds no
  new videos, only new numbers for the ones already here." It goes once the
  server reads the account again (`phone_read` on the tally).

## How an account is read

- **yt-dlp first, on the worker**, with no account and no key
  (`src/server/content-app/ig-tracker/tiktok-read.ts`). One quick read of
  the account's video list gives each video's views, likes, comments, date,
  length, caption, cover and sound. Measured on 4 Dec 2026: the newest 100
  videos of @tiktok in 11.5 seconds.
- **What each read takes:** the first read the newest 100 videos, Run again
  and the weekly run the newest 24, a daily check the newest 12, and filling
  in the next 60 older ones a pass until the oldest is read.
- **A read waits on the tally**, not as a job. The worker's tick
  (`content-tiktok-account-tracker` in `src/app/server-options.ts`) starts one
  waiting read a pass and does not wait for it. A read pressed (Tally an
  account, Run again) always goes, as does one a project asked for (New
  videos, above); daily checks, weekly runs and filling in are queued only with `VIRAL_WATCH_ENABLED=1`, as every background read is.
  A worker read that never finished lets go of its tally after 15 minutes.
- **A phone when TikTok refuses.** When yt-dlp is refused, the read goes to
  the person's oldest TikTok account on a phone, as a `tiktok_account` job.
  The phone opens the account's profile in the TikTok app by its link, reads
  its followers, following and video count off the screen, and opens each of
  the newest 24 known videos by its link for their numbers
  (`tiktok/read_account` in `rack/promo_rack.py`). It only reads: nothing is
  followed or liked. A phone sees no video it was not given, so a phone read
  finds no new videos; the next yt-dlp read does. With no TikTok account on a
  phone, the tally says so and waits an hour before trying again.
- **No such account** says so on the tally, and the tick leaves it a week.

## What is different from Instagram

- **Videos only.** Every TikTok post is a video, kept as a reel and called a
  video on screen. There is no Reels / Carousels / Photos picker, no Carousels
  or Photos column, and no Paid and collabs card. Runs says "3 more videos"
  and "views on videos", Compare says "Videos a week", and a format saved from
  a TikTok account reads "@handle on TikTok" (`TRACKER_WORDS`). Formats saved
  before 24 Dec 2026 keep "on Instagram".
- **Followers.** No read without a phone sees an account's followers, so
  Followers shows "-" until a phone has read them, and the tally's account
  card says why. A later yt-dlp read keeps the last followers a phone read.
- **Engagement is per 100 views**, likes plus comments over views, since
  followers are mostly unknown. The Rating, 1 to 10, rates that against the
  other TikTok accounts on the list. There is no Bought followers warning.
- **Sounds.** A video's sound is its track; "original sound" is the
  account's own.
- **The bell** rings "New TikTok outlier from @handle" for a new video at 3
  times the account's usual or more, once a video, as Instagram's does.
- **A video plays** in TikTok's own embed on the right. TikTok can refuse it
  for a while after many reads ("Watch this video on TikTok"); Open on TikTok
  still opens it.

## Not proven yet

- The phone read has not run on a real phone: its server side is tested with
  a stand-in answer, and the rack's routine with the rack's own tests.
- yt-dlp has read real accounts from this Mac; the worker's own yt-dlp has
  not read TikTok yet.
