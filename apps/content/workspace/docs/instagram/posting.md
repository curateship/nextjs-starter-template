# Posting a photo or video

A photo or video from the media library, a caption the AI can draft in the
account's voice, and Post, which sends it to the account's phone to post in
the app once. Phone farm file 06, parts 34 and 35. The same on TikTok. A
carousel from the Archive goes as one post of several pictures, below.

Nothing here has run on a real phone yet.

## On the project's dashboard

Pick Instagram or TikTok in the dropdown of the project's Promote tab. New
post, the header's +, opens the new post in a popover (Tyler, 2 Dec 2026), and
the right column lists the project's accounts on the network:

1. **Photo or video:** picked from the media library, or uploaded there.
2. **What the post is about:** a line or two for the AI. It is never posted.
3. **Draft caption** writes a caption and hashtags in the picked account's
   voice, into the box below. Edit it; only what is in the box when Post is
   pressed goes out.
4. **Caption:** under it, the characters used against the network's limit and
   the hashtags counted. Over the limit, the line turns red and says what to
   do.
5. **Post as:** the account dropdown, the same as Reddit's Comment as. Nothing
   is picked to begin with. It lists the project's accounts on this network
   with their phone and followers, puts an account in no project into this
   one, takes the picked one out, and Manage accounts opens the Accounts
   dashboard filtered to this network.
6. **Post from phone · slot 4** sends it.

Post as and Post from phone stay at the popover's foot while the form scrolls
(Tyler, 2 Dec 2026: "The upload button should have a sticky footer"), and how
the account posts is the button's hint. On a phone the popover fits the
screen's width, under the header's +.

## What the AI is told

The account's voice and its rules from the Projects dashboard's Voices, the project's
description, what Tyler said the post is about, whether it is a photo or a
video, and the network's limits: "at most 30 hashtags" on Instagram, and the
caption's length. A caption that comes back too long is still put in the box,
rather than thrown away after it was paid for; the box says what is wrong and
Post refuses it until it is fixed. What the AI wrote is kept beside the post
with what went out, so the two can be compared.

## When Post is refused, before anything is sent

- No account picked, no file picked, or a caption over the limit.
- A file that is not one of the person's own media library files, or a kind
  the app does not take. Instagram takes a JPEG or PNG photo, or an MP4 or MOV
  video; TikTok also takes WebP and WebM.
- More than 30 hashtags on Instagram. Instagram cuts a caption at 2,200
  characters; TikTok at 4,000.
- The account retired, paused, stopped by a ban screen, on no phone, or never
  read signed in.
- The phone offline or stopped for showing the wrong address, said under the
  dropdown before Post is pressed.
- The daily self-test has never walked the post on the test phone, or last
  found it broken ([the self-test](../phones/self-test-and-app-updates.md)).
- The same file and caption already on its way from the same account, so a
  second press never posts twice. The check and the post are written under a
  lock on the account, so two presses at the same moment cannot both pass. A
  post whose job failed or was dropped is not on its way, so the same file
  and caption may be posted again once a person has looked at the app.
- **Call off** takes one post or every ticked one in one request, and leaves
  any the phone has already started.

## What the phone does

Only after a person pressed Post, and tried once, never again.

1. It downloads the file from Promo's own media address, and only from an
   https address.
2. It puts it in the phone's camera folder under a camera-like name, such as
   `IMG_20261016_142233.jpg`, and has the gallery read it.
3. It hands the file to the app's own share screen, as sharing from the
   gallery does, and picks the feed when Instagram asks where.
4. It presses Next until the caption box shows, and types the caption one key
   at a time with a person's rhythm.
5. A short pause, then Share (Instagram) or Post (TikTok) is pressed once. A
   press is never repeated, even if it seemed to fail, because it may have
   gone through.
6. It counts as posted once the app says so within three minutes. An app that
   says it could not post fails the post at once.
7. **The link:** it opens the profile's newest post, its menu, Copy link, and
   reads the link. If the app will not give it, the post is saved as posted
   with no link, and it gets no numbers.
8. A little of the app's feed afterwards, which can never fail the post.

## A carousel of pictures

A carousel from the Archive posts as one Instagram post of all its pictures,
or one TikTok photo post, in the carousel's order (Video's task promo/01,
part 40). The post writer sends its pictures as a list; the first is the one
the Posts tab shows, with a carousel mark.

- **It holds 2 to 20 pictures.** Each passes the same check as a single photo:
  one of the person's own files, JPEG or PNG on Instagram, WebP too on TikTok.
  A video among them is refused, since a carousel from the phones is pictures
  only.
- **It has its own step name,** `instagram/post_carousel` or
  `tiktok/post_carousel`. The self-test walks it on its own, so a broken
  carousel step stops carousels only, and single posts keep going. Like a
  single post, it never goes out before the self-test has passed it once.
- **An important account's first carousel** waits for a throwaway's carousel
  to stay up 24 hours, the same as its first photo or video
  ([bans](../bans.md)).
- **On an Android,** the phone downloads every picture and puts them in the
  camera folder last one first, a second apart, so the first picture is the
  newest. The share screen takes one file, so the phone opens the app itself:
  its create button, its library (TikTok's Photos), "Select multiple", and
  the newest pictures tapped in order. Instagram already counts the picture
  its preview shows as the first pick, so its taps start at the second.
  Then Next to the caption, the caption typed, and Share or Post pressed once.
- **On an iPhone,** each picture comes through its own one-time Safari link,
  saved to Photos last one first, then the same steps in the app. The links
  last ten minutes from when the job starts, so a long carousel has to save
  every picture inside that time.
- **The rehearsal** puts two plain pictures in the Android test phone's
  gallery, walks to Share or Post without pressing it, and deletes both. On
  the iPhone test phone it saves nothing and walks with the two newest
  pictures in Photos, so that phone needs at least two.
- **Not proven yet (4 Nov 2026).** The create, library, "Select multiple" and
  picture-cell buttons were written from how the apps are known to look. No
  real phone has walked them, and whether TikTok's photo post opens this way
  is still open. A carousel longer than one screen of the library has never
  been tried; the phone stops and names the picture it could not see.

## A Story

Tyler picked this on 18 Nov 2026 (part 8 of
`workspace/tasks/New features/new-features-18-nov.md`).

- **Where it goes**, under the picture on Instagram's post writer, is The feed
  or A Story. TikTok's writer has no such choice.
- **A Story is one picture or video**, from the media library or From archive,
  with no caption: the about box, Draft caption and the caption box go while A
  Story is picked. A carousel is refused with "A Story is one picture or
  video."
- **The phone** downloads the file the way a post does, hands it to
  Instagram's share screen, picks Story, and presses Your story once
  (`instagram/post_story` in `rack/promo_rack.py`). It counts as posted when
  Instagram says the story was shared within three minutes. A Story has no
  link to read, so the Posts tab shows it with a dashed-circle mark and no
  Open.
- **Android only for now.** An account on an iPhone is refused before
  anything is written, because the iPhone's share sheet has not been walked.
- **Its own step.** The daily self-test walks it to Your story without
  pressing it, and a Story is refused until a self-test has passed it, so a
  broken Story step stops Stories only. An iPhone test phone leaves the walk
  out (`rehearsals_not_here` in `rack/promo_rack.py`), so it neither passes
  nor rings "Self-test failed". The rack program's version went to
  `2026.11.18.1` so racks take the new step.
- **Unproven on a phone.** The words it looks for (Story, Your story, "added
  to your story") are Instagram's as they are known; the first self-test on
  the rack is the proof.
- **Stored** as `promo_app_posts.placement` "story"
  (`drizzle/0242_promo_app_post_placement.sql`).

## Afterwards

- **The Posts tab** lists the project's posts on the network, newest first:
  the caption, the account, On its way, Posted or Failed, views, likes,
  comments, and when. The link opens the post in the app's website.
- **Call off** takes back a post the phone has not started on, deletes it, and
  nothing reaches the phone. Once the phone has started, it cannot be called
  off.
- **A failure** says why on its row, rings the bell "Did not go out: a post on
  Instagram", keeps a picture of each step on the phone's Actions tab, and is
  never tried again. A phone that stopped part-way says the post may already
  be up, so check the app before posting again.

## Where it is

- The server: `queueAppPost`, `runAppPost`, `listAppPosts` and `cancelAppPost`
  in `src/server/social/phone-apps/posts.ts`; the caption in `captions.ts`
  beside it.
- The endpoints: `writeCaption` and `callOffAppPosts` in
  `src/lib/api/social/phone-apps.ts`. Post goes through `sendAppPosts` in
  `src/lib/api/archive/posting.ts`, the same one the Archive posts with, for
  one account or several.
- On screen: `src/components/social/phone-apps/post-composer.tsx` and
  `app-module.tsx`, with the Posts list every network shares in
  `src/components/social/own-posts/`.
- The rack: `action_app_post`, `download_media`, `put_in_gallery` and
  `read_post_link` in `rack/promo_rack.py`; a carousel is
  `action_app_carousel`, `put_slides_in_gallery` and `pick_carousel_pictures`.
- The table: `promo_app_posts`, from `drizzle/0218_promo_instagram_tiktok.sql`.
  A carousel's pictures are `media_urls`, from
  `drizzle/0227_promo_archive_posts.sql`.
