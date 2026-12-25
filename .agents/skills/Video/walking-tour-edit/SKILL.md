---
name: walking-tour-edit
description: "Walking tour edit. Edits one of Tyler's walking videos in the Content app's video editor from his tour-guide prompt (tour-prompt.md): cuts the unusable footage, writes the walking-tour subtitles, the vibe subtitles (how busy it is, the weather, what people wear, rush hour), the intro and outro subtitles, lays a \"Turn on CC\" text on the picture just after the preview, the YouTube description with chapters, and a click-bait YouTube title in the shape of the @Maximiniano walking channel, which also becomes the video's name in Content. Use when Tyler names this skill, or asks to edit a walking video, a city walk or a draft like \"Rain walk Toronto\" with his tour prompt."
---

# Walking tour edit

Turns a raw walking video in Content's video editor into a finished draft.
Tyler first ran this on "Rain walk Toronto" (6 Dec 2026). Every rule below
comes from something he asked for or corrected that day.

The words follow `tour-prompt.md`, which is his own prompt, word for word.
This file says where those words go and how the video around them is cut.

## What Tyler gives you

- The draft's name, for example "Rain walk Toronto".
- Usually a map screenshot and a line in his format: city / route · date and
  time · weather · direction · length · anything notable on camera.

If something is missing, work it out from the footage and say what you
assumed. Don't ask for it first.

## Rules he set

- **Tour text goes in the Subtitles panel,** never as text clips on the
  picture. These are `timeline.subtitles` lines. He was angry when they went
  on a lane: "you had the caption tool right there". They are called
  subtitles, not captions. The one text on the picture is the "Turn on CC"
  line (step 6), which is there for viewers who haven't turned subtitles on.
- **Subtitles carry the vibe too,** not only places. Tyler, 17 Dec 2026:
  "add more captions to include the vibes like if the street is busy or
  not, the weather if its cold or warm, what people are wearning. if its
  5pm or rush hours and talk about rush hours etc... make it feel
  naturals."
- **Tell viewers to turn on CC.** Tyler, 17 Dec 2026: "Add a text elements
  on video to tell viewers to turn on captions for discriptions on the
  screens after the previews".
- **Never say when it was filmed.** Tyler, 18 Dec 2026: "Remove any
  mentions of when (date) the video was filmed from captions to
  discriptions". No date, month or year anywhere the viewer reads: the
  subtitles, the "Turn on CC" text, the description or the title. That
  rules out "Dec 4, 2026", "in December", "early December" and "this
  winter's". The weekday and the hour still go in the vibe subtitles, such
  as "Friday rush hour", because Tyler asked for those on 17 Dec 2026. The
  date he gives you is still how you work out the light, rush hour and the
  season. Season words such as holiday lights and snow are fine.
- **No time or day in the title or the description,** and mix the hooks.
  Tyler, 24 Dec 2026: "For title, ask a queestion and dont mention time and
  day. mayhbe something like 'whts toronto light at night?'", then "update the
  description and the skill too but mix it up. Some videos with questions and
  others with a good statement hook". No hour, "5PM" or "Friday" in either.
  "At night" and "after dark" are fine. The vibe subtitles still say the hour
  and the weekday.
- **The subtitles wait for the text on the picture.** The first subtitle
  starts 2 seconds after the "Turn on CC" text is gone, and after the
  Subscribe sticker is gone when the video has one. Tyler, 24 Dec 2026: "the
  subtitles text needs to wait for 2 seconds to appear after the turn on
  subtitles text and subscribe and bell".
- **The Subscribe sticker waits for the text.** It comes in 2 seconds after
  the "Turn on CC" text does. Tyler, 24 Dec 2026: "the subscribe and bell
  graphic appear too fast after the turn on cc text. make it wait 2 secs".
- **No highlights preview.** The video starts on the walk at 0:00. Tyler
  lays the preview himself with the editor's Clip preview tool, which also
  lays its fade-in and "In this video..." and moves the subtitles and the
  description's times. Tyler, 16 Dec 2026: "adjust the skill to remove the
  preview clips ... I will do them myself".
- **Cut what can't be used:** the inside part at the start before the walk
  begins, any time he stands still (waiting at a light, stopped outside a
  shop), and any fumbling, such as a hand or the umbrella filling the
  picture, or his face at a door.
- **Never leave a gap.** When a clip goes, everything after it moves up.
  He saw the black gap and said "gap is not closed".
- **A subtitle belongs to the clip under it.** Deleting a clip deletes its
  subtitles, so put back any intro or outro lines a cut removes.

## Reading and saving with Claude's key

This is the way to do it once Tyler has made the key: Settings, App settings,
Claude, on the live site. `scripts/draft.mjs` reads and saves the draft through
Content's own address, so the database's port stays closed.

```
node scripts/draft.mjs list "rain walk"
node scripts/draft.mjs read <draft id> $SCRATCH/draft
node scripts/draft.mjs save-timeline $SCRATCH/draft
node scripts/draft.mjs save-description $SCRATCH/draft
node scripts/draft.mjs rename $SCRATCH/draft "<the picked title>"
```

- **Ask Tyler to close the editor first.** A save is refused while the draft is
  open there. `read` says when it is.
- **`read` writes four files:** `draft.json` (what it was when read, with
  `other_videos` for step 8's question or statement title; never edit it),
  `timeline.json` and `description.txt` (edit these), and `lane.json` (the
  footage, straight into `frames.py`).
- **Save once for each step,** not once for each line. Each timeline save puts
  "Before Claude's save" in History, which holds 20.
- **"Read it again" means Tyler changed it.** Read it into a new folder, make
  your change on his version, then save. Never edit `draft.json` to get past it.
- **The script checks before it sends:** no gap in the footage, every subtitle
  passing the check, and a title under 80 characters with no dash.
- **Never type, print or ask for the key.** If the script says there is none,
  tell Tyler where to make it. He pastes it into
  `apps/content/.env.local.claude` himself.

**Only until the key is live,** the three sections marked "Old way" below, and
`scripts/edit-timeline.test.ts` and `scripts/rename-video.test.ts`, still work
through the database. Delete them after the first walk edited with the key.

## Before you touch anything (Old way)

1. **The walking drafts are on the live database.** Local Content has its
   own database, so the editor on port 3029 doesn't show them. Every save
   below changes Tyler's real draft on the live site.
2. **Find the draft.** `video_project_videos` holds it: `id`, `user_id`,
   `version`, `timeline`, `description`. The live address is
   `CUSTOM_SHELL_DATABASE_URL` in `apps/content/.env.local.live`, and psql
   needs the sandbox off. Open the database's port first (see Known traps)
   and close it when you finish. Footage files are in `media`, not
   `custom_shell_media`.
3. **Read the draft again right before every save.** Tyler edits in the
   editor between your steps. Each save checks the `version` it read, and
   your script has to stop if it changed.

## How to save (Old way)

Write a vitest file in the scratchpad and run it from `apps/content`:

```
npx vitest run --dir $SCRATCH $SCRATCH/step.test.ts
```

`scripts/edit-timeline.test.ts` is the template. Copy it, fill in `change()`,
and set `EXPECTED_VERSION` to the version you just read. Its rules:

- It refuses any database that isn't the Content one.
- It refuses a draft whose version moved on.
- It saves through `writeVideoTimeline` (`src/server/video/project-videos.ts`).
- That function can throw "The storage public URL is not set" after the
  save has already landed. The template ignores that error. Check the new
  version in the database rather than running the script again.

Save the description with `saveVideoDescription`
(`src/server/video/video-description.ts`). It doesn't change the version.

Rename the video with `scripts/rename-video.test.ts`, which saves through
`renameVideo` (`src/server/video/project-videos.ts`). The name sits outside
the timeline, so it doesn't change the version either, and an editor open
on the video carries on saving.

## The timeline

- `tracks[0]` is the top lane; leave what is on it alone. The only clip the
  skill adds there is the "Turn on CC" text (step 6). `tracks[1]` is the
  footage.
- **A video clip** has `startMs`, `durationMs`, `trimStartMs` (where in the
  file it starts), `mediaId`, `url` (the 720p copy) and `sourceDurationMs`.
- **A subtitle** is `{ id, startMs, endMs, text }`, with a `\n` between its
  two lines.
- **The subtitle check:** at most 42 characters a line, 2 lines, and 20
  characters a second. A tour caption of 3 or 4 lines becomes two or three
  subtitles, each `📍 Place` line staying with the line after it.

## The steps, in this order

Cut first. Every time after that is then final, so subtitles and chapters
are only placed once.

### 1. Watch the footage

`scripts/frames.py` pulls frames from the 720p copies (public addresses, no
sign-in). Give it the `lane.json` that `draft.mjs read` wrote. (Old way: dump
the footage lane with psql.)

Write down the vibe as you go too, for step 4: how busy the sidewalks and
the road are, what people are wearing, the light, the weather, and where
it changes.

- `sheets`: one frame every 4 seconds, 48 to a sheet, named by timeline
  second. Read every sheet and write down the route as you go: street,
  landmark, inside or outside.
- `still`: lists every stretch of 6 seconds or more where the picture barely
  changes. A quiet street can score as still while he is walking, so look
  at each one.
- `seconds A B`: one frame a second between two timeline seconds. Use it to
  set each cut to the second.

### 2. Cut

Make a list of `[from, to]` seconds to remove.

- **Inside at the start:** remove everything before he is outside walking.
- **Standing still:** remove waits at lights and stops outside shops,
  usually 15 to 40 seconds each.
- **Fumbling:** remove any stretch where the umbrella, a hand or his face
  fills the picture.
- **Somewhere he went inside:** keep it if it's a stop worth seeing (Eataly
  stayed). Ordering at a counter and a worker's face filling the picture
  get cut. When unsure, keep it and name it in your report as his call. He
  cut the whole Chick-fil-A stop himself.

Split each clip around the cuts and lay the pieces end to end. Give each
new piece a fresh `id`, its own `trimStartMs` and its own length. The first
piece starts at 0:00. Check there is no gap and that the new end equals the
old end minus the cuts.

### 3. Tour subtitles

- **Write them:** follow `tour-prompt.md` for the words, in the order the
  places pass on screen, and check each fact with a web search.
- **Check them first:** before saving, look for lines over 40 characters,
  under 2 or over 4 lines a caption, and the banned openers and stale words
  the prompt lists. Also look for dashes, because Tyler doesn't want them on
  screen.
- **Place them:** put each one where its place first shows in the frames,
  not where the map says.
- **Split them:** turn each into subtitles that pass the subtitle check.

### 4. Vibe subtitles

These sit between the 📍 subtitles and say what it feels like to be there,
the way a friend would mention it in passing.

- **What they talk about:**
  - how busy it is: a packed sidewalk, a quiet side street, a line out the
    door, traffic backed up;
  - the weather and how it feels: cold, mild, warm, wet, windy, the light
    going;
  - what people are wearing: puffer jackets, toques, umbrellas, shorts and
    t-shirts;
  - the hour: rush hour, the lunch crowd, a late night, a slow Sunday
    morning.
- **Rush hour:** only on a weekday, roughly 7 to 9:30 AM or 4 to 7 PM, and
  only when the frames show it: crowds at the crossings, cars backed up,
  people walking fast to the subway. Say what is going on, such as everyone
  heading home from the office towers. Never on a weekend.
- **The clock at each moment:** the filming time Tyler gives is when the
  raw footage starts. Add how far into the raw file the moment is (the
  clip's `trimStartMs` plus the time into the clip), never the time after
  the cuts.
- **True to the frame.** Each one says something visible at that second.
  Cold needs coats, breath or snow on screen; busy needs the crowd on
  screen. Give a temperature only when Tyler gave one.
- **Natural.** One or two short lines, as if said out loud: "Friday rush
  hour.\nEveryone's heading for the subway." "Cold enough for the big
  coats tonight." "Quiet for a Saturday.\nMost people stayed in." No 📍
  and no "Fun fact:". The tour prompt's banned openers, stale words and the
  no-dashes rule still apply.
- **How many:** about one every minute or two of walk, in the gaps between
  📍 subtitles and never on top of one. Add one where the vibe changes: the
  crowd thins, rain starts, the lights come on. Never say the same thing
  twice; a second cold line has to notice something new.
- **The subtitle check** applies the same as to the 📍 subtitles.

### 5. Intro and outro

- **Intro,** always the first subtitles: 2 seconds after the "Turn on CC"
  text is gone (step 6), so from 0:08.5 of the walk. Two subtitles of about
  4 seconds each. One says hi and where he is, the other where he is walking
  to today: "Hi! I'm in downtown Toronto, / on Bay Street just south of
  Queen." then "Today I'm walking over to Yonge Street, / then up toward
  Dundas Square." No month in either. Tyler, 24 Dec 2026: "the first text
  starts too arubptly. should say where i am and where im walking to today".
- **Then the first 📍 subtitle.** A place that has gone out of view by then
  keeps its subtitle, with a pointer back: "The stone block we passed on the
  left."
- **Outro:** two subtitles on the last 9 seconds, ending 0.5 seconds before
  the end. One thanks the viewer for walking along, and one asks them to
  subscribe for the next walk. If the last tour subtitle runs into them,
  shorten it, keeping it at or under 20 characters a second.

### 6. Turn on CC text

Subtitles only show for viewers who turn on CC, so a text clip on the
picture tells them to, right after the preview.

- **Words:** "Turn on CC (subtitles) for the stories along the way", the
  description's CC line without its 📍.
- **When:** from 0:01.5 to 0:06.5 of the walk (`startMs` 1500,
  `durationMs` 5000). The skill lays no preview, but when Tyler lays one
  with Clip preview, every clip on every lane moves later by the preview's
  length (`apps/content/workspace/docs/clip-preview.md`), so the text
  lands just after it. The 1.5 seconds leave room for the preview's fade
  into the video.
- **Where:** on `tracks[0]` when nothing there overlaps those seconds,
  otherwise on a new lane added at the top. Top middle of the frame (`x`
  0.5, `y` 0.12), clear of the subtitles at the bottom and the preview's
  "In this video..." at the bottom left.
- **Look:** Inter, size 48, white, with a black outline 4 thick, so it
  reads on a bright sky and at night.
- **The clip:** `{ id, kind: "text", name: "Turn on CC", startMs: 1500,
  durationMs: 5000, trimStartMs: 0, text, fontId: "inter", fontSize: 48,
  color: "#ffffff", strokeColor: "#000000", strokeWidth: 4, x: 0.5, y: 0.12 }`.
- **Once:** if the timeline already has a text clip with these words, leave
  it as it is.
- **With a Subscribe sticker:** lay one only when Tyler asks. It goes under
  the text, starts 2 seconds after the text does (`startMs` 3500) and runs
  4.5 seconds, which its mouse needs for both clicks. Keep the text up until
  the sticker goes (`durationMs` 6500), so the first subtitle starts at
  0:10. The Subscribe click sound goes 1.1 seconds into the sticker. The bell
  gets a soft ding at 2.2 seconds: the first 0.8 seconds of the "Chime"
  starter sound (`durationMs` 800, `fadeOutMs` 700, `volume` 0.2). Tyler,
  24 Dec 2026: "the bell should sounds like a bell sound". The starter
  sound called "Ding" at volume 0.4 was "too oxnoxious", so don't use it.
- **By hand:** the editor has the same text as a tile, Elements → Social →
  "Turn on CC" (`apps/content/workspace/docs/social-stickers.md`).

### 7. YouTube description

Write it in the shape of `description-example.md`: a hook, two
short paragraphs, the CC line, chapters, then the closing block and
hashtags. The hook says the same thing as the title: a question when the
title is a question, a statement when it is a statement. No Filmed line and
no date, month, year, weekday or hour anywhere in it, hook included (Tyler,
18 and 24 Dec 2026, see Rules he set). The closing block has no "Like this
video" line and no Super Thanks or donation line (Tyler, 9 Dec 2026).

YouTube's chapter rules:
- the first chapter is `00:00`, the walk's first stop. No `00:00
  Highlights` line: the Clip preview tool adds it, and moves every time
  later, when Tyler lays a preview of 10 seconds or more
  (`apps/content/workspace/docs/clip-preview.md`, Timestamps);
- times only go forward and are at least 10 seconds apart;
- every chapter sits inside the video.

Give the length in whole minutes of the walk after the cuts.

### 8. YouTube title, and the video's name

Tyler, 9 Dec 2026: "Look at the channel @Maximiniano and copy his titles",
then "Adjust the skill to also add a title using this style of title". Then
on 16 Dec 2026: "adjust the walking tour edit skill to change the title for
the video edit too. Make it click baity". On 24 Dec 2026 he took the time and
day out and asked for a mix of questions and statements (see Rules he set).
Copy the shape of the titles, never one word for word, and push the hook
harder than his.

- **Question or statement:** read the names of the other walks in the same
  project first (`other_videos` in `draft.json`, newest first; old way:
  `video_project_videos`). If the last finished
  walk has a question, write a statement this time, and the other way round.
  - **A question** is short and plain, the way a friend would ask it: "What's
    Toronto Like at Night? | Bay Street to Yonge 4K". That one is his idea.
  - **A statement** makes one bold claim the video proves: "Toronto's Richest
    Street Looks Unreal After Dark | Bloor Street 4K".
- **The shape:** a hook, then ` | `, then the place or route and `4K`. The
  channel's titles read like this. Some name an hour or a day, and Tyler's
  never do:
  - "This Is New York on a Lunch Break | Midtown to Central Park 4K"
  - "Where Do 8 Million People Go at 5:00 PM? | NYC 4K Walk"
  - "You Only See This Side of Manhattan on Sundays | NYC Walking Tour 4K"
  - "AirPods On, Coffee in Hand. Manhattan Before 9AM | NYC 4K Walk"
- **Make the hook click bait.** It has to make someone stop scrolling and
  wonder what they will see. It names the city, not a street. Use one of
  these:
  - **A question only the video answers,** on a question walk: "Why Is
    Everyone in Toronto Outside in This Rain?"
  - **A bold claim:** "Nobody in Toronto Cares About the Rain".
  - **A surprise or a contrast:** "Toronto's Richest Street Looks Like
    This at Night".
  - **Something few people see:** hidden, secret, "most people never",
    "locals only".
  - **A real number,** such as the city's size, never the hour: "Where Do 3
    Million People Go When It Rains?"
- **True to the footage.** Every claim in the hook is something the video
  shows. A title that promises what isn't there breaks YouTube's rules on
  misleading titles and loses viewers in the first minute.
- **After the bar:** the route as "A to B 4K" when the walk has a clear start
  and end, otherwise the street or the city with "4K" or "4K Walk".
- **Season:** one emoji just before the bar when the season is the story,
  such as 🎄 for holiday lights. No other emoji, and no month, year, weekday
  or hour in the title.
- **Words:** Title Case, under 80 characters, no dashes. At most one word in
  capitals, and only if it carries the hook, such as "NOBODY".
- **How many:** write five, three of the kind this walk gets and two of the
  other. Pick the strongest of the three and say why.
- **Rename the video to your pick** with `draft.mjs rename`. It refuses if the
  name has changed since you read it. Put the old name in your report so Tyler
  can put it back. (Old way: copy `scripts/rename-video.test.ts` into the
  scratchpad, fill in the ids, the old name and the title, and run it the same
  way as the timeline saves.)

To see the channel's newest titles again:

```
yt-dlp --flat-playlist --playlist-end 40 --print "%(title)s" "https://www.youtube.com/@Maximiniano/videos"
```

### 9. Report

- **Titles:** the five YouTube titles, your pick first, and that the video
  is renamed to it, with its old name.
- **What was cut:** each stretch with its new time and why.
- **Vibe subtitles:** how many, and two or three of them with their times.
- **Turn on CC text:** where it sits, and that it moves after the preview
  once he lays one.
- **New length:** how long the video runs now.
- **Your calls:** anything you decided that is his to change.
- **Link:** finish with
  `https://content.barelycompany.com/admin/video-editor/<project id>?video=<video id>`
  and which times to play.
- **Reload first:** tell him to reload the editor before his next change,
  because the open tab holds the old version.

## Known traps

- **Preview pauses:** the editor used to pause at crossfades and at cuts
  within one file. That was fixed on 6 Dec 2026 (see
  `apps/content/workspace/docs/editor-preview-playback.md`). If he reports a
  pause again, read that doc before guessing.
- **Watching it play:** the drafts are on the live site, which the test
  account can't open. Say plainly that you didn't watch it play, and give
  him the times to check.
- **Database port (Old way):** the live database's public port is off between runs.
  The coolify-de MCP opens it (Content DB, public port 54390) and closes it
  again with `is_public` false when you finish.
