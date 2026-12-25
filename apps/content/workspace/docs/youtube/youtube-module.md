# YouTube

YouTube is Promo's eighth network: a project's channels upload videos and
Shorts from the Archive, the AI writes their titles, descriptions and tags,
and Promo reads each channel's numbers and the comments under its videos
once a day. The task is `workspace/tasks/YouTube/01-youtube-features.md`.

## Tyler's answers, 26 Nov 2026

These outrank the code.

- **"Both from the start."** A channel runs in a browser profile or on a rack
  phone, picked when it is added. An important channel still runs on a phone
  only.
- **"Start at 3 a day."** Each channel may upload 3 videos a day, Shorts
  included, his to change in Settings → Behaviour.
- **"I want to have discription templates so we can use similiar structure
  every time for certain video."** Templates are "Inside each project", and
  each is "A list of sections".
- **"A tick on each upload."** YouTube's question about altered or synthetic
  content is a tick in New post, off to begin with.
- **"Once a day."** A channel in a browser has its comments read once a day.
- **"Three to pick from."** Write offers three titles.
- **"Never a link."** An answer to a comment under a video never carries one.
- **"Yes, from the phone too."** A channel on a phone uploads long videos as
  well as Shorts.

Chosen by the task file, and his to change: every upload goes up Public and
"No, it's not made for kids".

## Where it is

A project adds YouTube from Add network, as any network. YouTube has a Posts
row and no Commenting row: finding other people's videos to comment on was
not picked.

- **Middle column:** two tabs. **Posts** lists every video and Short the
  project uploaded: its title, a Short or video mark, the channel, the status,
  the views, likes and comments, and when it went up. **Comments** lists what
  people wrote under them (`?view=comments`).
- **The middle header** is the project's one header (`list-header.md`): the
  project's controls, "YouTube" and the list dropdown (Posts, Comments,
  Voices, Accounts), then **New post** and the project's ⋮. **Jobs** is an
  action on the ⋮'s General tab, and the description templates are its
  **Templates** tab (Tyler, 27 Nov 2026: "Move jobs button here", and of the
  templates button, "This should be in here").
- **New post** opens New YouTube video in a popover under the header's +
  (Tyler, 2 Dec 2026), the form below unchanged.
- **Right column:** the project's channels, each with where it runs, whether
  it is signed in and its last upload (`network-modules.md`), or an open
  comment with its answer box (`?comment=<id>`).
- **Tables fold** the channel and the date into the line under the title when
  the column is narrower than 56rem, as Instagram's do.
- **A guest** sent from Project sees the module and answers comments. Uploads
  and templates are the owner's.

## New post

From top to bottom, in New post's popover, as Tyler condensed it on 2 Dec
2026 ("new post popover needs to be more condense and simplified"):

1. **Title, Description, Tags** ("these should be above the images"). Each
   with its count: 100 characters, 5,000 characters, and 500 for every tag
   together with a comma between each. Tags are typed with commas; a repeat
   or a # is dropped. Three titles from Write with AI show above Title as
   buttons to pick from.
2. **What the video is about** ("this should be in the bottom be tags"). A
   line or two for the AI, never posted.
3. **Description template and Write with AI on one row** ("the write with ai
   button can be one row as selecting template"). No template, or one of the
   project's; Write with AI writes the three titles, the description and the
   tags in the picked channel's voice. When any of the three boxes held words,
   **Undo rewrite** shows under the row and puts all three boxes back as they
   were when the AI's words landed. A second Write with AI over untouched AI
   words still goes back to yours. It goes once the video is uploaded.

   2 and 3 sit in the **AI** card under the images (below), not here.
4. **Video and Thumbnail side by side** ("video and thumbnail can be one
   row"). Empty, each dashed box holds its two ways in as buttons, **Pick
   video** (or **Pick image**) for the media library and **From archive**
   (Tyler, 2 Dec 2026: "in the video and thumbnail image placeholder. put 2
   buttons there"); filled, it shows the file, a press picks another and the
   × clears it (`youtube/media-slot.tsx`). YouTube picks a frame when there
   is no thumbnail, which the Thumbnail label's hint says.
   Under them, the **AI** card, drawn as Trade's Exit card (`OptionCard` in
   `social/option-card.tsx`): a grey card with a tick, "AI" and its hint, and
   a fold arrow. Tyler, 2 Dec 2026: "add these elements into a checkbox called
   "Ai" and when checked. All these shows up", "Put them in a toggle", then
   "look like that". A press anywhere on its strip ticks it ("clicking the
   whole body should select it"). The tick is off when the popover opens;
   ticked, the card
   opens with What the video is about, the template with Write with AI, and
   YouTube's own **AI-made or altered** tick (its hint says what YouTube
   asks; ticked, YouTube labels the video). What was typed stays while it is
   off. From archive for the video lists
   the project's videos, with a draft ticked for YouTube in Video's send
   window first, and a pick shows its cover, its name and "a Short" or "a
   video", with Clear. Picking a video this way fills an empty Thumbnail
   box with that video's starred wide thumbnail from the Thumbnail editor
   (Tyler, 9 Dec 2026: "Main thumbnail fills the YouTube upload"); a box
   filled by hand is left alone, a Short takes none, and a video with no
   starred wide thumbnail leaves the box empty. Picking another video swaps
   a thumbnail the form filled in for the new video's, and an answer for a
   video picked earlier is dropped. Only an archive item sent
   from a video export knows its video, so an uploaded file fills nothing
   (`mainThumbnailForArchiveItem` in `src/server/video/thumbnails.ts`). The
   thumbnail's From archive lists pictures only. A
   Short takes no thumbnail, so its video has the row. Why a channel may not
   be able to set its own thumbnail is the Thumbnail label's hint.
   Above the AI card is **Paid promotion**, always showing
   ([below](#paid-promotion)).
5. **The foot, which stays put while the form scrolls** ("The upload button
   should have a sticky footer"): the channel dropdown
   with Add to this project and Manage accounts, and **Upload** (Upload from
   phone for a phone channel). How the channel uploads is Upload's hint. A
   channel that cannot take an upload says why above them.

### Paid promotion

YouTube's question about sponsors, answered from New post since 25 Dec 2026.

- **It starts on** when the picked video's export had a paid ad in it
  ([ads.md](../ads.md#paid-ads)), with "This video has a paid ad in it." under
  it. An ad of your own, an export from before Paid, and a video from the media
  library all leave it off. A Short has the same tick.
- **Changed by hand, it stays as you left it** until the upload is sent, also
  when another video is picked. Untouched, it follows the video picked.
- **If the export could not be asked,** Upload asks once more before sending. A
  second failure sends nothing.
- **YouTube's box is ticked or the video is not made public** (Tyler: "Stop
  before it is public"). The upload then fails with "YouTube's paid promotion box
  did not show, so the video was not made public." and says a draft may be left
  in YouTube Studio.
- **Off, YouTube's box is never looked for,** so a change at YouTube can't break
  an ordinary upload.
- **The row** says "Paid promotion" once the video is up.

**Not working yet:** nobody has seen YouTube's box signed in, and YouTube's own
help pages describe two different ones, so the app does not know its name. Until
it does, a paid upload is refused before anything is sent
([how-youtube-is-run.md](how-youtube-is-run.md#the-paid-promotion-box)).

**Opened from a video's Exports card.** Post to YouTube on a draft's Exports
card ([draft-panel.md](../draft-panel.md)) lands here with
`?network=youtube&newPost=<archive item>`, and New post starts open with that
item picked, as From archive picks it. Only the first form takes it; once
that one is posted, the next New post starts empty.

Nothing is sent until Upload is pressed, and only what is in the boxes then
goes out. The AI's own first title and description are kept beside what went
out.

### A Short

A Short is a tall or square video of three minutes or less. Promo reads both
off the Archive item and says so in New post; YouTube decides it from the file
itself. A video from the media library has no size Promo can read, so it goes
up as a video. A Short takes no thumbnail.

### A Short points to its long video

A Short made with Make a Short ([../shorts-from-a-walk.md](../shorts-from-a-walk.md))
remembers the long video it was cut from. Its upload sets YouTube Studio's
**Related video** to that long video, so a viewer of the Short can tap
through (Features/08 Part 4).

- **Points to:** New post shows it under the video box once a Short and a
  browser channel are picked, filled with the long video's upload on that
  channel. The list also has every long video the channel has posted, and
  None.
- **Not posted yet:** when the long video is not on that channel, New post
  says "Young street walk is not on this channel yet, so the Short points to
  none unless another is picked."
- **While it looks:** "Looking for the long video…" shows under the box
  until the read is back, and a failed read says why with Try again. The box
  is as wide as the window, so a long walk title stays inside it.
- **A Short not made in Content** starts with None.
- **Picked by title:** the browser searches Studio's list for the long
  video's title as it was posted, and picks only a video whose title matches.
  When none does, nothing is picked and the row says so, so a Short never
  points to the wrong video.
- **Phone uploads** cannot set it. New post says so, and the row says
  "Related video not set: phone upload".
- **A failure never fails the upload.** The Short is up, and the row says
  "Related video not set" with why on hover.
- **Checked on Post:** a link that is not one of this channel's posted long
  videos is refused, and nothing is queued.
- **How it is found:** the Short's Archive item names its export, the export
  its video, and the video its long video (`short_of`). The long video's
  exports, their Archive items, and this channel's posted upload of any of
  them give the link (`shortsLongVideo` in
  `src/server/social/youtube/upload-extras.ts`).

### The end screen

Every long video's browser upload fills YouTube Studio's end screen with
Subscribe and a **Best for viewer** video, in the spots the editor's guide
keeps clear ([end-screen.md](end-screen.md), Features/08 Part 7).

- **The End screen tick** in New post starts on, for the time a video should
  go up without one. A Short has no tick. A phone channel has no tick either:
  New post says "A phone upload cannot set the end screen, so this video goes
  up without one." in its place.
- **Studio's 1 video, 1 subscribe layout** is used. Its spots are taken to be
  the video bottom left and Subscribe bottom right, because 8 of the 18
  walking tours measured with that pair had exactly the same spots, which a
  hand placement would not give. Not yet seen in Studio itself.
- **Phone uploads** skip it, and the row says "End screen not set: phone
  upload".
- **A video under 25 seconds** cannot have one. Studio keeps the button shut,
  and the row says so.
- **A failure never fails the upload.** The video is up, and the row says
  "End screen not set" with why on hover.

### What Post refuses

Each refusal names what to do, and nothing is queued.

- No channel picked, no video, or a file that is not one of the person's own.
- A file YouTube cannot take: MP4, MOV, WebM, AVI and MKV only.
- A missing title, a title over 100 characters, `<` or `>` anywhere, a
  description over 5,000 characters, a tag over 100, tags over 500.
- A thumbnail that is not a JPEG or PNG of the person's own.
- A channel that is retired, stopped by a ban screen, paused (itself, its
  project, YouTube on its project, or the app-wide brake), on no browser
  profile or phone, or never read signed in.
- A channel on an iPhone. YouTube's phone steps are Android only.
- A phone step the daily self-test found broken.
- The uploads a day: 3 to begin with. Uploads on their way count. At half
  pace after a ban nearby, half that number.
- Throwaway first (Bans task, part 22): an important channel's first long
  video, or first Short, waits until a throwaway channel's upload of that
  kind has stayed up 24 hours.
- The same video and title already on its way from the same channel.
- A Short pointing to a video that is not one of this channel's posted long
  videos.

### The upload

One `youtube_upload` job, tried once and never again, because a browser or
phone that stopped part-way may already have uploaded it.

- **In a browser:** YouTube Studio's upload window. The file is downloaded
  from Promo's own https address only, up to 5 GB. The title and tags are
  typed at a person's pace and the description put in a paragraph at a time.
  Then the thumbnail, not made for kids, the AI question, a Short's Related
  video, a long video's end screen on the Video elements step, Public, and
  Save once YouTube says the file is in.
- **On a phone:** the file is streamed to the rack, put in the phone's camera
  folder and handed to the YouTube app's share screen. The title, the
  description, not made for kids, the AI question and Public, then Upload.
  The whole upload has 36 minutes, and the phone keeps the file until YouTube
  says it is in.
  The app sets no thumbnail and no tags at upload, so a thumbnail asked for
  comes back as not set. YouTube makes a tall short video a Short by itself.
- **Done:** the video's link off YouTube, the row turns Posted, and the
  Archive item's Status card shows it.
- **Subtitles:** in a browser, the video's own subtitles and each language
  copy's go up as caption tracks once it is posted, and the row says how many
  ([subtitles.md](subtitles.md)).
- **Related video and end screen not set:** each keeps its own note on the
  row (`related_video_note` and `end_screen_note`, drizzle/0304 and 0305).
  A browser running the routine from before these says it runs an older
  upload routine, until its image is rebuilt.
- **Thumbnail not set:** YouTube lets only a channel verified with a phone
  number set its own thumbnail. The video still goes up, and its row says
  "Thumbnail not set" with YouTube's words.
- **Failed:** the row says why in red under the title, and the bell rings "Did not go out: a YouTube
  upload", opening the project's YouTube. The number on the YouTube row
  counts failed uploads.
- **Abandoned:** an upload still running after 75 minutes counts as
  abandoned, and is failed with "It may already be on YouTube" so a person
  looks before sending again.
- **Call off:** an upload that has not started can be called off from its
  row, or several from the ticked rows.

## Description templates

The ⋮'s Templates tab lists them, each with its number of sections, and New
template; each opens a window (`?window=templates`) listing the project's
templates. A template is a name and a list of sections in order. Each section
has a name and is **Fixed words** or **AI writes it**.

- **Fixed words** are copied into the description word for word, by Promo and
  never by the AI.
- **AI writes it** holds a short note on what belongs there, which is never
  posted. Write has the AI write only these sections, in order.
- **The description** is the sections in order with a blank line between
  them.
- **New template** starts from Hook and What it covers, both AI, and a fixed
  Sign-off.
- **Saving:** every change saves itself 700ms after the last letter. A
  section with no name, or fixed words with no words, is marked and waits
  until it has them.
- **Done with one unfinished** stays open and names the template in the red
  toast. × or Escape still leaves, after "Discard changes?".
- **12 sections at most.** Add section stays on, and past 12 it says "A template
  holds 12 sections."
- **Order:** templates and sections move by their handles.
- **Delete** asks first, because it cannot be brought back. Videos already
  written with a template keep their descriptions.
- **Duplicate a project** does not copy its templates.

## The daily reading

Once a day per signed-in channel, inside its waking hours, the upkeep asks
for a `youtube_health` job: its subscribers, how many videos it has, and the
views, likes and comments of the 20 newest videos Promo uploaded. The numbers
show on the Posts tab, on the channel's record on the Accounts section, in
the Archive's Most viewed sort and in Overview's Results.

Check now on the Accounts section asks for the reading at once, and in a
browser reads who the channel is signed in as too.

## Comments under videos

- **A channel in a browser** has the newest comments under its videos read in
  the daily reading's visit.
- **A channel on a phone** has them read when YouTube's notification says
  someone commented.
- **Each new comment** rings the bell's "New comment on a post by" notice and
  opens on the Comments tab with Write a suggestion and Send, as Instagram's
  do. The AI is told it is answering under a video and never to put a link
  in.
- **Send refuses a link**, written any common way, before anything is sent.
- **YouTube has no direct messages**, so a YouTube channel is never on the
  Messages section.

## Ban screens

A strike, a terminated channel, a disabled account or Google's "verify it's
you" page stops the channel at once, in a browser or on a phone, and rings
the bell. Its waiting jobs are dropped, and a waiting upload reads as failed.
The rest is the Bans task's, in [Bans](../bans.md).

## The channel's status

A YouTube channel has no warm-up. It is Banned once a ban screen stopped it,
Working when it uploaded in the last week, and Ready otherwise.

## The channel's password

A channel has no password of its own. Its Password row, in the account's ⋮ on
the Setup tab, shows its Google email's password behind an eye, read from the
email's record, with a link to that email. With no email linked the row says
"Link its Google email first". The channel's amber line counts the email's
password and authenticator as its own
([Account passwords](../accounts/passwords.md)).

## Where the code is

| What | Where |
| --- | --- |
| The tables | `src/server/social/youtube/schema.ts`, from `drizzle/0243_promo_youtube.sql` |
| Limits, words, Short, links | `src/lib/social/youtube/options.ts` |
| Post's checks, the upload, the list | `src/server/social/youtube/uploads.ts` |
| Titles, descriptions, templates filled | `src/server/social/youtube/drafts.ts` |
| Templates | `src/server/social/youtube/templates.ts` |
| The reading, sign-in, the jobs | `src/server/social/youtube/run.ts` |
| Once a day | `src/server/social/youtube/upkeep.ts`, ticker `promo-youtube` |
| Uploads a day | `src/server/social/youtube/settings.ts` |
| The module's one read | `src/server/social/youtube/module.ts` |
| Endpoints | `src/lib/api/social/youtube.ts` |
| The screens | `src/components/social/youtube/` |
| The browser | `docker/browser/routines/youtube.py` |
| The phone | the YouTube part of `rack/promo_rack.py` |

[How YouTube is run](how-youtube-is-run.md) has the browser and phone steps
and what has been proved.
