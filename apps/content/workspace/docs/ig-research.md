# IG Research (on screen: IG Keyword Tracker)

On screen the tool is called **IG Keyword Tracker**: its link in the Research
block, its heading and every sentence that names it (Tyler, 3 Dec 2026: "the
"IG research" link should be renamed to "IG keyword tracker"", written in
the same capitals as YT Channel Tracker and IG Account Tracker). Its address
keeps `tool=ig-research`, and the code, its tables and this file keep the old
name, so a saved link still opens it.

IG Research is the second tool of the Research block, under YT Channel Tracker.
It is Research taken out of a project's page and made a tool of its own that
reads Instagram alone. It has its own list of research projects. You make one,
type its keywords, and it finds reels and carousels for them on Instagram.

Tyler, 30 Nov 2026: "I want to take out the research feature from project into
a tool. We keep everything currantly and add a new dashboard that list
projects. The flow would be: Create project > enter keywords. This feature now
focus on instagram only. Remove all other socials". On 29 Nov 2026 he had taken
Instagram out of Research "until we build a better standlone one later". IG
Research is that one. The task is `workspace/tasks/Tools/02-ig-research.md`.

## Tyler's rules

His answers of 30 Nov 2026, in his words:

- **The tool's name:** "IG Research".
- **Who reads Instagram:** "Spare account in a browser". A throwaway Instagram
  account signed in to one browser profile, which only reads and never posts.
  It breaks "Instagram runs on a phone only" for that one reader, and he picked
  it knowing that.
- **Whose projects:** "Its own, filed under a project". A research project is
  made in the tool and can be filed under one Content project.
- **New project:** "One window, searches on Create".
- **Creators:** "In the keyword box". One box takes a word, a #hashtag or an
  @handle.
- **The daily limit:** "200 a day".
- **Top comments:** "On a press".
- **His picks:** Hashtags as keywords, Paste a reel link, Watch creators,
  Carousels too, Hashtags that win, Keywords tab, Sounds, Top comments on a
  reel. Shown and not picked: IG Account Tracker, Run a flow on a reel.

## Where it is

- **The row:** IG Research in the Research block on the Projects dashboard's left
  panel (`TOOLS` in `src/lib/content-app/channel-tracker/tools-search.ts`). It
  opens at `/admin/projects?tool=ig-research`. Pressed again from inside a
  research project, it goes back to the list.
- **A guest** sent from the Project app has no Research block, as before.
- **The old address,** `/admin/projects/<id>/research`, opens IG Research on
  the research project filed under that project, or on the list when there is
  none (`projects_.$projectId_.research.tsx`).

## The list of research projects

`research-list.tsx` in `src/components/content-app/ig-research/`.

- **Columns:** the research project's name, its Project, Keywords, Found, New
  and Last search. Each column comes in at the width where it fits, as the
  tally list's do. Under the name it says the Content project it is filed under,
  or "No project", or "Sample".
- **One click** shows it on the right: what it found, its daily re-check, and
  how much the reading accounts may still read today, such as "140 of 200
  posts today". **A double click** opens it (`one-click-two-clicks.md`).
- **Pin,** beside the bin or on a right click, keeps a research project on top
  ([Pins](tools.md#pins)), in `viral_projects.pinned_at`.
- **The header:** search as an icon, the project dropdown (every project, filed
  under none, or one project; a folder icon alone on a phone), New project,
  and Select in the ⋮ with Delete. Keywords waits for a 1,024px middle, so the
  research project's name reads whole at 1440.
- **The right panel** says, with no reading account, where to add one:
  "Settings → Behaviour" is a link, as it is inside a research project.
- **Deleting** a research project takes its keywords and finds. Vault ideas
  saved from it stay in their project's Vault.

## New project

The New project dropdown under the header's one primary button holds the
three fields Tyler asked for in one place: Name, Keywords, and Project, the
Content project to file it under, opening on the one picked last.

- **The grey examples** begin "For example", in a lighter grey, so an empty
  box never looks filled in (polish batch 12).
- **Keywords** take several at once, one a line or split by commas
  (`splitKeywords` in `src/lib/viral/instagram.ts`). A word that can't be a
  keyword (a hashtag with a space, a handle too long) refuses the whole window
  with a sentence, so nothing is half made.
- **Create** makes the research project, opens it, and asks a reading account
  to read every keyword at once.
- **With no reading account,** the project is still made, and the screen and
  an error toast say why nothing was read, with where to add one.

## One research project

`research-screen.tsx`. It opens at `&research=<id>`, with the Projects
dashboard's left panel unchanged.

- **One header:** the arrow back to the list, the tabs Found videos, Hooks,
  Keywords and Sounds, the search icon, the Reels or Carousels dropdown on
  Found videos, Filter, Grid and List, Views, + Add, and the ⋮. Under a
  1,024px header the tabs are one dropdown, as a tally's are. On a phone
  each dropdown is its icon alone: Found videos a list of videos, Hooks
  quote marks, Keywords a hash, Sounds a note, and Reels a film. Found
  videos shared the film with Reels until 5 Dec 2026, so at 390 the two
  looked the same.
- **Found videos counts the rows it shows,** after Reels or Carousels, the
  search and Filter: "Found videos 12" stood over 10 reels (polish batch 12).
- **Grid and List** are two buttons after Filter on Found videos, as a tally
  has them; they were Filter's "Show as" (polish batch 12). Card size stays in
  Filter while the grid shows.
- **One ⋮, last** (Tyler, 1 Dec 2026: "The found videos header has two 2 dot
  dropdown instead of one"). On Found videos its first row is Select, which
  the list's own ⋮ held before the two became one.
- **The ⋮** (`research-menu.tsx`, drawn as `record-menu.md` says): the
  Research group's rows, each saving itself: Name, Project, Your topic while
  it is filed under no project, Posted within, Minimum views, Minimum score,
  the AI spend limit, Daily re-check (On or Paused) and the creators hidden
  from it. A typed number saves when its box is left or Enter is pressed; one
  out of range is said in the error toast and not saved. Then Select while
  Found videos shows, and Delete. Country, Language and Videos (Shorts or long)
  went: they were YouTube's.
- **What stayed from Research:** the score and its sorts, New and the dimmer
  opened title, Rising fast, Fits the topic, the Followers filter, hiding a
  creator, saved views, Grid and List, the right panel's cards, Analyse with
  AI, Save to vault, Make a draft, and Same idea, other creators.
- **Everything on a find's right panel is a folding card** (`PanelCard`),
  the same card as Numbers and Details, so all of them follow Settings →
  Styling → Panel cards. Top comments was the one card of another kind, and
  the download's progress, the AI's progress and the pick between two
  analyses sat loose under the cards; they are in cards called Download and
  Analysis. A Vault idea saved before any analysis says so in an Analysis
  card. Tyler, 1 Dec 2026: "the comments is not using stardard foldable card.
  Make sure everything else needs to be in cards too".
- **The Creator column** names who posted each find, their @handle. It no
  longer opens a tally, and Tally this channel left the ⋮.
- **Every heading sorts** (Tyler, 1 Dec 2026: "Every table header should be
  sortable"): Post sorts by title and Creator by @handle, A to Z first, as
  Filter's Sort by also offers (`title`, `creator` in `VIRAL_SORTS`).
- **The title keeps its room:** each number column is as wide as its figures
  and waits for a wider middle than before, so at 1440 Post shows Creator,
  Score, Rising, Views, Outlier and Fits beside a title of about 40 letters.
  "The 30 second stretch that fixed my back" read "The 30 second..." (polish
  batch 10).
- **Views, not plays** (Tyler, 1 Dec 2026: "Plays should be changed to
  Views"): Views and Views a day in the list, a hook's "2.4m views",
  Minimum views in the ⋮, Typical views on Keywords, and a sound's Their
  views. The stored fields keep their names.
- **Track this account** is in a find's ⋮, and on an @creator keyword's
  panel. It opens the poster in IG Account Tracker: its saved tally, or a new
  one filed under this research project's Content project
  ([ig-account-tracker.md](ig-account-tracker.md), Part 11). A sample's
  made-up creators have none.
- **A number Instagram does not give shows "-",** never 0. A carousel has no
  views, and Instagram hides the counts on some posts.
- **The address** holds every choice with keys of its own where another part
  of the dashboard uses the word: `ig` is the tab, `saved` Filter's Show,
  `media=carousel` the Carousels choice, `src` search or pasted, `sound` a
  sound picked on Sounds (`readIgSearch` in `src/lib/content-app/ig-research.ts`).

### Where its ideas go

A find's "In vault" is looked up in the filed project's Vault, so it stays
after a reload, and Save to vault reads the find's title and numbers from the
research project filed under that project. On the Viral row's Hooks, a hook
from IG Research opens in its research project, and its Make a carousel goes
to the project the research is filed under.


Save to vault, Make a draft and Make a carousel go to the Content project the
research project is filed under, because a Vault is a project's. Filed under
none, the first of them asks which project, and the research project is filed
under the one picked, so it is asked once (`vault-project.tsx`). Scripts are
written for the filed project's description; with none, for the research
project's own Your topic.

## Keywords: words, #hashtags and @creators (Parts 7, 9 and 12)

One box takes all three (`keywordKind` in `src/lib/viral/instagram.ts`):

- **A word** uses Instagram's keyword search.
- **A #hashtag** reads that hashtag's top posts. "#MealPrep" and "#mealprep"
  are one hashtag, and adding it twice is refused.
- **An @creator** reads that creator's newest posts, up to 12 a read, once a
  day. A creator's first read marks nothing New. Their reels become their
  usual for the Outlier figure, with no read spent on it.
- **The Keywords tab** lists every keyword with its Kind, Found, Typical views
  (the middle number of its finds' views), its Best reel, up to 320px wide,
  and its Last search.
  One click shows it on the right with its five best finds and Search again
  and its bin. A double click opens Found videos narrowed to it. It took the
  Keywords dropdown's place.
- **A research project holds up to 20** keywords, hashtags and creators.

## Hashtags that win (Part 11)

The panel on the right of the Keywords tab while no keyword is open, headed
"Best hashtags" so its name fits: the
hashtags in at least two of the best quarter's captions, by views, that the
rest use less. Each hashtag has a line of its own, whole, with how often and
Add under it. It needs 8 finds with their views, as the tally's title words
need 8 videos (`hashtagsThatWin`). Each has Add, which makes it a keyword and
reads it; one already a keyword says so.

## Reels and carousels (Part 10)

- **The dropdown** after the search icon picks Reels or Carousels, Reels first.
- **A reel** plays on the right in Instagram's own embed, which costs no
  reading account a post, in the frame IG Account Tracker uses
  (`instagram-embed.tsx`). A saved copy plays from storage instead.
- **A carousel's card** is its first slide with how many slides it has. On the
  right its slides step through with arrows. Single photos are skipped.
- **A carousel's footer** has Save to vault and **Make a carousel like it**,
  with its price on the button. Analyse with AI is a reel's button.
- **What the AI reads to write it:** the caption and how many slides there
  are. The slide pictures are not read: the carousel writer takes words alone.
  This is less than Part 10 asked for.

## Sounds (Part 13)

The Sounds tab lists the audio the found reels use: its name, who made it,
how many found reels use it and their views added up, most-used first. A
reel's own audio is listed under its creator and marked Original. One click
shows the sound's reels on the right, each row inside the panel with its
views at its end; a double click opens Found videos
narrowed to it. Nothing is read for it: it comes from the reels already found
(`soundsOf`).

## Top comments on a reel (Part 14)

The Top comments card has **Read comments**. Pressed, it asks a reading
account for the 20 most-liked comments, which counts as one post of its day.
They are kept for a day, so opening the post again costs nothing. Comments
switched off says so. The sample shows four made-up comments
(`src/server/viral/comments.ts`).

## Pasting a reel link (Part 8)

+ Add → Paste a link takes one Instagram reel or post link. YouTube, TikTok, a
profile and any other site are refused with one sentence saying what works
(`pasted-links.ts`). The phone's Share to Content page takes the same links and
puts them in a research project. The link is downloaded with yt-dlp, as before.

- **Measured, 30 Nov 2026, from this machine with no login:** yt-dlp read a
  public Instagram post's details ("There is no video in this post" for a
  photo). A real reel's code could not be found from a signed-out page, so a
  reel download is **not measured**. If Instagram refuses it, the download
  fails with yt-dlp's own words on the find.

## The reading accounts (Part 3)

`src/server/content-app/ig-research/readers.ts`, copied from X's search
accounts.

- **Settings → Behaviour, under Instagram:** add a browser profile, sign it in
  to a throwaway Instagram account in its browser window on the Anti Detect
  dashboard's Profiles, and it starts reading (`ig-behaviour-card.tsx`).
- **It never posts.** A profile holding an account of any network can't be
  added. A profile that reads Instagram can't hold an account, be the reader,
  or search X or LinkedIn, and the other way round.
- **Looked at before and after every read.** Signed out, signed in as one of
  your Instagram accounts that posts, or held up by Instagram (a challenge, a
  suspended account, "please wait a few minutes"), it is stopped for the rest
  of the day with the reason, the bell rings once ("Instagram reading account
  stopped:"), and the read is refused.
- **200 posts a day** to begin with, from 20 to 2,000 in the same section. Each
  read counts the posts it put in front of the account. The three numbers in the
  section save 0.7 seconds after typing stops, or at once when you leave the
  page (`useSavedNumber`); one Content refuses goes back to the last saved.
  At the number it reads
  nothing more until midnight UTC.
- **Instagram asking it to wait** stops it for the day; nothing it read then is
  kept, and the read is tried again 15 minutes later on another reading account.
- **Several take turns,** the one that has seen the fewest posts today first,
  counting reads already waiting in its lane.
- **IG Account Tracker needs none** since 24 Dec 2026: it reads public accounts
  with nobody signed in. It uses a reading account for what Instagram hides that
  way, out of its own share of each
  reading account's day (Tyler, 1 Dec 2026: "Tracker gets its own number";
  [ig-account-tracker.md](ig-account-tracker.md)). The share is set in the
  same section, "Of those, IG Account Tracker's posts a day", and starts at
  100. It comes out of the day, not on top of it, so IG Research reads from
  the rest: 100 of 200 at the starting numbers. The research list's "140 of
  200 posts today" counts IG Research's share. Each reading account in the
  Behaviour card says how many of its posts today were the tracker's.
- **No reading account, no search.** Instagram shows its search to nobody signed
  out. A search pressed with none is refused at
  once with one sentence naming Settings → Behaviour, and a research project
  says under its header "No Instagram reading account yet, so nothing is
  read", with a link to Settings → Behaviour. While a keyword waits, the
  screen reads itself again every 3 seconds; with no reading account it does
  not, since nothing will be read.
- **The browser image must be rebuilt** for any of this to run:
  `instagram.py` is only inside the `promo-browser` image once it is built
  again with `npm run build:social-browser`, and the browser program then
  picks the reads off the queue.
- **Each read is a job** on the browser program's queue (`ig_search`,
  `ig_comments`, `ig_same_idea`; `runIgRead` in `src/server/social/runner.ts`),
  so it shows on the Jobs list and a keyword waits as "Waiting to be read".
- **What the browser does:** `docker/browser/routines/instagram.py` asks
  instagram.com's own data addresses from inside the signed-in page: a keyword
  search, a hashtag's top posts, a creator's newest posts, and a post's
  comments.
- **What was proved:** the reading of Instagram's answers, in
  `docker/browser/test_instagram.py` (19 tests), against answers **written by
  hand in the shape Instagram's web data is known to have, not captured from
  Instagram**. The addresses themselves have never been asked with a real
  signed-in account. The first read with a throwaway account is their test. A
  read sound in Sounds is from the reels found; there is no separate read of a
  sound's own page.

## The daily re-check and its bell

`dailyRecheckTick` in `src/server/viral/daily-checks.ts` (Tyler, 4 Nov 2026:
"Daily, with a bell"). Each research project's keywords are read again once a
day, the longest waiting first, and when the run ends the bell rings once
naming the new finds above its minimum score.

- **It leaves 60 of the day's posts** for searches you press, counting the reads
  already waiting (`RECHECK_RESERVE`).
- **Pause the daily re-check** in the ⋮ skips a research project. Samples are
  never re-checked.
- **It runs only with `VIRAL_WATCH_ENABLED=1`,** so a developer's machine never
  reads on its own.

## Same idea, other creators

In a find's ⋮. The AI reads the caption, and what is said once it is broken
down, and writes one Instagram search line, about 1 cent. The line is then read
on a reading account like a keyword and counts toward its day. The original's
own creator is left out. The screen waits for the read and fills when it lands.

## Overview's Found today

Lists each research project's finds of the last 24 hours and opens the
research project in IG Research (`readFoundToday` in
`src/server/content-app/widgets.ts`).

## The sample

"Sample: Desk workouts", given once per person the first time the list is
read, with ten made-up reels and two carousels, two sounds and two
creators' own audio, hashtags in their captions, three keywords and one
broken-down reel with its analysis (`src/server/content-app/ig-research/sample.ts`). It refuses to read
Instagram and to take keywords, and once deleted stays deleted. A new account's
sample Content project gets it filed under it, with a Vault idea from its reel.

## What went from Research

- **YouTube, X, Reddit and LinkedIn.** Research's YouTube keyword search, its
  Outlier reads and YouTube comments; the X, Reddit and LinkedIn sources and
  posts, their right panel, Save to vault on a post, and the reads Promote ran
  for Research on both sides of the link, with their job kinds and the
  `viral-social-watch` and `viral-search` workers
  (`drizzle/0270_content_research_other_socials_removed.sql`). Vault ideas saved
  from them stay, and Write a post for Promo stays.
- **Research on a project's page:** the Research tab, the ⋮'s Research and
  Socials tabs, and Filter's Social row.
- **What stayed for YT Channel Tracker:** the YouTube key and units on
  Settings → YouTube, and the calls in `src/server/viral/youtube.ts`.

## The tables

`drizzle/0269_content_ig_research.sql` and `0270`, both applied locally and
owed live at the next deploy:

- `viral_projects` gains `kind` (`home`, a Content project's own row holding its
  Vault and hooks, or `research`) and `content_project_id`, which a deleted
  Content project empties. `adoptLooseParts` never turns a research row into a
  Content project.
- `viral_project_results` gains `kind`, `slides`, `caption` and the sound
  columns; plays may be empty.
- `content_ig_readers`, `content_ig_settings` and `content_ig_sample_made` are
  new.
- Every project's socials became Instagram, and what YouTube, X, Reddit and
  LinkedIn found was deleted: Content is not live.
