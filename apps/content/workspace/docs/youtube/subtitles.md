# Subtitles to YouTube

A video uploaded to YouTube from a project takes its subtitles with it, in
every language made for it (Features task Part 13,
`workspace/tasks/Features/01-content-features.md`; Tyler, 4 Dec 2026: "Its
own and translations").

## Which tracks

From the Archive item the upload was made from
(`subtitleTracksFor` in `src/server/social/youtube/subtitles.ts`):

1. **Its own subtitles**, the .srt the Archive item was sent with: the
   video's own subtitles when it has any, otherwise ones worked out from its
   captions ([send-to-promo.md](../send-to-promo.md),
   [subtitles.md](../subtitles.md)). Nothing about how they go up changed. Its
   language is the item's own; a video never given one is taken to be in
   English (`ORIGINAL_LANGUAGE`). That language is also the one Studio is
   told is the video's own, whether or not it has subtitles.
2. **One track for each language copy** made with Another language
   ([another-language.md](../another-language.md)). A copy is its own Archive
   item with the same group key, its subtitles in its own language. In the
   order the copies were made; a language made twice sends the newest copy.
   A copy sent without subtitles adds nothing. Uploading a copy sends the
   original's subtitles too, as English.

At most 11 tracks (its own and up to ten copies), each at most 200,000
characters. Every track over that is listed as not sent, "its subtitles are
longer than YouTube takes in one file", and Studio is not opened at all when
no track is short enough. A video with no subtitles at all sends nothing and
its row says nothing about subtitles.

## How they go up

In the same `youtube_upload` job, straight after the upload is marked Posted,
so nothing here can turn a finished upload into a failed one.

- **In a browser:** the routine `youtube/subtitles`
  (`docker/browser/routines/youtube.py`) opens the new video's Subtitles page
  in YouTube Studio. The first time, Studio asks the video's language, and the
  first track's is picked. Then for each track: Add language (not for the
  video's own, which has its row already), the language picked by its name,
  Add under Subtitles, Upload file, With timing, the .srt, and Publish. One
  track that fails is noted and the next is tried; none is tried twice. The
  launcher gives it 600 seconds; no track is started after 450, and those
  left say "not tried, the time for subtitles ran out", so the tracks
  already published are never lost to the time running out. The upload's job
  claim is 75 minutes to leave room for this.
- **Studio's names:** the app's language names are Studio's, except Chinese,
  which Studio calls "Chinese (Simplified)" (`studioLanguageName`).
- **On a phone:** not sent. The YouTube app has no way to add subtitles, so
  every track is marked not sent with that reason.

## On the post

Kept per post in `promo_youtube_posts.subtitle_tracks` (`drizzle/0283`): each
track's language, whether it went up, and Studio's or the app's words when it
did not. The post's row in the YouTube Posts table says "3 subtitle tracks",
or "Subtitles: 2 of 3 sent" in amber, and its hint lists which were sent and
why any were not.

## Not proven

Studio's buttons on the Subtitles page are written from how Studio is known
to look in English, and have not been run against a real channel. Tests cover
which tracks are picked, the call and how each outcome is kept
(`src/server/social/youtube/youtube.test.ts`), and the routine's checks
before Studio opens (`docker/browser/test_youtube.py`).
