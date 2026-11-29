# Tools: the block of small tools, and YT Channel Tracker

The **Tools** block on the Projects dashboard's left panel holds small tools,
one row each. The first and only one so far is **YT Channel Tracker**. You
paste a YouTube channel and it counts the channel's long videos, Shorts and
live streams, and the views each side got. A tally can be saved, run again,
compared with other channels, and turned into an estimate of the money the
channel made. Since 29 Nov 2026 it is also where Research's Creators went:
a channel a project followed is a tally here, and Research shows a channel
as a column of Found videos.

Tyler, 28 Nov 2026: "Create a new block called "Tools" what this block does
is that it has various mini tools. The first tool is that I want to enter a
youtube url or username and the tool can tally how many videos are in long
form and how many short form. It can also tally how many views are long form
and how many are from short form and results can be saved." The 28 parts and
his answers are in `workspace/tasks/Tools/01-tools-block-yt-channel-tracker.md`.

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
- **Filed under a project:** "Tally this channel" from Research files the
  tally under that project.
- **Guests** sent from the Project app get no Tools block.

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

## The Tools block

- **Put on once.** The server puts the block on every person's Projects page
  the first time it is read, after the Dashboards block
  (`withToolsBlock` in `src/lib/social/projects-dashboard-page.ts`,
  `getProjectsPageAndSections` in `src/server/social/projects-dashboard.ts`).
  The page row remembers it (`sections.toolsBlockAdded`), so a block deleted
  afterwards stays deleted; "/" puts it back. The Commenting block, when it
  comes, goes after it: Dashboards, Tools, Commenting.
- **Its rows:** one per tool (`TOOLS` in
  `src/lib/content-app/channel-tracker/tools-search.ts`). A row opens the
  tool in the middle and right of the Projects dashboard at
  `/admin/projects?tool=yt-channel`, and the Dashboards block then has no row
  picked. Pressed again from inside a tally, the row goes back to the list.
- **Guests:** a guest's project page has no left panel, and every one of the
  tracker's endpoints is the signed-in admin's (`adminGet`, `adminPost`).

## The saved list

`?tool=yt-channel`: a row per saved tally, with its long videos, Shorts, money
and last run, and the long and Shorts views on a wide middle. One click shows
it on the right, a double click opens it (`one-click-two-clicks.md`).

- **Tally a channel** is the one primary button. Its dropdown takes a channel
  link, an @handle, a plain handle, a channel id or a video link
  (`readChannelInput` in `channel-input.ts`), and the project to file it
  under. Pressed, it reads the whole channel and the tally opens unsaved.
- **A channel already saved runs again in place**, so one channel is one
  tally.
- **One unsaved tally waits at a time.** Tallying another channel deletes the
  one before, and any unsaved tally a day old goes too.
- **The project dropdown** shows every project's tallies, the ones filed
  under no project, or one project's.
- **Select** in the ⋮ ticks rows. The "N selected" menu holds Compare side by
  side (2 to 4) and Delete.
- **The sample.** Each person gets one made-up tally, "Sample: Desk Stretch
  Daily", the first time the list is read, so the tool has something in it
  without a YouTube key (`src/server/content-app/channel-tracker/sample.ts`).
  It has two runs a week apart and CPMs of $4 and $0.05. It never runs again,
  and once deleted it stays deleted.

## One tally

`&tally=<id>`. The header: the arrow back to the list, then Videos, Months
and Runs as tabs, with no title, since the right panel names the channel
(Tyler, 29 Nov 2026, Misc 3: "Remove the title"); then the time dropdown, each tab's own
dropdowns, one primary button, and the ⋮ last. The primary button is Save
while the tally is unsaved and Run again once it is saved, reading
"Running…" while it reads the channel. The sample has neither, since it
never runs again.

- **In a header under 768px wide**, as on a phone, the tabs are one icon
  dropdown in their place, as the Commenting block's lists are; Long videos,
  Shorts or Live streams is its icon alone; Sort is left out, and the
  table's Views heading still sorts. At 390px wide the header is one line with nothing off its edge.
- **The address is read again** by the tool's page (`ToolsPage`), because the
  router hands down the address's own keys beside the checked ones. An old
  `pane=summary`, or any value the tool doesn't know, falls back to its
  default.

- **Videos** is the tab a tally opens on: every video of one side in the
  time picked, most viewed first, on the same table as Research's Found
  videos, with the sliding bar on the open row and each video's picture
  before its title. The dropdowns pick Long videos, Shorts or Live streams,
  and the sort: Most viewed, Newest, Longest or Most liked. The column
  headings sort too, and every column is as wide as its words, so Posted keeps
  the table's 24px from the edge (Misc 3: "col content is too close to the
  edge"). The search icon finds titles. Content's Grid / List switch still
  offers cards, upright for Shorts and wide for the rest, stretched to fill
  the middle's whole width, wide ones at least 14rem and Shorts at least 8rem
  (Misc 3: "Fill the whole width of the middle panel"). A tally starts on the
  table and this browser remembers the pick (`content-tally-layout`). An old address with `pane=summary` opens Videos.
- **Months:** a bar a month of each side, counting videos posted, views or
  money, and the same months in a table under it.
- **Runs:** every run, newest first, and what changed between the newest and
  the one before, such as "12 more Shorts, 1.2m more views on Shorts". With
  three runs or more, a dropdown picks the older one.
- **The time dropdown:** Last month, Last 3 months, Last 6 months, Last year
  or All time, by posting date. It narrows every tab. The posting pace always
  counts the last 90 days.
- **The ⋮:** Money (Long CPM, Shorts CPM, Watched out of 100) and Project fold
  open and save themselves, 700ms after the last letter and at once when a
  box is left. A box that fails its check keeps what was typed, is marked, and
  the error toast says why. Then Open on YouTube and Delete.
- **The right panel: the summary.** No video opens on its own, so a tally
  opens on the channel: its subscribers, last run, project and whether it is
  saved, then one card each, all narrowed by the time dropdown: each side's
  videos, views, average views, how long they usually run (the middle length
  once lined up) and how many a week over the last 90 days; Shorts' share of
  every 100 views and how the split was made; the money; the top 5 long
  videos and Shorts; the average views in each length band of long videos;
  the best weekday for each side (in UTC, needing 10 videos and 2 on a day);
  and the title words that win (words in at least two of the top quarter's
  titles that the rest use less, needing 8 videos). The header's arrows
  button shuts every card, and pressed again opens them all (Misc 3: "Add
  collapase and uncollapsed icon here"); each card remembers its own state
  after a reload.
- **The right panel: a video.** One click on a video shows it there instead,
  playing in YouTube's own embed, upright for a Short (Misc 3: "embedde
  youtube video here"; the nocookie address, as Research's videos use). The
  sample's videos are made up, so it says "A sample has nothing to play".
  Then its numbers, its money, Save to Vault and Open on YouTube, and an
  arrow at the top, "Back to the channel", to the summary. Save to Vault
  saves into the tally's project's Vault, or asks which project when it is
  filed under none.
- **A tally not read yet** (a followed creator turned into one, below) says
  "Not read yet" in the list, on every tab and on the right until Run again
  or the weekly run reads it, never "No long videos in this time". The
  weekly run reads unread tallies first. Their size is unknown, so the run
  counts on the most a read can cost (5,000 videos, 401 units) before it
  starts, then checks again once YouTube says how many videos there are.

## How a channel is read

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
  23 units. A read is refused before it starts when today's units would not
  cover its most (`unitsToRead`).

## The money

`moneyByVideo` in `src/lib/content-app/channel-tracker/tally.ts`.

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

## The weekly run

`weeklyTallyTick` in `tallies.ts`, the ticker job
`content-channel-tracker-weekly`. Each tick takes the 2 saved tallies longest
waiting whose last run is a week old, or that were never read, those first,
and reads them. A tally being read is claimed first, so two ticks never read
it twice. A tally whose read
would dip into the 1,000 units kept for searches somebody presses waits for
another day, as Research's daily checks do. It runs only with
`VIRAL_WATCH_ENABLED=1`, like every background YouTube read in the app. A run
that fails is tried again half an hour later.

## Inside a project's Research

- **The Channel column** of Found videos, between Video and Score, names who
  posted each video (`video-grid.tsx`). A channel with a saved tally is a
  link that opens it here; any other is plain text. The column is the first
  to drop on a narrow middle (`useChannelTallies` in `tools-page.tsx` reads
  each saved tally's channel id, `listTalliedChannels`). The video's right
  panel opens the tally from the channel's name too.
- **Nothing is tallied by searching.** A channel is tallied by hand, from
  Tally a channel here or from **Tally this channel**, a row in a found
  YouTube video's ⋮. That opens the tracker with the channel filled in and
  the project picked, then the address forgets both, so a reload does not
  open it again.
- **What went on 29 Nov 2026:** the Creators and Channels rows of Research's
  dropdown, the creator page, + Add → Follow a creator, the New posts switch,
  the 6-hourly creator watch, the Sounds list, the TikTok covers job, TikTok
  as a social Research reads, and pasting a TikTok or Instagram link
  (`finding-content.md`).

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

`drizzle/0261_content_channel_tracker.sql` and `0262`, both owed live at the
next deploy:
`content_channel_tallies`, `content_channel_tally_runs` (each run's totals),
`content_channel_tally_videos` (the newest run's videos; each run replaces
them) and `content_channel_sample_made`.
