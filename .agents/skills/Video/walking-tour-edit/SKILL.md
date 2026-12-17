---
name: walking-tour-edit
description: "Walking tour edit. Edits one of Tyler's walking videos in the Content app's video editor from his tour-guide prompt (tour-prompt.md): cuts the unusable footage, writes the walking-tour subtitles, builds the 15 second highlights preview with \"In this video...\", the fade-in, intro and outro subtitles, the YouTube description with chapters, and a click-bait YouTube title in the shape of the @Maximiniano walking channel, which also becomes the video's name in Content. Use when Tyler names this skill, or asks to edit a walking video, a city walk or a draft like \"Rain walk Toronto\" with his tour prompt."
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
  subtitles, not captions.
- **The highlights must show people or something interesting.** Empty streets
  and plain storefronts were rejected: "Select clips with people or
  interesting things in it".
- **Cut what can't be used:** the inside part at the start before the walk
  begins, any time he stands still (waiting at a light, stopped outside a
  shop), and any fumbling, such as a hand or the umbrella filling the
  picture, or his face at a door.
- **Never leave a gap.** When a clip goes, everything after it moves up.
  He saw the black gap and said "gap is not closed".
- **A subtitle belongs to the clip under it.** Deleting a clip deletes its
  subtitles, so put back any intro or outro lines a cut removes.

## Before you touch anything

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

## How to save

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

- `tracks[0]` is the top lane, where "In this video..." sits. `tracks[1]` is
  the footage.
- **A video clip** has `startMs`, `durationMs`, `trimStartMs` (where in the
  file it starts), `mediaId`, `url` (the 720p copy) and `sourceDurationMs`.
- **Fade-in:** `pictureFadeInMs` and `fadeInMs` (sound).
- **Transitions:** `transition: { kind: "crossfade", durationMs }` sits on
  the clip coming in.
- **A text clip** has `text`, `fontId`, `fontSize`, `color`,
  `highlightColor`, and `x` and `y`. `x` and `y` are the centre of the text,
  from 0 to 1.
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
sign-in). Give it the footage lane as JSON, dumped with psql.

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
piece keeps the 1.5 second fade-in. Check there is no gap and that the new
end equals the old end minus the cuts.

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

### 4. Highlights preview, 0:00 to 0:15

- **Five clips of 3 seconds,** all at the very start, with everything else
  moved 15 seconds later.
- **Choosing them:** moments with people or something interesting, such as
  crowds with umbrellas, lit holiday trees, a busy food hall or murals.
  Spread them across the walk.
- **No two clips side by side from the same camera file.** The last one
  can't share a file with the walk's first piece either. Long walks are a
  few big files, so choose the order to make this work.
- **Crossfades:** a 300ms crossfade on clips 2 to 5. Pick moments that are
  at least 0.3 seconds into their file, so the crossfade has footage to play
  through.
- **"In this video..."** goes on `tracks[0]` from 0 to 15000: `fontId`
  "inter", `fontSize` 56, `color` "#ffffff", `x` 0.17 and `y` 0.9 (bottom
  left). It has no background block, so leave `highlightColor` off the clip.
  Tyler, 6 Dec 2026: "make sure this text does not have the block bg".

### 5. Fade-in, intro and outro

- **Fade-in:** 1.5 seconds (`pictureFadeInMs` and `fadeInMs` of 1500) on
  the walk's first piece at 0:15.
- **Intro subtitle,** at 0:15 for about 4.5 seconds: one line setting the
  scene from the weather, season and route. Tyler's example: "Rain, holiday
  lights and the Mink Mile. / This is Toronto in December." The first 📍
  subtitle follows it.
- **Outro:** two subtitles on the last 9 seconds, ending 0.5 seconds before
  the end. One thanks the viewer for walking along, and one asks them to
  subscribe for the next walk. If the last tour subtitle runs into them,
  shorten it, keeping it at or under 20 characters a second.

### 6. YouTube description

Write it in the shape of `description-example.md`: a hook question, two
short paragraphs, the Filmed line, the CC line, chapters, then the closing
block and hashtags. The closing block has no "Like this video" line and no
Super Thanks or donation line (Tyler, 9 Dec 2026).

YouTube's chapter rules:
- the first chapter is `00:00 Highlights`;
- `00:15` is the walk's first stop;
- times only go forward and are at least 10 seconds apart;
- every chapter sits inside the video.

Give the length in whole minutes of the walk after the cuts.

### 7. YouTube title, and the video's name

Tyler, 9 Dec 2026: "Look at the channel @Maximiniano and copy his titles",
then "Adjust the skill to also add a title using this style of title". Then
on 16 Dec 2026: "adjust the walking tour edit skill to change the title for
the video edit too. Make it click baity". Copy the shape of the titles,
never one word for word, and push the hook harder than his.

- **The shape:** a hook, then ` | `, then the place or route and `4K`. His
  titles read like this:
  - "This Is New York on a Lunch Break | Midtown to Central Park 4K"
  - "Where Do 8 Million People Go at 5:00 PM? | NYC 4K Walk"
  - "You Only See This Side of Manhattan on Sundays | NYC Walking Tour 4K"
  - "AirPods On, Coffee in Hand. Manhattan Before 9AM | NYC 4K Walk"
- **Make the hook click bait.** It has to make someone stop scrolling and
  wonder what they will see. It names the city, not a street. Use one of
  these:
  - **A question only the video answers:** "Why Is Everyone in Toronto
    Outside in This Rain?"
  - **A bold claim:** "Nobody in Toronto Cares About the Rain".
  - **A surprise or a contrast:** "Toronto's Richest Street Looks Like
    This at Night".
  - **Something few people see:** hidden, secret, "most people never",
    "locals only".
  - **A real number,** such as the city's size or the hour: "Where Do 3
    Million People Go When It Rains?"
- **True to the footage.** Every claim in the hook is something the video
  shows. A title that promises what isn't there breaks YouTube's rules on
  misleading titles and loses viewers in the first minute.
- **After the bar:** the route as "A to B 4K" when the walk has a clear start
  and end, otherwise the street or the city with "4K" or "4K Walk".
- **Season:** one emoji just before the bar when the season is the story,
  such as 🎄 in December. No other emoji.
- **Words:** Title Case, under 80 characters, no dashes. At most one word in
  capitals, and only if it carries the hook, such as "NOBODY".
- **How many:** write five, pick the one with the strongest pull and say
  why.
- **Rename the video to your pick.** Copy `scripts/rename-video.test.ts`
  into the scratchpad, fill in the ids, the old name and the title, and run
  it the same way as the timeline saves. It refuses if the name has changed
  since you read it. Put the old name in your report so Tyler can put it
  back.

The first pick in this style, for the Yonge Street walk (4 Dec 2026,
Friday 6:41 PM, rain), was "It's Friday Night in Toronto and Nobody Cares
About the Rain | Yonge Street 4K". Tyler had not said yes to it.

To see the channel's newest titles again:

```
yt-dlp --flat-playlist --playlist-end 40 --print "%(title)s" "https://www.youtube.com/@Maximiniano/videos"
```

### 8. Report

- **Titles:** the five YouTube titles, your pick first, and that the video
  is renamed to it, with its old name.
- **What was cut:** each stretch with its new time and why.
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
- **Database port:** the live database's public port is off between runs.
  The coolify-de MCP opens it (Content DB, public port 54390) and closes it
  again with `is_public` false when you finish.
