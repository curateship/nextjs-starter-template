# Research: the block of small tools, and YT Channel Tracker

The **Research** block on the Projects dashboard's left panel holds small tools,
one row each: YT Channel Tracker, IG Research ([ig-research.md](ig-research.md))
and IG Account Tracker ([ig-account-tracker.md](ig-account-tracker.md)), YT
Channel Tracker made for Instagram with the money taken out. In **YT Channel
Tracker** you
paste a YouTube channel and it counts the channel's long videos, Shorts and
live streams, and the views each side got. A tally can be saved, run again,
compared with other channels, and turned into an estimate of the money the
channel made. Since 29 Nov 2026 it is also where Research's Creators went:
a channel a project followed is a tally here.

Tyler, 28 Nov 2026: "Create a new block called "Tools" what this block does
is that it has various mini tools. The first tool is that I want to enter a
youtube url or username and the tool can tally how many videos are in long
form and how many short form. It can also tally how many views are long form
and how many are from short form and results can be saved." The 28 parts and
his answers are in `workspace/tasks/Tools/01-tools-block-yt-channel-tracker.md`.

The block was called **Tools** until 3 Dec 2026, when it was renamed Research
and the editors got a block of their own above it (Tyler: "2 blocks. One
called "Editors" the other renamed to "Research""; [editors-block.md](editors-block.md)).
Only its name changed. Its stored node is still `contentTools`, its
`sections.toolsBlockAdded` flag and its `?tool=` addresses stay, and the four
messages that pointed to "the Tools block" now say "the Research block".

## Tyler's rules

- **The tool's name:** "YT Channel Tracker".
- **Where the block is:** on the Projects dashboard's left panel, straight
  under Dashboards, and still there inside a project.
- **Saving:** "A Save button". A tally shows first and is kept only once Save
  is pressed.
- **The money:** "Add a manual CPM and app can tally money made excluding the
  minimum YT requirement to monotization", then "long is 8000 hours now with
  the new yt requirement". One CPM for long videos and one for Shorts, typed
  on each tally.
- **How much of a long video is watched:** a box on each tally, starting at
  5 out of 100, from Tyler's own 50-minute video with 180 views and 7 hours
  watched (420 minutes over 180 views is 2.3 minutes a view).
- **Live streams:** their own pile, and in the money they "Use the long CPM".
- **Weekly:** "Every saved tally" runs again by itself once a week.
- **Runs:** "Every run" is kept.
- **The time dropdown:** "Filter most viewed videos within a certain time
  like last month, last 3 month, last 6 month". One dropdown for everything,
  starting on All time.
- **Filed under a project:** "Tally this channel" from Research filed the
  tally under that project. It went on 30 Nov 2026 with Research's YouTube
  search ([ig-research.md](ig-research.md)); Tally a channel's project picker
  files a tally.
- **Guests** sent from the Project app get no Research block.

Tyler, 29 Nov 2026, after it was built:

- **Creators folds in:** "it make sense to combine the creators dashbboard
  into the Yt channel tracker dashboard".
- **YouTube only:** "It actually doesnt make sense for the "creators" tracker
  to track IG and Tiktok as well as youtube because each platform has
  slightly different metric. I think we should remove the tiktok and IG
  tracking for now until we build a better standlone one later", then "we
  should focus on YT onnly and anything IG and Tiktok related gets removed".
  That is Research's TikTok and Instagram; Promote's networks and Video's
  sizes stay.
- **Follow goes:** "If we already have the weekly tally. We dont need this
  follow function anymore". The YouTube creators already followed: "Turn
  each into a tally". A tally's new videos: "No, tracker only".
- **No channels list in Research:** "we should remove the channels dashboard
  and just add a col here ... for the found videos table", between Video and
  Score. Tallying stays by hand: "we dont tally every channels after
  searched. tally channel is manually added". The column's name, pressed:
  "3, open the saved tally if there is one".
- **One tally's layout:** "the summary middle panel should be all moved to
  the right panel and the default middle panel should be the videos table
  (the same Ui table from the creators dashboard) the run again button should
  be a primary button outside of dropdown".
- **The CPMs start filled in:** of the boxes' grey 4 and 0.05, "those should
  be the default filled in". Every tally starts at $4 for long videos and
  live streams and $0.05 for Shorts (`DEFAULT_LONG_CPM`,
  `DEFAULT_SHORTS_CPM`), and an emptied box means that side has no money.
- **Monetized:** asked whether a channel's monetization can be checked, then
  "yes add the monetized row".
- **No key needed:** "i dont think we need youtube key to scrape data, that
  should be an option". Then "Key if saved, else scrape", and of a tally read
  without a key, "Exact for newest 200".

Tyler, 7 Dec 2026, on Effort ([Effort](#effort)):

- **The ask:** "Add a new parameter rating for "Effort" this parameter
  measure if the video has captions, timestamp in discriptions, intro preview
  and video lenght and give a rating on that and then add that parameter to
  the overall rating col".
- **Graded, never ticked:** "We need to measure the effort of each parameter
  too like for example if a video has a lot of subtitles vs a video that has
  a few. Those should not be counted the same".
- **The Rating rewards views for the effort:** "If effort is low but views is
  high. That means thats an outlier and a good metric to copy no?", then he
  picked "Rating rewards views for the effort".
- **The checks:** subtitles, timestamps and length each "Against the list";
  intro preview is left out; "Long videos only".
- **Ranked, not held to the biggest:** asked why VISUAL THAILAND scored 1 ("It
  should be a 3"), he picked "Rank on the list", so one extreme channel
  cannot push everyone else down.
- **Languages do not count:** subtitle languages started as a check of their
  own; once he learned a channel gets dozens from a translating service, "languages
  shouldnt count then".
- **Captions are Subtitles here:** the lines a channel uploaded, never
  YouTube's automatic ones. Timestamps, never "chapters".

## The Research block

- **Put on once.** The server puts the block on every person's Projects page
  the first time it is read, after the Dashboards block and the Editors block
  (`withToolsBlock` in `src/lib/social/projects-dashboard-page.ts`,
  `getProjectsPageAndSections` in `src/server/social/projects-dashboard.ts`).
  The page row remembers it (`sections.toolsBlockAdded`), so a block deleted
  afterwards stays deleted; "/" puts it back as "Research". The Commenting
  block, when it comes, goes after it: Dashboards, Editors, Research,
  Commenting.
- **Its rows:** one per tool (`TOOLS` in
  `src/lib/content-app/channel-tracker/tools-search.ts`): YT Channel Tracker,
  IG Research, IG Account Tracker and TikTok Account Tracker
  ([tiktok-account-tracker.md](tiktok-account-tracker.md)). A row opens the tool in the middle and
  right of the Projects dashboard, `/admin/projects?tool=yt-channel` for this
  one, and the Dashboards block then has no row picked. Pressed again from
  inside a tally or a project, the row goes back to the tool's first list,
  YT Channel Tracker's Projects table. A name that does not fit
  wraps to a second line rather than being cut: "YT Channel T..." and "IG
  Account Tr..." in the narrowest left panel at 1440 (polish batch 10). The
  rows are the shell's, which cut every name, so `tools-block.tsx` sets the
  wrap from outside them.
- **The time dropdown's last pick** holds on any tally, YT Channel Tracker's
  and IG Account Tracker's alike (`content-tally-time`).
- **Guests:** a guest's project page has no left panel, and every one of the
  tracker's endpoints is the signed-in admin's (`adminGet`, `adminPost`).

## The Projects table

`?tool=yt-channel` opens on a table of projects, not on every channel
(Tyler, 2 Dec 2026: "Add a dashboard for YT channel tracker that it shows a
project table instead of all the channels. The projects table can show how
many channels are in it. Average views per video as a whole and whatever
stats you think is good"). Of the stats suggested he picked "Median views a
video" and "Channel pictures in row"
(`workspace/tasks/Tools/04-yt-tracker-projects-table.md`).

- **Rows:** one per project with at least one saved tally, then **No
  project** for the tallies filed under none, the sample among them. A tally
  whose project was deleted counts as No project. A project with no tallies
  has no row. No project stays last whatever the sort.
- **Before the name:** the project's own picture
  ([project-and-flow-pictures.md](project-and-flow-pictures.md)); No project
  has none.
- **Channels:** the round pictures of the project's first 4 channels, best
  Avg views first, each over the one before, the person icon for a channel
  YouTube gave no picture, then a fifth circle with how many saved tallies
  are filed under it, the sample included (Tyler, 2 Dec 2026: "put 5 avatr
  instead of 3"; 3 Dec 2026: "move the avatars to the channels col. THe last
  avaatar should show the total amount"). The column sorts by that total.
- **Avg views:** every view on every channel in the project over every
  video, long videos, Shorts and live streams pooled ("as a whole"), not
  the average of each channel's average. A project with one channel of 20
  videos and 10,000 views and one of 5 streams and 5,000 views reads 600
  (15,000 over 25), where the channels' own averages are 500 and 1,000.
  The sample's made-up numbers are left out, so a No project holding only
  the sample reads "-" (`projectSums` in
  `src/lib/content-app/channel-tracker/project-sums.ts`).
- **Median views:** the middle video's views across the project, all sides,
  so one viral video does not lift it as it lifts Avg views: 10, 20, 30 and
  1,000,000 views is a median of 25. The database works it in one read for
  every project, the sample and unsaved tallies left out
  (`projectMedianViews` in `tallies.ts`). If that read fails the column
  reads "-" and the error toast says why.
- **Sorting and columns:** every heading sorts, Channels most first to begin
  with, kept in this browser (`content-yt-tracker-projects`). The ⋮ over the
  last column hides any figure column. Under a 512px middle, as on a phone,
  no figure column shows and the line under the name reads "3 channels ·
  Avg 84.6k". Median views waits for a 624px middle.
- **Pin,** the button in the last column or on a right click, is the project's own pin, the one the Projects
  list uses, so a project pinned in one place is on top in both ([Pins](#pins)).
  No project has none and stays last.
- **The search** finds projects by name.
- **One click** shows the project on the right. Its header has the
  project's own picture beside its name, the folder for No project, and no
  count under the name, which the Channels card already says (Tyler, 3 Dec
  2026: "remove this amount", "put the avatar beside title"). First Views: Avg views and
  Median views alone (Tyler, 2 Dec 2026, of each side's videos and views,
  the subscribers and the line saying what a median is: "dont need this").
  Then its channels, best Avg views first, each with its Avg views under the
  name ("Sample", "Not read yet", or "No videos counted", which is "No reels
  counted" on Instagram) and what it earned, every side added up,
  in green at the right of that line, the same small size (Tyler, 2 Dec
  2026: "put the total money made in green here", then "font for money made
  is too big"). Beside the name it cut "Wanna Walk" to "Wa..." in the
  narrowest panel at 1280. That reads "Not monetized" in grey when no side is past
  YouTube's bar, and is left off for the sample and a channel with no CPM.
  Each channel is a link to its tally ("make these linkable"). A channel's
  name takes two lines before "…" ("Maximiniano Nas…" and "REAL THAILAND …"
  were cut to one until 5 Dec 2026). Open
  channels is at the foot. The first row opens on its own.
- **A double click** opens the project's channels, as do Open channels on
  the right, the folder button at the row's end and the right click's Open
  channels.

IG Account Tracker opens on the same table, with Accounts and reels' views
and no money ([ig-account-tracker.md](ig-account-tracker.md#the-projects-table)).
Both draw `TrackerProjects`, so a change to one is a change to both.

## A project's channels

`?tool=yt-channel&project=<id>`, or `project=none` for No project. The
header starts with an arrow, "Back to projects", which goes back to the
table with this project picked, then two tabs, **Channels** and **New videos**
([below](#new-videos)). The project's name was between them until Tyler, 24 Dec
2026: "remove label". The list had a
project dropdown until 2 Dec 2026; the Projects table took its place. The
rest of this section is that list: a row per saved tally, with its long videos, Shorts, money
and last run, and the long and Shorts views on a wide middle. Each channel's
name has its round picture before it (Tyler, 29 Nov 2026: "Add channel
avatar"), and a person icon when YouTube gave none, as on the sample.
The picture is asked for at 88px and without naming the page that wants it
(`ChannelAvatar` in `tally-parts.tsx`): YouTube's picture server answered
"too many requests" to the 800px pictures asked for from the page, so every
channel showed the person icon, and the same pictures load without it.

- **Avg views** is a channel's every view over every video, all sides (Tyler,
  29 Nov 2026: "add a col for average view per video"), the number its
  Rating starts from; "-" for the sample's made-up numbers and with nothing
  read, as the Rating. It sorts like the rest, and the
  right panel shows it under the Rating (`viewsPerVideo` in `tally.ts`).
- **Rating**, 1 to 10, is a channel's views a video for the effort it puts
  in, against every other channel on the list (Tyler, 29 Nov 2026: "Add a new
  col for the channels table called "Rating" this collumn rate a channel from
  1-10 on its videos to views metric", then on 7 Dec 2026 "Rating rewards
  views for the effort"). Each channel's views a video is divided by its
  Effort plus 3; the most is 10, and each other is measured against it, half
  as much is a 5, never under 1 (his pick, "2", over a scale where each step
  multiplies, which put four channels at 10). Two channels at 50,000 views a
  video, one at Effort 3 and one at Effort 9, rate 10 and 5: the same views
  for a third of the work rates higher, since that is the one worth copying.
  The 3 keeps a channel at Effort 0 from rating off the scale. A channel
  whose Effort is not read yet counts at the list's middle Effort, and its
  right panel says so; with no Effort read on the list at all, views alone
  rate. **Settings → YouTube → YT Channel Tracker → Rating** switches to
  "Views only", the Rating as it was before 7 Dec 2026 (`viral_settings.
  tally_rating`, one for the install, saved the moment it is picked). It
  shows as the number on a grey pill ("Dont put 10 of 10. Put "10" with a
  bg"). The sample, with made-up numbers, and a channel with nothing read
  show "-". `channelRatings` in `tally.ts`.
- **Effort**, 0 to 10, is its own column beside the Rating, on the same grey
  pill, and sorts like the rest ([Effort](#effort)). "-" for the sample and a
  channel whose long videos are not read yet.
- **The heading sort** is kept in this browser, so the list opens sorted as
  it was left (Tyler, 29 Nov 2026: "the sorting does not save"), as are the
  Months table's and the Videos sort (`remembered-sort.ts`).
- **Every column fits.** Each column after the name is as wide as its
  figures, and each comes in at the width where it fits beside a name of 12
  letters or more with the bin still inside the panel: Rating and Last run
  from a 512px middle, Effort from 576px, Long videos and Shorts from 672px, Earned from 768px,
  Avg views from 1,024px (from 896px until polish batch 11, when at 1440 it
  took the room "Maximiniano Nascimento" needed), the two views columns from
  1,152px. At 1280 the list
  used to be 100px wider than its panel, with Last run cut and the bin out
  of view (polish batch 7, 30 Nov 2026). A column hidden with the ⋮ stays
  hidden.
- **Under the name** is the channel's @handle, or "Sample" on the sample,
  whose badge beside the name left the name one letter. On a phone, where no
  column shows, the line reads the Rating, the Effort and what the channel
  earned instead, "Rating 7 · Effort 6 · Earned $3,200", so the list is more than names
  (`useBoxWidth` in `src/lib/content-app/use-box-width.ts`).
- **The ⋮ over the bins** hides or shows any column but the channel's name, a
  tick each, kept in this browser ("Add a 3 dot dropdown here that I can
  hide/unhide a col"). The shell's table has no heading over its own bins, so
  this list draws its last column itself, bins included, the same as the
  table draws them (`columns-menu.tsx`). One click shows
it on the right, a double click opens it (`one-click-two-clicks.md`).

- **Tally a channel** is the one primary button, on the Projects table and
  inside a project. Its dropdown takes a channel
  link, an @handle, a plain handle, a channel id or a video link
  (`readChannelInput` in `channel-input.ts`), and the project to file it
  under. Inside a project it opens on that project. On the Projects table
  it opens on the project last picked there, kept in this browser (Tyler,
  29 Nov 2026: "should remember my last selected project"), and a project
  deleted since reads as No project (`content-tally-new-project`). Pressed, it reads the whole channel
  and the tally opens unsaved.
- **A channel already saved runs again in place**, so one channel is one
  tally.
- **One unsaved tally waits at a time.** Tallying another channel deletes the
  one before, and any unsaved tally a day old goes too.
- **Select** in the ⋮ ticks rows. The "N selected" menu holds Compare side by
  side (2 to 4) and Delete. Compare's back arrow goes to the project when
  every channel compared is filed under it, and to the Projects table
  otherwise.
- **The sample.** Each person gets one made-up tally, "Sample: Desk Stretch
  Daily", the first time the list is read, so the tool has something in it
  without a YouTube key (`src/server/content-app/channel-tracker/sample.ts`).
  It has two runs a week apart and CPMs of $4 and $0.05. It never runs again,
  and once deleted it stays deleted.

## New videos

Tyler, 24 Dec 2026: "Add 2 tabs here first one is "Channels" sencond is "New
videos" new videos is a tab that list newest videos from all channels", "Add a
function here to get all newest videos for all channels" and "Add a setting
here to automatically get newest videos for all channels at a certain time each
day". The two "here"s without a picture were read as this same page.

A project's channels page has two tabs: **Channels**, the list above, and **New
videos** (`&feed=new`). Under a 672px header they are one dropdown, as a
tally's tabs are. The account trackers have the same page as New posts
([ig-account-tracker.md](ig-account-tracker.md#new-posts)) and, on TikTok, New
videos. What the tabs share is in `newest-list.tsx` and `project-reads.tsx`.

- **The list** is every video of the project's saved channels, newest first,
  long videos, Shorts and streams together, as a grid or a list. Each one says
  its channel. The sample's made-up videos and a channel not saved yet are left
  out. It shows 60, and Load more adds 60 up to 1,200. Search is by title, and
  one that finds nothing has Clear search under it.
- **One click** shows a video on the right, with its player, its numbers, Open
  on YouTube and Open tally. The first one opens by itself.
- **A video read without a key** may only have a rough date ("About Mar 2021"),
  and is placed by it.
- **The New chip,** green, sits beside the length on a video's picture, and
  after the title in the list layout (Tyler, 25 Dec 2026: "Add a green label
  chip here for new videos within the last scrape (1 day ago if its on)").
  With New videos every day on, a video has it when it went up in the day
  before its channel's last read. With it off, when it went up since the read
  before the last one, so a channel read only once has none. Each channel goes
  by its own reads, so one that could not be read keeps its chips. The rule is
  `newAtLastRead` in `src/lib/content-app/channel-tracker/new-videos.ts`.
- **Get new videos,** in the ⋮ on both tabs, asks for every channel in the
  project at once and returns. The worker reads them in the background, 3 a
  pass with the key, or without one two at a time as any read without a key is.
  The menu stays open and its row counts down, "Reading 5 channels…", and each list reads again as a
  channel finishes. It is the same read as Run again's Get new videos: it stops
  at the first video the tally has, and older videos keep their last numbers.
- **New videos every day,** the row above it in the ⋮, switches on a read each day and holds its time, on
  the clock of the browser it was set in. The switch and the time save as they
  change. Each project has its own, and so does No project. If the server was
  off at that time, it reads once when it is back. On the night the clocks go
  forward, a time that night skips runs an hour early. The weekly run goes on as
  before.
- **Neither waits for `VIRAL_WATCH_ENABLED`,** which holds back reads nobody
  asked for. Somebody asked for these. The read with the key still leaves the
  1,000 units kept for searches, and goes without the key below that.
- **A channel that cannot be read** never holds up the rest. Once the others
  are done, a line under the header names it, and its tally says why.

`src/server/content-app/channel-tracker/new-videos.ts` marks the channels
(`new_videos_wanted_at`). The daily times are in `content_channel_daily_reads`,
one for a project in each tracker (`daily-reads.ts`). `wantedNewVideosTick` in `tallies.ts` reads
them. The ticker job is `content-channel-tracker-new-videos`.

Both were buttons in the header at first. Tyler, the same day: "get new video
button should be in the 3 dotted dropdown". The ⋮ also holds Select on Channels,
and has no tabs (Tyler: "we dont need tabs in the 3 dotted dropdown").

## Watch in a popup

A click on a video card's picture plays the video over the darkened page. A
click anywhere else on the card opens it in the right panel. Tyler, 26 Dec
2026: "Remove the hover play icon and instead make clicking on the image open
up the youtube player. Clicking on the card (below image) open the right panel
as usual". The hover icon was his own pick of 24 Dec 2026.

- **The player alone,** upright for a Short, with nothing around it (Tyler, 24
  Dec 2026: "it should just only show the youtube player"). A click beside it or
  Escape closes it. It leaves the video on the right as it was.
- **In the list layout** a play icon at the end of the row does the same, and a
  click anywhere else on the row opens the video on the right.
- **With the keyboard** a card has two stops, its picture and then its words.
- A tally's Videos and a project's New videos both have it (`video-card.tsx`,
  `video-player.tsx`).

## Pins

Tyler, 19 Dec 2026: "In research tables. Add Pin function in right click to pin
items to the tip". He first asked for a light yellow row, then the same day:
"No light yellow bg. Only yellow pin like project list". On 20 Dec 2026 he
asked for an orange pin after the name too: "Add an orange pin icon here", of
the Channel column, then "Orange everywhere".

- **The pin in a row's last column** pins it to the top in one click, and the
  next click takes it off (`pin-button.tsx`). Tyler, 19 Dec 2026: "Add pinned
  icon to the action col for tables with pin function", then "its an action
  icon,clicking it to pin or unpin". It is grey, and orange once pinned. It
  never opens the row. The rest of a double click is dropped, because the
  pinned row has moved and another is under the pointer by then.
- **A pinned row has an orange pin after its name** (`pinned-mark.tsx`), in
  every table with the button and on a card in Grid. It comes after the name,
  so every name still starts at the same place.
- **Right-click a row, then Pin or Unpin,** does the same.
- **A pin that fails** puts the row back where it was and says why.
- **No project** cannot be pinned, so its row has no pin.
- **The same button** is on the Projects list
  ([projects-dashboard.md](projects-dashboard.md)) and on the uploads in a
  project's Content, in List ([archive.md](archive.md)).
- **On four kinds of table, in every tracker:** the projects, the channels or
  accounts, the videos or posts inside one, and IG Keyword Tracker's research
  projects. Videos and posts have it in List and in Grid.
- **Pinned rows stay on top whatever the sort,** in the table's own order among
  themselves (`src/lib/content-app/pinned-first.ts`).
- **A pin changes the order, not the filters.** A pinned video outside the time
  picked stays hidden.
- **A video's pin lives through every run.** A run rewrites the channel's
  videos, so pins are kept apart (`content_channel_tally_pins`), and one comes
  back after a run that missed its video.

## Notes

Tyler, 19 Dec 2026: "Add a new block for the right panel called \"Notes\" so I can
write notes for the channel". Each channel has one set, on all three trackers.

- **The first card** in the right panel (his pick), above the numbers, both
  when the channel is picked on the list and when it is opened.
- **The Vault's own editor,** saved as it is typed (`tally-notes.tsx`). It has
  no border, so the words sit straight on the card (Tyler, 19 Dec 2026: "remove
  the border in notes field"). The box is as tall as its words, or as its hint
  when empty, and grows as you type (26 Dec 2026: "Remove the extra space here").
- **A run** never touches the notes.
- **A failed save** says so and keeps the words in the box.
- **A channel just pasted** shows no Notes until YouTube says which channel it
  is, since it may be one already saved.

## One tally

`&tally=<id>`. The header: the arrow back to the tally's project's channels
("Back to Walks", or "Back to No project") with the tally picked there, then Videos, Months
and Runs as tabs, with no title, since the right panel names the channel
(Tyler, 29 Nov 2026, Misc 3: "Remove the title"); then the time dropdown, each tab's own
dropdowns, one primary button, and the ⋮ last. The primary button is Save
while the tally is unsaved and Run again once it is saved, reading
"Running…" while it reads the channel. The sample has neither, since it
never runs again.

- **Run again opens two choices** (Tyler, 5 Dec 2026: "2 options when
  pressing rerun. Refresh everything or just get new ones", after "running
  it again runs the whole list again thus wasting youtube credits and making
  is a bit slow"). `RunAgainMenu` in `run-again-menu.tsx`; `runTallyAgain`'s
  `newOnly` in `tallies.ts`.
  - **Get new videos** reads each of the channel's lists newest first and
    stops at the first video the tally already has. The newest ones read on
    the way get their views read again too: the first page of 50 with the
    key, the newest 30 of each tab without it. Every older video keeps the
    numbers from its last run, and a video taken off YouTube is not noticed.
    With the key, a week with 3 new videos on a 391-video channel costs 5
    units (one to find it, one page each of its three lists, one batch of
    numbers) instead of at least 19 (one to find it, 8 pages of uploads, a
    page or more each of Shorts and streams, and 8 batches of numbers). Without it, a tab with no known video in
    its newest 30 is looked at again five times as far, then further, up to
    the 5,000 cap. Only the new Shorts are read in full to date them.
  - **Refresh everything** reads every video again, as Run again did before
    5 Dec 2026, so every video's views are new and the Runs tab compares the
    whole channel.
  - **The weekly run** gets new videos too (Tyler, 5 Dec 2026: "use get new
    videos"), so only Refresh everything reads a whole channel again.
  - Either way the run is written beside every one before it, and its totals
    count every video the tally has, read this time or kept.
- **No blank strip while it runs.** The list stays where it is and only the
  button says "Running…"; a screen reader still hears "Reading the channel
  again" (Tyler, 5 Dec 2026: "When I press run again, there is a gap here").
  IG Account Tracker's tally does the same.

- **The tabs show from a 1,024px header**, the narrowest that holds the
  arrow, the three tabs and every button with its words whole. Narrower, the
  same tabs are one dropdown in their place, "Videos ⌄", as the Commenting
  block's lists are. From 768px the tabs used to run under the search icon
  and over the arrow (polish batch 7, 30 Nov 2026). At 1440 with both side
  panels open the header is 908px, so the tabs are the dropdown there.
- **In a header under 1,280px wide** Long videos, the sort and Effort are each
  an icon alone, named on hover. With their words they read "Long…", "Most …"
  and "Every…" at 1440 (Tyler, 19 Dec 2026, picking "A channel's dropdowns can
  be told apart"; `wide` in `content-kind-menu.tsx`, which other headers do not
  set).
- **In a header under 768px wide** Months' and Runs' own dropdowns are icons
  alone too; Sort is left out, and the table's Views heading still sorts. The tabs dropdown and the time
  dropdown keep their words down to 576px, with no icon, and under that, as
  on a phone, each is its icon alone: "All time" cut short read "A."
  (polish batch 8). Pointing at an icon names the choice in a tooltip, and
  the open list names every choice. At 390px wide the header is one line
  with no cut word and nothing off its edge.
- **The address is read again** by the tool's page (`ToolsPage`), because the
  router hands down the address's own keys beside the checked ones. An old
  `pane=summary`, or any value the tool doesn't know, falls back to its
  default. On a tally, `open` is the video on the right by YouTube's own id,
  so it takes letters, numbers, `-` and `_` ("cPi0_EEQzio"); a narrower check
  would drop every video whose id holds an underscore, and pressing its card
  would leave the channel on the right. `tally` and `run` are this app's own
  ids, which never hold an underscore.

- **Videos** is the tab a tally opens on: every video of one side in the
  time picked, most viewed first, on the same table as Research's Found
  videos, with the sliding bar on the open row and each video's picture
  before its title. The dropdowns pick Long videos, Shorts or Live streams,
  and the sort: Most viewed, Newest, Longest, Most liked, Most earned,
  Outliers first, or Title, A to Z. Outliers first has no heading of its
  own, so the table marks Views while it is picked ([Outliers](#outliers)). The last two are the Earned and Video headings' own, so
  every heading of the table sorts (Tyler, 1 Dec 2026: "Every table header
  should be sortable"). The sort last
  picked, on any tally, is kept in this browser and every tally opens with it
  until another is picked (Tyler, 29 Nov 2026: "the filter should be saved to
  the last filter"); a sort in the address, as a pasted link has, wins
  (`content-tally-order`). The time dropdown and the Long videos / Shorts /
  Live streams pick are kept the same way ("remember the time dropdown and
  long/shorts too"), custom days included (`content-tally-time`,
  `content-tally-kind`, `remembered-time.ts`). A month pressed on Months is a
  jump to that month, not a pick, so the next tally opens on the time last
  picked in the dropdown. The column
  headings sort too, and every column is as wide as its words, so Posted keeps
  the table's 24px from the edge (Misc 3: "col content is too close to the
  edge"). The number columns have 10px each side of a cell where the table
  has 20px (`TIGHT_COLUMN` in `src/components/content-app/tight-column.ts`),
  so the title takes what is left: about 40 letters at 1440 where it had 22,
  and over 20 at 1280 where three rows running read "The CUB..." (polish
  batch 7, 30 Nov 2026). The search icon finds titles. Content's Grid / List switch still
  offers cards, upright for Shorts and wide for the rest, stretched to fill
  the middle's whole width, wide ones at least 18.2rem and Shorts at least
  10.4rem (Misc 3: "Fill the whole width of the middle panel"; 30% over the
  first 14rem and 8rem, Tyler, 29 Nov 2026: "increase the grid item 30%
  bigger"). Under each card's
  title: its views and its money in green ("paint the money label in
  green"), wrapping whole so a Short's narrow card shows them on two lines.
  The length sits on the picture's bottom-right corner, white on a dark
  badge, as YouTube draws it (Tyler, 29 Nov 2026: "put the video time here
  just like yt"), the same badge as Research's grid; a Short read without a
  key has no length yet and no badge. A length of an hour or more
  reads "1:17:52", as YouTube writes it ("dont use minuies, use hours"),
  here, in the table and in Research (`formatDuration`). Under those, on a
  line of its own, when it went up ("add date and time the video was added
  here", 29 Nov 2026): "Jun 11, 2024, 7:00 AM" once read in full, else as
  much as is known, "Mar 2021" or "About 2021", as the table's Posted says
  (`postedWords`). A tally starts on the
  table and this browser remembers the pick (`content-tally-layout`). An old address with `pane=summary` opens Videos.
- **Months:** a bar a month of each side, counting videos posted, views or
  money, and the same months in a table under it, running to the panel's
  edges (Tyler, 29 Nov 2026: "remove the gap"). The table's columns: Month,
  each side counted as the bars count, then the month's Views (long videos
  and live streams only: "this should only count long form"), Shorts views
  ("Add another col for short from views") and what it Earned, whatever the
  bars count ("Add 2 new col. Views and "Earned""). Months, the chart and
  the table count only videos whose month is known; see
  [Finding the months](#finding-the-months). A
  month none of whose videos was past YouTube's bar reads "Not monetized".
  Every heading sorts, newest month first to begin with ("make table header
  sortable"), and the sort is kept in this browser (`content-tally-months`). A press on a month's row
  opens Videos on that month alone, its first day to its last, and the time
  dropdown names it ("Aug 2026") (Tyler, 29 Nov 2026: "Clicking on the month
  row should open up the videos tab and filter to that month only").
  The chart labels only the months that fit its width, so no two labels
  touch: every month in full when they fit, every few months on a wide chart
  with more, and on a chart as narrow as a phone's the years alone, "2026"
  under each January (`month-ticks.ts`). It used to pick how many to skip
  from the number of months, so a phone printed them on top of each other.
  On a phone the table is Month, Views and Earned, inside the screen; each
  side's count comes back from a 512px middle and Shorts views from 576px.
- **Runs:** every run, newest first, and what changed between the newest and
  the one before, such as "12 more Shorts, 1.2m more views on Shorts". With
  three runs or more, a dropdown picks the older one. The table runs to the
  panel's edges and every heading sorts, newest first to begin with, kept in
  this browser (`content-yt-tally-runs`), as IG Account Tracker's Runs table
  does (Tyler, 1 Dec 2026: "The YT channel tracker runs tab run table should
  be edge to edge and header should be sortable"). Its columns
  are as wide as their figures and every one showing is inside the panel:
  Read is the first to go as the middle narrows (under 1,024px), then
  Subscribers (896px), then the two views columns (768px). At 1440 Effort
  used to run 18px past the panel's edge.
- **The time dropdown:** Last month, Last 3 months, Last 6 months, Last year,
  All time or Custom dates, by posting date. It narrows every tab. The posting
  pace always counts the last 90 days.
- **Custom dates** (Tyler, 29 Nov 2026: "we should add a new filter in the
  timeframe for a custom date") opens a calendar under the dropdown: the
  first day pressed starts the stretch, the second ends it, either way round,
  and the list follows at once. Both days count. The dropdown then names the
  days ("Aug 10 to 20, 2026"), and picking that row again opens the calendar
  to change them. The days live in the address as `from` and `to`
  ("2026-08-10"), in place of a preset, and are read as UTC, the way Months
  puts a video in its month. Compare keeps the presets only.
- **The ⋮** (`record-menu.md`): the Channel group's Money opens a small box
  with Long CPM, Shorts CPM and Watched out of 100, and Project is picked from
  a list at one press. Money saves itself 700ms after the last letter and at
  once when a box is left. A box that fails its check keeps what was typed, is marked, and
  the error toast says why. Then Open on YouTube and Delete. Open on YouTube
  at the foot of a tally's panel is words alone, with no arrow, so it fits
  the narrowest panel at 1280.
- **The right panel: the summary.** No video opens on its own, so a tally
  opens on the channel: its subscribers, last run, project and whether it is
  saved, then one card each, all narrowed by the time dropdown: each side's
  videos, views, average views, how long they usually run (the middle length
  once lined up) and "Videos a week", with a grey line under the rows saying
  it is over the last 90 days; Shorts' share of
  every 100 views and how the split was made; the money; the top 5 long
  videos and Shorts; the average views in each length band of long videos;
  the best weekday for each side (in UTC, needing 10 videos and 2 on a day, and
  "Too few videos to say" until then);
  and the title words that win. Each heading fits the narrowest panel: Best
  length ("Long videos, by their average views"), Best day to post ("Days in
  UTC") and Words that win ("In the titles of the best Shorts") say what they
  cover as the card's first line (polish batch 10). The title words are words
  in at least two of the top quarter's titles that the rest use less, needing
  8 videos. The header's arrows
  button shuts every card, and pressed again opens them all (Misc 3: "Add
  collapase and uncollapsed icon here"); each card remembers its own state
  after a reload.
- **The right panel: a video.** One click on a video shows it there instead,
  playing in YouTube's own embed, upright for a Short (Misc 3: "embedde
  youtube video here"; the nocookie address, as Research's videos use). The
  sample's videos are made up, so it says "A sample has nothing to play".
  Then its numbers, its money ("Unpaid views", the views that came before
  the channel passed YouTube's bar, then Paid views and the Estimate, or with no
  CPM typed a line saying where to type one), Save
  to Vault and Open on YouTube, and an
  arrow at the top, "Back to the channel", to the summary. Save to Vault
  saves into the tally's project's Vault, or asks which project when it is
  filed under none.
- **While a channel is being read** the list reads itself again every 10
  seconds, as the Instagram list does.
- **A tally not read yet** (a followed creator turned into one, below) says
  "Not read yet" in the list, on every tab and on the right until Run again
  or the weekly run reads it, never "No long videos in this time". The
  weekly run reads unread tallies first. Their size is unknown, so the run
  counts on the most a read can cost (5,000 videos, 401 units) before it
  starts, then checks again once YouTube says how many videos there are.

## With the key, or without one

A tally reads with the YouTube key when one is saved in Settings → YouTube
and today's units cover the read. Otherwise it reads without one, through
yt-dlp: when no key is saved, when today's units would not cover it, and when
YouTube itself says the day's allowance is used up (`UnitsShort` in
`tallies.ts`). The weekly run follows the same rule. Each run says which way
it was read: "With the key" or "Without a key" in the Runs tab and on the
channel's card on the right (`read_by`).

## How a channel is read with the key

`src/server/content-app/channel-tracker/read-channel.ts`. Every call is one of
YouTube's 10,000 free units a day, and every unit is recorded where Research's
are (`recordYoutubeUnits`).

- **Finding the channel:** 1 unit, 1 more for a video link.
- **The uploads:** 1 unit for each 50 videos, newest first, up to 5,000. A
  bigger channel says only the newest 5,000 were counted.
- **The split:** YouTube keeps a list of each channel's Shorts ("UUSH") and of
  its live streams ("UULV") beside the uploads list ("UU"). Reading them puts
  every video on the side YouTube itself puts it on, so a 2-minute video that
  is not a Short counts as long. YouTube does not document those lists. When
  the Shorts list is missing, the long-videos list ("UULF") is asked for once.
  If that is there, the channel has no Shorts. If neither is, a video of 3
  minutes or less counts as a Short (`SHORT_MAX_SECONDS`), and the tally says
  the split was by length.
- **The numbers:** 1 unit for each 50 videos, five batches at a time.
- **The cost:** a 500-video channel with no streams is about 1 + 10 + 2 + 10 =
  23 units. When today's units would not cover its most (`unitsToRead`), it
  reads without the key instead, before spending any more.

## How a channel is read without a key

`src/server/content-app/channel-tracker/read-channel-keyless.ts`, run by the
worker job `content-channel-tracker-keyless` (`keylessTallyTick` in
`tallies.ts`). yt-dlp is installed on the worker only (`WORKER_PACKAGES`, the
repo's `docs/deployment.md`), and the web server never runs background jobs
live (`src/server/ticker.ts`), so a read without a key always happens on the
worker. It is not behind `VIRAL_WATCH_ENABLED`: a pasted channel or Run again
reads whether or not background reads are on.

- **Waiting for the worker.** Pasting a channel or pressing Run again answers
  at once and sets `read_wanted_at`. The tally says "Reading the channel"
  in the middle, Run again says "Running…", and the
  list says "Reading now". The open tally asks again every 3 seconds until
  the read is in. The worker goes round every 15 seconds, so a read starts
  within 15 seconds and takes from a few seconds to a minute.
- **A pasted @handle** has no channel id until the worker reads it, so the
  tally waits with an empty `channel_id`, what was pasted in `read_input`,
  the @handle as its name and no Open on YouTube. A channel already saved is
  found by its id, or by its handle, and runs again in place. A video link
  can't be matched until it is read: if it turns out to be a channel already
  saved, the run is written on the saved tally, the pasted one leaves the
  list, and the open screen moves to the saved one (`moved_to_id`).
- **The quick read** asks yt-dlp for the channel's Videos, Shorts and Live
  tabs (`--flat-playlist`, with `youtubetab:approximate_date`). 3Blue1Brown's
  250 videos took 6 seconds on 29 Nov 2026. Each tab is its own side, so the
  split is YouTube's own. At most 2 quick reads run at once, started without
  holding up the worker's other jobs, as Video's link imports are.
- **What the quick read gives:** each video's title, side and views, long
  videos' and streams' lengths, and the channel's name, handle, picture and
  subscribers. **Views are rounded** as YouTube shows them ("8.2M views" is
  8,200,000). **Dates are rough:** the Videos and Live tabs say "2 days ago"
  or "5 years ago", so a video from 5 years ago is placed only by its year.
  There are no likes or comments.
- **Shorts have no date at all** on their tab, and no length. The tab lists
  the newest first, so 5 Shorts spread along it, the first and last among
  them, are read in full (`DATE_SAMPLES`, `samplePlaces`), and every other
  Short is dated by its place between the two nearest of them. A Short no
  read could date goes with the oldest dated video, never today, where it
  would fill the newest months.
- **The newest 200, read in full** (`EXACT_NEWEST`). After the quick read the
  200 newest videos across every side are read one at a time, newest first,
  for the exact date, views, likes, comments and length. YouTube lets a server
  without an account read about 300 videos an hour (yt-dlp's own guide), and
  the Vault's downloads share that, so the worker reads one video each time
  it goes round: about 240 an hour, about 50 minutes for 200. Tallies take
  turns (`exact_read_at`). The tally can be used straight after the quick
  read: the channel's card says "Exact numbers: 80 of the newest 200", the
  open tally asks again every 15 seconds, and each video updates as it is
  read.
- **A run after the first** keeps what an earlier run knew exactly about each
  video by its id: its date, length, likes and comments, and the bigger of
  its views then and now, as views never go down and the quick read's are
  rounded. Only the newest videos not known yet are read in full, so a weekly
  run reads the week's new videos, not 200. Get new videos goes further and
  lists only the newest of each tab (`read_new_only`, `drizzle/0284`): a
  video it did not reach is kept as it was, one place further down its tab
  for each new video above it, so the month finder still lines up
  (`carryKnown`). A video YouTube would not show stays skipped.
- **A video read without a key** and not read in full (`roughDate`) shows
  "About Sep 2026" in Posted, or "About 2021" past a year, and no likes.
  Posting pace and best day count exactly dated videos only; the time
  dropdown and the money use every video, and Months counts only those whose
  month is known. One whose month the finder placed shows that month alone,
  "Mar 2021", in Posted.
- **Finding the months.** See [Finding the months](#finding-the-months).
- **A new channel's first read** shows a bar that fills up and "Tallying
  videos" under it in the middle, and the right panel holds the channel's
  name alone until it is read (Tyler, 29 Nov 2026: "The middle and right
  panel should be empty", then "instead of the circle loading, can you add
  a bar that fills up so we can know the progression"). The worker saves how
  far it has got after each step (`read_progress`, out of 100): the video
  looked up first for a video link, each of the three tabs, then each Short
  read in full to date the rest. Until the tabs are read, those Shorts are
  counted as 5, so the bar only ever moves forward. It stops at 95 and the
  tally opens once the run is written. The page checks every 3 seconds, so
  the bar moves a step at a time, sliding between them.
- **When YouTube refuses** the server ("Sign in to confirm you're not a bot",
  or too many requests), the tally says so in plain words and suggests
  pasting a key (`KEYLESS_BLOCKED_MESSAGE`): in the middle when there is no
  run yet, on the channel's card otherwise. A refused one-by-one read stops
  there ("Stopped at 80 of the newest 200") until the next run. A refused
  weekly run leaves the last run as it was and is tried a week later. A video
  YouTube will not show (private, removed) stays rough and the read goes on.
  Whether the live server is refused can only be seen once Content is live.
- **No such channel** says "YouTube has no channel at that link". A tab the
  channel does not have is an empty side.

## Monetized

The channel's card on the right has a "Monetized" row once a run is in
(`monetizedGuess` in `src/lib/content-app/channel-tracker/tally.ts`). YouTube
does not say whether a channel is paid: its data has no such field, and the
`is_monetization_enabled` flag outside checkers used to read from a page went
around 17 November 2023. So the row answers the way those checkers do:

- **"Yes, it has a Join button"** when the channel's page shows YouTube's Join
  button (`SPONSORSHIP_STAR`, `channel-page.ts`): only channels in YouTube's
  Partner Program can sell memberships. Each run reads the page, with or
  without a key, and a page that can't be read keeps the last answer
  (`join_button`). A tiny channel of a few thousand views had one on 29 Nov
  2026, so YouTube offers memberships before full ad money: a Join button says
  the channel is in the program, not how much it is paid.
- **"Likely, past YouTube's bar"** without one, when the channel has 1,000
  subscribers (`SUBSCRIBERS_BAR`; hidden ones are not held against it) and
  its counted videos add up to 8,000 hours watched on long videos and streams
  (views times length times the share watched) or 10,000,000 Shorts views, the
  same bar the money uses. Every counted video is added up, since a channel
  once in stays in.
- **"Likely not, under YouTube's bar"** otherwise.
- **Ads are not a sign.** YouTube shows ads on every channel, paid or not:
  the ad slots were on a 3,214-view video's page on 29 Nov 2026 too.

## Finding the months

A read without a key gets an older video's age only as "5 years ago", which
yt-dlp writes as one day. Counted as it came, every video of that year sat in
one month: TORONTO WALK & DRIVE's Nov 2021 showed 342 long videos (Tyler,
29 Nov 2026: "this is wrong"). Spreading each year evenly over its months was
tried and taken out ("spreading evenly is stupid", "remove the spread out
evenly"), and so was counting those piles at all ("remove the combined
yearly because that number makes no sense").

- **Months counts only videos whose month is known:** read in full, or placed
  by the finder. The rest are left out of the chart and the table, and the
  line above the chart says how many: "1,228 videos are not in a month yet
  ...". A Short guessed into the wrong month, as Ellie Walks' Halloween Short
  with 5,000,000 views once was in Jan 2026, is left out the same way.
- **A month counts only once it is finished** (Tyler, 29 Nov 2026, of months
  showing 1 video while the finder was halfway: "why does it say 1?"). A
  video still unknown, a quick read's date or one waiting to be read in full,
  could belong to any month from the read video older than it to the read
  video newer than it, so none of those months counts yet, not even the
  videos already read in them. A video YouTube will not show never holds a
  month back. `settledVideos` in `month-finder.ts`.
- **A month still being counted says "Counting"** across its figures in the
  table, rather than missing (Tyler, 29 Nov 2026: "i dont know ... why some
  months are not shown", then "so fix it"). It sorts among the others by
  month, and at the foot of any other sort. The line above the chart says a
  YouTube key in Settings → YouTube finds every month at once.
  `countingMonths` in `month-finder.ts`.
- **The finder reads a few, not all** ("a channel does not need to read all
  1600 videos. It just needs to read each month individually"). A tab lists
  its videos newest first, and each video's place on it is kept
  (`tab_place`). Two videos read in full with the same month hold only that
  month's videos between them, so those are placed in it (`detail` =
  `month`). Otherwise the middle video of the widest stretch spanning two
  months is read, halving it, until every stretch sits inside one month. The
  oldest video is read first, then the newest end. At about 15 videos a
  month that is about 4 reads a month instead of 15. `planMonths` in
  `month-finder.ts` plans; `findMonthFor` in `tallies.ts` reads.
- **It runs on the channel's own turns** of the one-by-one reader, once its
  newest 200 are all read: long videos, then live streams, then Shorts. A
  video YouTube will not show is marked `skipped` and never asked for again.
  A month found stays found when the channel runs again; only new videos are
  placed afresh. A tally read before 29 Nov 2026 has no places and gets them
  at its next run.
- **Proved:** `month-finder.test.ts` (a year of 120 videos in its true months
  in under 60 reads) and `tallies.test.ts` (290 videos a day apart, every one
  in its true month, under 30 reads for the 90 older ones). On the local
  data, 6 minutes of reads back to back placed 52 of Walking Alice's older
  long videos.

## The money

`moneyByVideo` in `src/lib/content-app/channel-tracker/tally.ts`.

What a tally, a month or a video made is called **Earned** on screen: the
summary's card, the list's and the videos' column, a video's card, Compare
and the bars' choice (Tyler, 29 Nov 2026: "change this to "Earned""). The
⋮'s Money, which holds the CPMs, keeps its name.

- **Shorts:** views are counted oldest Short first, and the first 10,000,000
  earn nothing (`SHORTS_BAR_VIEWS`). The rest earn views ÷ 1,000 × the Shorts
  CPM. 30M Shorts views at a $0.05 CPM is 20,000,000 ÷ 1,000 × $0.05 = $1,000.
- **Long videos and live streams:** each view counts as the video's length
  times the share watched. Counting oldest video first, the views that make up
  the first 8,000 hours earn nothing (`LONG_BAR_HOURS`). A 50-minute video at
  5 out of 100 is 2.5 minutes a view, so 8,000 hours (480,000 minutes) is
  192,000 views of it. The rest earn at the long CPM.
- **Worked over every video**, whatever the time dropdown shows, so a video's
  money is the same in every window.
- **It is an estimate.** A video's views keep coming after it is posted, and
  YouTube never says when a channel started earning.
- **A side inside the bar reads "Not monetized" too.** On a channel's right
  panel, on the list and in the tally, a side whose every video is inside
  the bar reads "Not monetized" in grey where its dollars would be, and a
  side with no videos, or no CPM, reads "-". Wanna Walk's 8 Shorts with
  367.2k views read "Shorts $0.00" before (polish batch 8, 30 Nov 2026;
  `monetizedSides` in `tally.ts`, `SideMoney` in `tally-parts.tsx`).
- **A video inside the bar reads "Not monetized",** in grey, never $0.00
  (Tyler, 29 Nov 2026: "It should show "Not monotized""): every view of it
  went into the bar. It says so on its card, in the list's Money column, in
  the summary's top 5 and on its own panel, which adds a line saying why.
  On Gentle Journey (29 Nov 2026), every long video up to 25 Aug 2026 reads
  Not monetized, the 15 Sep video crosses the bar and earns on 32,126 of its
  155,056 views ($96.38 at a $3 CPM), and every later one earns on all its
  views. The same goes for Shorts inside the first 10,000,000 views. A video
  with no views after the bar is met is monetized and reads $0.00.

## Outliers

A video is an outlier when it got 3 times the views of its side's usual
at the time it was posted or more: a long video against long videos, a
Short against Shorts, a stream against streams (Features task Part 1, 4 Dec
2026). The usual is the middle of the 20 videos of its side posted nearest
to it, itself left out, so one huge hit does not drag it up, and a side
needs 5 videos before any usual is said.

The usual follows the time because one usual for the whole channel divided
every video by the same number, so Outliers first came out in exactly the
order of Most viewed (Tyler, 4 Dec 2026: "outlier list the exact same list
as most viewed"). Against its own time, a video that got 500k when the
channel got 20k a video comes before one that got 5M when it got 3M. It is worked
out over every video the tally holds, whatever the time dropdown shows, so a
video is an outlier in every window alike. IG Account Tracker uses the same
rule from the same file (`src/lib/content-app/outliers.ts`), so the two
trackers always agree.

- **On the list:** an outlier's row says "3.2x usual" under its title, and a
  card has the same figure as a small green chip under its name.
- **Outliers first** in the sort dropdown puts the biggest first. A side with
  too few videos to say goes by views.
- **On the right:** a video's This video card says "Against the usual",
  "Outlier, 4.2x usual", or "Too few videos to say".
- **No bell.** A new outlier here rings nothing (Tyler, 26 Dec 2026, of "New
  YouTube outlier from <channel>": "Remove this outlier notification"). It rang
  once for each new outlier from 4 to 26 Dec 2026, and those bells stay in the
  list and still open their video. IG and TikTok Account Tracker keep theirs
  ([ig-account-tracker.md](ig-account-tracker.md)).

## Effort

How much work a channel puts into its long videos, 0 to 10, from three
checks (Tyler's words are under [Tyler's rules](#tylers-rules); the maths is
`src/lib/content-app/channel-tracker/effort.ts`):

- **Subtitles:** lines in the subtitle file the channel uploaded, a minute of
  video. YouTube's automatic subtitles never count.
- **Timestamps:** lines of the description holding a time such as 0:00, 12:45
  or 1:02:03, a minute of video. A clock time such as 5:30pm and a ratio such
  as 16:9 are not timestamps (`countTimestamps`).
- **Length:** the average long video, in seconds.

A minute is the measure so a 40-minute walk is not held to a 10-minute
video's count. Each check is ranked against every saved channel on the list:
its number is the share of the list doing as much or less, out of 10, so the
most on the list is 10 and the middle about 5. One extreme channel cannot
push the rest down: PEACEFUL MIND's 8-hour videos are the longest, and a
48-minute walk still ranks in the middle. Doing none at all is 0, and past
the most (a tally not saved yet, a draft) is 10. Effort is the three
averaged. Worked number: VISUAL THAILAND has no subtitles (0), more
timestamps a minute than 15 of 20 channels (8) and longer videos than 11 of
20 (6), so its Effort is 14 ÷ 3, shown as 5.

Subtitle languages are read and kept but never scored: a channel can upload
dozens from a translating service for almost no work. Long videos alone count, and
only those whose facts are known: a fact not read yet is empty, never 0, so a
channel is never marked down for what nobody has looked at. The sample's
made-up videos have none. Intro preview was left out: YouTube has no field
that says a video has one.

**Where the facts come from.** A read with the key gets the description (the
timestamps) and YouTube's "has subtitles" mark at no extra units; "no
subtitles" settles that video at 0 lines and 0 languages. Only a video's own
channel may download its subtitle file with a key, so the lines and the
languages come from a full read without one: yt-dlp gives the uploaded
languages, and the one file in the video's own language is fetched and its
lines counted, from YouTube's own hosts alone, at most 5MB. A run with the
key keeps the lines and languages an earlier full read counted.

**Old videos fill in by themselves.** Every video read in full counts its
effort as it goes. After that, once nothing is waiting to be read in full or
dated, the worker takes the saved tally longest waiting that still has a long
video not tried, and reads its newest one in full: about 240 videos an hour
across every tally, behind `VIRAL_WATCH_ENABLED` like every background
YouTube read. A video tried once is never asked again until a run lets it be
(a read with the key that finds subtitles added since). A tally YouTube is
refusing waits for its next run, and a subtitle file YouTube will not hand
over (403, 429, a server error, a redirect) counts as refusing: the numbers
read are kept and the video stays owed. Each run's Effort sums are kept, and the
newest run's move up as the fill-in finds more. Unsaved tallies and the
sample are never filled in.

**On screen:**

- **The channels list:** the Effort column and the phone line, above. The
  right panel's **Rating** card has the Rating in its title, then Avg views,
  Effort and each check's number, and says how the Rating was worked out and "Effort counted
  on 180 of 540 long videos". Its note ends "Switch what it measures in
  Settings → YouTube, under YT Channel Tracker", with Settings → YouTube a
  link to that tab.
- **One tally's right panel:** an **Effort** card with each check, over the
  time picked: the figure it was ranked on, then its score, "2.1 lines a
  minute", "0.3 a minute" for timestamps, "24 minutes" (`effortMeasureWords`).
  Then **Does effort pay?**: for each check, the views a video of the long
  videos above the channel's middle against the rest, "More subtitles 42K
  views a video · Fewer 18K" ("More timestamps", and "Longer videos" and
  "Shorter" for length). Each side needs 5 videos, or it says "Too few
  videos to say".
- **A video:** the Videos table has an Effort column on long videos from a
  672px middle. Sorted by Effort, Length, Likes or Earned while that column
  is hidden at this width, each row shows the figure at the right of its
  title ("Effort 7", "1.2K likes"), so a sort is never by a number nobody can
  see (`SortedFigure` in `tally-panes.tsx`), and a long video's right panel has an **Effort** card with
  each check's number and what it counted, or "Not read yet".
- **Videos tab:** on long videos, a filter beside Sort, "Every video", "No
  subtitles" or "No timestamps" (in the address as `gap`), and the sort
  "Most effort first". The filter shows at every width, its icon alone in a
  header under 768px, where Sort is left out and the Effort heading sorts
  instead. A video not read yet is in neither filter, and a line over the
  list says how many are left out: "38 long videos not read yet are left
  out." It counts the long videos in the time picked that match the search
  and lack the fact the filter needs. Shorts and
  streams have neither, and a pick made on long videos is set aside there.
  With Outliers first picked, a line over the list says what the outliers
  had: "8 of 10 outliers had timestamps · 3 of 10 outliers had subtitles · …".
- **Months** has an Effort column from a 672px middle, each month's long
  videos against the list; **Runs** has one from 576px, each run's sums
  against the list as it is now.
- **Compare** has Effort and a row for each check.
- **Not on a video in Content.** Its right panel had an Effort card until
  Tyler, 20 Dec 2026: "Remove this effort feature". Effort is only here.

## The weekly run

`weeklyTallyTick` in `tallies.ts`, the ticker job
`content-channel-tracker-weekly`. Each tick takes the 2 saved tallies longest
waiting whose last run is a week old, or that were never read, those first,
and gets their new videos, as Run again's Get new videos does (Tyler, 5 Dec
2026: "use get new videos"): each list is read only until the first video the
tally has, so a week's run costs a few units, not the whole channel's. A
tally never read yet has nothing to stop at and is read whole. The older
videos keep their last numbers, so their views move only when somebody
presses Refresh everything. A tally being read is claimed first, so two
ticks never read it twice. A tally whose read
would dip into the 1,000 units kept for searches somebody presses, or that
has no key to read with, reads without one instead. It runs only with
`VIRAL_WATCH_ENABLED=1`, like every background YouTube read nobody asked for; a
project's [daily read](#new-videos) is asked for, so it runs without. A run
that fails is tried again half an hour later.

## Research and the tracker

Research found YouTube videos until 30 Nov 2026 and showed each one's channel
as a column that opened its saved tally, with **Tally this channel** in a
found video's ⋮. Research then moved to IG Research, the Research block's second
tool, and reads Instagram alone ([ig-research.md](ig-research.md)), so both
went with YouTube's search. A channel is tallied from Tally a channel here.
What went on 29 Nov 2026 stays gone: the Creators and Channels rows of
Research's dropdown, following a creator, the 6-hourly creator watch, and the
Sounds list of TikTok sounds.

## Followed creators became tallies

`drizzle/0262_content_creators_into_tracker.sql` (Part 30). Each YouTube
creator a project followed became one saved tally, filed under the project
that followed it first; the tally's project picker moves it. It waits unread
(`last_run_at` empty) until the weekly run or Run again reads it, and every
week after. A channel that already had a saved tally kept it, and was filed
under the project only if it was filed under none. A creator followed by its
handle alone, with no YouTube channel id, was left out. The migration then
dropped `viral_creators`, `viral_creator_posts` and `viral_project_creators`,
took TikTok off every project, and took pasted TikTok and Instagram videos
out of their projects; the saved copies stay. Tested in
`src/server/content-app/channel-tracker/creators-into-tracker.test.ts`.

## The tables

`drizzle/0261_content_channel_tracker.sql`, `0262`, `0263` (reading
without a key), `0264` (the CPMs filled in, also on every tally that had
neither), `0265` (`join_button`), `0267` (`read_progress`) and `0268`
(`tab_place`, and `detail` gains `month` and `skipped`), all owed live at the
next deploy, and `0295` (Effort: `subtitle_lines`, `subtitle_languages`,
`timestamps` and `effort_read_at` on each video, `effort` on each run, and
`viral_settings.tally_rating`), applied locally and owed live with the deploy
that ships Effort:
`content_channel_tallies`, `content_channel_tally_runs` (each run's totals),
`content_channel_tally_videos` (the newest run's videos; each run replaces
them; `detail` is `exact`, `waiting` to be read in full, `rough`, `month`
when the finder placed it, or `skipped` when YouTube would not show it) and
`content_channel_sample_made`. `0317` adds `pinned_at` and `notes` to each tally
and `content_channel_tally_pins`, applied locally and owed live with the deploy
that ships Pins and Notes. `0321` adds `new_videos_wanted_at` to each tally and
`content_channel_daily_reads`. It is applied locally as the dev server starts,
and owed live with the deploy that ships New videos.
