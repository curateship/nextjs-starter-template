# Ads

**Ads**, in the editor's Tools panel under For YouTube, holds the tools for
putting ads into a video: a shelf of your ads, placing them for you, text ads
over the video, an AI sponsor read, and what the video's ads add up to. Tyler
asked for it on 4 Nov 2026 and picked the features over four rounds; the task
is `workspace/tasks/ads/01-sounds-and-ads.md`, and his answers there are the
rules.

It was a button on the left menu, after Sounds, until 8 Dec 2026, when Tyler
moved it into Tools ("Move ads and subtitles into tools",
[tools-panel.md](tools-panel.md)). The arrow in its heading goes back to the
Tools list. With no ads on the shelf it says "No ads yet. Each one stays
here for every video."

Its layout follows Tyler's picture of 26 Dec 2026 ("revamp ads ui"): Add an ad
in the heading, then three white cards. Your ads has how many there are, This
video has its ads on a bar and in a list, and YouTube ad breaks is last.

A guest sent from Project does not get Ads, the same as Sounds.

## What an ad is on the timeline

- **An ad is a clip with an ad mark** (`ad` on the clip in
  `src/lib/video/timeline-schema.ts`). The mark says which shelf ad it came
  from, whether the video pauses for it, whether somebody pays for it, and
  whether Place ads put it there.
- **Ads live on the Ads lane**, which always stays at the top so ads cover the
  video. Nothing else lands on it: a drop aimed at it goes to another lane, and
  a pasted ad comes in as a plain clip. Two ads at the same moment open a
  second Ads lane. The lane's icon is a megaphone, it has no grip, and its
  clips are coral with "Ad ·" before their name.
- **"Your video pauses" or "Ad plays over it", picked per ad.** Tyler, 4 Nov
  2026: "I pick per ad". Pausing cuts every lane at the ad's start and pushes
  the rest of the video later by the ad's length, so the video gets longer.
  Over leaves the video running underneath. The switch is in the Ad card at
  the top of the right-hand panel. A sponsor clip starts on pausing; a text ad
  always plays over.
- **A pause ad takes its gap with it.** Deleting it closes the gap and puts the
  footage it cut back into one clip. Anything laid across the gap since, such
  as music, loses the stretch inside it, so nothing ends up on top of anything
  else. A pause ad never cuts another ad in two: an ad already across that
  moment stays where it is. Dragging it, trimming it, changing its
  speed or fitting it to a length moves the video after it to match.
- **Dragging a pause ad** to a spot past its end puts it where that moment of
  the video is once its own gap closes: dropped at 8:00, an ad of 30 seconds at
  6:00 lands at 7:30. Dropped inside its own gap, where no video shows, it stays
  at its cut. Trimming its left edge keeps it at its cut and shortens the gap.
- **Every Tools → Ads action is one undo step.**
- **Locking the Ads lane** (the lock on its head) stops its ads being dragged,
  trimmed or cut, and stops later edits spreading them out again. The ads can
  still be picked, changed from the Ad card and taken off.

Everything about where ads go is plain arithmetic in `src/lib/video/ads.ts`,
shared by the editor, the server and the tests.

## The ads shelf

Each person's own, the same in every project, at most 200 ads
(`video_ads`, `drizzle/0153_video_ads.sql`). Tyler, 4 Nov 2026: "Video clips +
text ads".

The panel itself is only the shelf. Tyler, 4 Nov 2026: "all these should be in
+ dropdown", then "put it in the 3 vertical dot dropdown", "this should be an
option that drops down after clicking the ad" and "Put the add text add to the
+ dropdown". So the controls sit in three places:

- **The + menu** (the shell's folding menu) is for adding. Its Text ad row
  folds open to the words, the look, Add at playhead, Save to shelf and Write
  with AI. Under its line are Upload a sponsor clip (a video or sound file),
  From your media (the media library picker) and AI sponsor read.
- **Every ad on the shelf shows its options** on one line under its name: Paid,
  where it goes (Equal parts, Where viewers stay, At the start or At the end)
  and Place ads. Until 26 Dec 2026 a click on an ad dropped them down, for one
  ad at a time.
  - Where it goes is each ad's own, and Equal parts or Where viewers stay is
    kept for next time. At the start and At the end are not, because each click
    adds one more ad there.
  - The line wraps when the panel is narrow, or when "Where viewers stay" is
    picked. At the panel's very narrowest those three words end in "…".
- **Under the name is what it is and how long it plays:** "Video, 8s". The
  length is read from the file by the browser, so a file that will not open has
  none.
- **The This video card** is about this video's ads: how many Place ads puts in,
  where they are, and what they add up to
  ([below](#what-the-this-video-card-shows)). It was the heading's ⋮ until 8 Dec
  2026 (Tyler: "therees not enough things to require this").
- **Add an ad** is the heading's button, on a row of its own under the heading
  until the panel is dragged wider. It opens the + menu above, over the video.
  From 8 to 20 Dec 2026 it was the Your ads card's button.
- **Paid** is a tick on each ad: "Somebody pays you for this ad.", shown when
  you point at it. See [Paid ads](#paid-ads).
- **Each ad's top line** drags onto the timeline, by its six dots or anywhere
  else on it, and has a + to lay the ad at the playhead and a bin to take it off the shelf. Taking it off keeps the file in the
  media library and leaves ads already in videos alone.

## Placing ads

Say how many in the This video card, then **Place ads** on the ad you want.

- **Equal parts.** The video is split into one more part than there are ads,
  and an ad goes between each: 3 ads in a 12 minute video land at 3:00, 6:00
  and 9:00 before the two rules below move them. Tyler's own idea.
- **The first minute and the last 30 seconds stay clear.** Tyler, 4 Nov 2026:
  "First 60s, last 30s". When an equal spot falls outside that, the parts are
  measured inside it instead. A video too short to leave any room says so.
- **Each ad moves to the nearest pause between sentences**, within half a part
  of its spot, read off the captions' word times on the timeline. With no
  pause near, it at least moves to the end of the word it fell in. A video with
  no captions keeps the equal spots.
- **How many** is the number in the This video card's heading, "3 ads", stepped
  with − and + or typed. Changing it moves nothing until Place ads. It starts on what the length rules give the video (below),
  with "Settings suggests 2" under it, and can be changed before pressing. A video
  under the No ads under length is suggested 0, so the box goes down to 0, and
  Place ads with 0 places none and says "No ads to place."
- **Where viewers stay** places the ads where people kept watching longest,
  averaged over the viewer curves of the YouTube videos in this video's
  project (Tyler: "This video's project"), still at pauses and outside the clear
  ends. With fewer than 2 curves it says so and uses equal parts.
- **Pressing it again**, on the same ad or another, takes the ads it placed
  before off and lays a fresh set. Ads you put down by hand stay.
- **At the start and At the end** put the picked ad at 0:00 or after the last
  of the video, on purpose, past the clear ends.

## Ads stay spread after edits

After an edit makes the video longer or shorter, every ad Place ads put down
moves to keep its share of the way through, still at a pause and outside the
clear ends, in the same undo step as the edit. Cutting a minute off a 12 minute
video with ads at 3:00, 6:00 and 9:00 moves them to 2:45, 5:30 and 8:15.

An ad you dragged by hand is no longer Place ads' to move, and a locked Ads
lane is left alone. A slider or typing waits for the edit that ends it.

## Text ads

Words only, along the bottom of the video, for 8 seconds, over the video, with
a short fade at each end. Tyler, 4 Nov 2026: "Words only" and "Bottom, 8
seconds". Type the words in the Text ad section and press Add at playhead.

- **Clear of the platforms' buttons.** On a tall 9:16 video a text ad is kept
  inside the safe box (`safe-box.md`) of the platform the captions are set for,
  or, with none picked, inside the edges every platform covers.
- **Saved looks.** With a text ad picked, the Ad card's Save this look keeps
  its font, size, colours and box under a name (`video_ad_looks`), 50 at most. The Look
  picker in the Text ad section lays new text ads in it.
- **Write with AI.** Type a few words about the product and press Write with
  AI; the AI writes the ad's words, at most 12, keeping names, codes and prices
  as typed. The price shows on the button.

## The AI sponsor read

The + menu's AI sponsor read: say what the sponsor sells, pick 15, 30 or 60
seconds (Tyler: "I pick each time") and one of your own cloned voices. The
server refuses any other voice, because a language copy says the read again
with that voice at ElevenLabs. The AI
writes about 170 words a minute of read, your voice says it, and it lands on
the shelf and at the playhead. The price shows on the button and counts toward
the video's AI spend limit. The shelf keeps the read's script and voice, so a
language copy can say it again.

## Paid ads

An ad has a **Paid** tick, because YouTube asks on every upload whether
somebody paid for something in the video. Tyler, 25 Dec 2026: "A Paid tick on
each ad" (`workspace/tasks/Features/18-claude-key-walk-colour-and-five-more.md`,
Part 6).

- **On the shelf** it is off to start with, and on for an AI sponsor read. Ads
  from before the tick start without it (`video_ads.paid`, `drizzle/0326`).
- **A placed ad carries its own** (`ad.paid` on the clip). Ticking it on the
  shelf changes the ads already placed from it in the open video, as one undo
  step, and no other video. An ad taken off the shelf keeps what it had.
- **The Ad card** on the right shows it and can change it for that one ad. That
  is the only place for a text ad added at the playhead, which is on no shelf.
- **An export remembers** whether each of its ads was paid for, because the
  video may change after (`paid` in `video_render_jobs.ads`). New post on
  YouTube starts its Paid promotion tick from that
  ([youtube-module.md](youtube/youtube-module.md#paid-promotion)). An export
  from before the tick has no answer, so that tick stays off.

## Sound and length

- **Fades.** Every ad fades in and out over half a second.
- **Volume matches the voice.** When a sponsor clip is laid, its loudness and
  the voice's are measured with ffmpeg (each file once, kept in
  `video_media_loudness`; a measurement that failed is not kept, so the next
  ad tries again). An ad louder than the voice is turned down by the
  difference: 6 decibels louder plays at half volume. A quieter one plays as
  recorded, because a clip can only be turned down. The voice is the file heard
  longest that is not on a music lane or an ad. A video over 1GB with no smooth
  copy yet is not measured, and its ads play as recorded.
- **Fit to a length.** The Ad card's Fit to a length speeds the ad up, never
  past 1.2 times, then trims the end for whatever is still over. A 33 second ad
  fits 30 seconds by speed alone. A text ad just runs that long.
- **Music under an ad** already drops by itself, because ducking lowers a music
  lane under anything else making sound.

## What the This video card shows

From Tyler's picture of 26 Dec 2026. With no ads on the timeline it says "None
placed yet."

- **The bar** is the whole video, ads included, with a black mark as wide as
  each ad is long and the ad's number over it. Where two numbers would overlap,
  the later one is left out and its mark stays.
- **The list** has every ad in the order they play: its number, its name, and
  "2:00 to 2:08, 8s".
  - **A click** picks the ad on the timeline and moves the playhead to it, as in
    Clip preview's list.
  - **Dragging one by its six dots** trades places: the moments that have an ad
    stay the same, and the ads move between them (`reorderAds`). Each keeps its
    own length, so the video after a longer one moves, and the subtitles move
    with it. Trading with an ad you put down by hand makes both of them yours, so
    later edits and Place ads leave both where they are. With the ads locked, or
    with one ad playing over another that stops the video, it says so and moves
    nothing.
  - **×** takes that one ad off and closes its gap.
- **Swap** is under the ad you click, when the shelf has another
  one. It turns every ad from the same shelf ad into the one you pick, in its
  place and mode. A different length moves the video after a pause ad. Until 26
  Dec 2026 it had a line of its own in this card.
- **Too many ads:** past the limit set in Settings, a red box under the bar says
  "Too many ads. Settings allows 15 out of every 100 seconds, and this video has
  27." The last number is rounded up, so a video just over the limit never reads
  as the limit itself.
- **Along the foot:** "31s of ads in 8:00", and **Take every ad off**, which
  removes them all and closes every gap.
- **Each change is one Undo.**

## YouTube ad breaks

A card under This video that finds good moments for YouTube's own ads, to paste
into YouTube Studio. Tyler picked it on 26 Dec 2026. It took the place of Copy ad
break times, which copied where his own ads start, and left the project's intro
out of the times.

- **How often:** one every 8 minutes to start with (Tyler: "Every 8 minutes"),
  from 3 to 60. The number is saved with the video, and each change is one Undo.
- **Where each one goes:** "Just before a new place". Around 8:00, 16:00 and so
  on it takes the nearest 📍 subtitle within 2 minutes and uses the last whole
  second before it. The ad plays, then the walk comes back with the new place.
- **With no 📍 near,** it uses the nearest cut between two pieces of footage, and
  with no cut the nearest second with no subtitle.
- **Never on a subtitle.** The whole second that is shown and copied is the one
  checked.
- **Never close together.** Two breaks are at least half the minutes apart, so 4
  minutes at "every 8", and below every 4 minutes the search shrinks to that half.
- **Away from his own ads:** at least 2 minutes from the start and the end of
  each, text ads too (Tyler: "Away from sponsor ads").
- **A break with no spot** is left out, and its row says why.
- **After Place ads there is usually no room.** The settings start at one of his
  ads every 4 minutes, and no moment between two of those is 2 minutes from both.
  The card then shows one line in place of the rows.
- **The ends stay clear:** the first minute, the last 30 seconds, the intro and
  the outro. A video just over 8 minutes gets one, halfway if 8:00 is too near
  the end.
- **The times are the exported video's.** The intro is counted first, and a line
  says so. A click on a time moves the playhead to that moment on the timeline.
  An export with the intro switched off starts earlier by the intro's length.
- **When the intro's or outro's length can't be read,** the card says so with Try
  again and gives no times.
- **Under 8 minutes,** intro and outro included, it lists nothing: YouTube allows
  ad breaks from 8 minutes.
- **Nothing is drawn or saved.** The spots are worked out from the video as it is
  now (`src/lib/video/ad-breaks.ts`), so every edit moves them.

YouTube's help page says you type a start time for each ad break, which is why
each row has its own copy button: https://support.google.com/youtube/answer/6175006.
How Studio wants a time typed has not been seen in a signed-in Studio.

## Settings → App settings → Ads

One set of rules for the install, saved as you type (`ad-settings.tsx`,
`video_settings.ad_rules`). Tyler: "I set them in settings".

- **No ads under** 1 minute, **one ad up to** 8 minutes, **then one every** 4
  minutes. 12 minutes is 3 ads; 9 minutes is 2.
- **Warn when ads fill more than this many seconds in every 100**: 15. 2
  minutes of ads in a 12 minute video warns; 1 min 30 does not.

## Outside the editor

- **Progress bar marks.** A video with a progress bar
  ([progress-bar.md](progress-bar.md)) shows a small mark where each ad break
  starts, in the preview and the export.
- **The viewer curve.** Each export keeps where its ads were
  (`video_render_jobs.ads`), and its YouTube viewer curve
  ([retention-curve.md](retention-curve.md)) draws a dashed line at each, with
  how many out of 100 were watching just before and just after it.
- **Language copies.** Tyler: "Translate everything". A copy in another
  language translates every text ad and says each AI sponsor read again in that
  language with the same voice, fitted to the read's spot. The copy's new
  voice and its captions pause at every pause ad the way the video does
  ([another-language.md](another-language.md)).
- **Carousels.** Under Add slide, **Add an ad slide** puts a shelf ad in as the
  last slide (Tyler: "Last"): a sponsor clip as a full video slide, a text ad
  as words across the middle in its look. A sound with no picture is not
  offered.
