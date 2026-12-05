# A post's views over time

Every network that reads a post's views keeps one reading a day, so a post
shows whether it is still growing. Until 4 Dec 2026 each read overwrote the
last, and only the newest number was known (Features task Part 2,
`workspace/tasks/Features/01-content-features.md`).

## What is kept

- **Which posts:** your own YouTube uploads, Instagram, TikTok and Threads
  posts, and X posts. Reddit and LinkedIn posts have no views to read, and
  Medium keeps its articles' readings in its own table
  ([medium/articles.md](medium/articles.md)).
- **When:** whenever the network reads the post's numbers. YouTube and the
  phone apps read them on the account's daily visit, X when its post is
  checked. Nothing extra is read for this.
- **One reading a day.** A second read on the same day replaces the first,
  so each day keeps its last. A read that found no views keeps nothing.
- **Where:** `content_post_view_days` (`drizzle/0276`), one row for a post's
  network, its row in that network's own table and the day (UTC). The
  readings are written by `recordViewDay` in
  `src/server/content-app/post-view-days.ts`, beside each place that writes a
  post's views: `youtube/run.ts`, `phone-apps/health.ts` and `x/replies.ts`.

## Where it shows

Tyler, 4 Dec 2026, picked the "Archive item's right panel" alone.

- **An Archive item's Posted card** on a project's Content, under the list of
  where it went out: "Views, day by day", a line for each post whose views
  are read, with a key under it naming each line by network and account.
  The lines are shades of the one chart colour, every other shade when there
  are three or fewer, so two lines never look alike.
- **Before two days of readings**, which is every item until its posts are
  live and read, the card draws a sample week of an Instagram and a TikTok
  post, with a dashed "Sample" badge and "Not this item's views. Its own line
  draws here once its posts' views have been read on two different days."
  The sample is drawn in the browser and never saved (Tyler, 4 Dec 2026:
  "dont see the views line").
- **The chart** is the one day-by-day line chart the X account card and a
  Medium article draw (`DayLines` in `src/components/social/day-lines.tsx`),
  so all three look and behave alike. The numbers up its side are the app's
  short counts, "3.6k, 2.7k, 1.8k, 900, 0"; they read "3600, 2700, 1800"
  until 5 Dec 2026.
- **The Posted list** says an X post's views now too, as it said YouTube's
  and the phone apps'.

## The Results widget

The Projects dashboard's Results widget adds each project and network's
views first on its line, "YouTube · 1,240 views · 30 likes · 4 replies"
([projects-dashboard.md](projects-dashboard.md)). They are every view the
network's last reading counted on the posts sent in the period: YouTube's
uploads, the phone apps' posts, X's posts and replies, and Medium's
articles. Reddit and LinkedIn read no views, so their lines have none
(`views` is null in `src/server/social/results.ts`).
