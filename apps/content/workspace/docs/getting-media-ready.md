# Getting a video ready to scrub

A video you upload is not ready to scrub straight away. The editor says so in
two places while the background worker is still working on it, and says so
again, with a way to try again, if the worker gives up.

## What the worker makes

Every video in the library gets two things made for it in the background, by
`src/server/video/media-workers.ts`.

- **The smooth copy:** a 720p copy with a keyframe every second. The editor
  plays and scrubs this copy instead of the original, because a phone video
  can have a keyframe only every few seconds, and jumping around in it sticks.
  It lives in `video_media_proxies`.
- **The frames:** one picture every 2 seconds up to four minutes, then one
  every 5 seconds however long the video is, tiled into pictures of up to
  120 frames each. The timeline draws these along a video clip. They live in
  `video_media_filmstrips`. [big-files.md](big-files.md) has the layout.
- **On a video over 1GB the frames, sound shape, cleaned sound and beats wait
  for the smooth copy** and are made from it, so the original is downloaded
  once, for the smooth copy, and never again for them.

Pictures and sound files get neither, so they are never marked.

## How long it takes

- **Before it starts:** the worker runs every 15 seconds, and a new upload is
  picked up on the next run. Until then the file has no rows at all, and the
  editor treats that as "getting ready".
- **Only the worker makes them.** Try again, a new music track or sound
  effect, a cleaned voice, and the editor asking for a clip's frames or
  sound shape all nudge the queue. The nudge does nothing on the website,
  because the website has no ffmpeg and never runs the 15-second rounds
  (`kickVideoMediaWorker` in `src/server/video/media-workers.ts`). Before
  5 Nov 2026 the website could take a job, download the whole original, fail
  with "ffmpeg is not installed" and spend one of the job's three tries. The
  worker then downloaded the same file again into its own folder. Locally the
  dev server runs the rounds, so after its first round a nudge still starts a
  job straight away.
- **Measured locally:** a 40-second 1080p video was ready about 14 seconds
  after its upload finished. Both markers were gone by then, with no reload.
- **Longer files take longer.** A smooth copy may take four times the
  video's own length, and never less than 30 minutes, before a try counts as
  failed. It was twice until 2 Dec 2026, when the live server made an export
  at 0.75 times playing speed ([long-exports.md](long-exports.md)). The
  frames get 15 minutes, or a quarter of the video's length when that is
  longer. Nothing has been timed on the live server (server1, at Layer7)
  yet.
- **A notice says when it is ready.** The bell gets "beach.mov is ready to
  edit" once the smooth copy is made, or "beach.mov isn't ready to edit"
  after its last try, wherever in the app you are. That one says the copy
  the editor plays failed three times, and to press Try again on the file in
  the editor's Media panel.
- **A full disk makes it wait, not fail.** The Media panel then reads
  "Waiting for room on the server's disk" instead of "Getting it ready to
  scrub" ([big-files.md](big-files.md)).

## What the markers mean

- **The step and how far it has got**, over the foot of a video in the
  Media panel, with a small spinner, while the smooth copy or the frames are
  still being made (Tyler, 2 Dec 2026: "if it takes a long time then there
  needs to be a percentage meter so we know its progression"; 5 Dec 2026:
  "Put this progress indicator on top of the video"). It is a dark chip with
  white words and a white bar, with the picture behind it blurred,
  the same in either theme (Tyler, 5 Dec 2026: "The bg for this should be
  dark ... and the text should be white"), and it lets a drag or a
  right-click through to the tile. The words always show, on two lines in a small tile (Tyler,
  5 Dec 2026, of a tile showing "25%" alone: "This doesnt say what its
  doing"); only a tile under 5rem wide, as in a narrow window, shows the
  percent alone, and still reads the words out
  (`media-preparation-overlay.tsx`). Scrubbing that file sticks until the
  chip goes. The words are one of these, with a bar under them whenever
  there is a number, and a dash before the number (Tyler, 5 Dec 2026:
  "Replace this comma with a dash"):
  - **"Waiting its turn"**: the worker has not picked the file up yet,
    because it is busy with other files.
  - **"Downloading the original - 30%"**: the worker copying the upload from
    the bucket onto its own disk. ffmpeg can only read a file on the disk of
    the server it runs on, and the upload went straight from the browser to
    the bucket, so this happens once. Later jobs read the kept copy.
  - **"Making the smooth copy - 42%"**: ffmpeg's own count of how much of
    the video it has converted. On a long 4K video this is the slow step.
  - **"Saving the smooth copy"**: the copy going up to the bucket. No number.
  - **"Waiting to make the frames"**, then **"Downloading for the frames"**,
    **"Making the frames"** and **"Saving the frames - 50%"**: the same for
    the frames, once the smooth copy is made or has failed. Making the
    frames has no number, because ffmpeg writes them as a few big sheets and
    its count of time done jumps from nothing to the end.
  - **"Waiting for room on the server's disk"**: see below.
- **"Getting frames ready"**, along the bottom of a video clip on the
  timeline: that clip's frames are still being made. The clip shows its plain
  coloured fill until they arrive, and they replace it in one paint without
  the clip moving or changing size.
- **"Couldn't get it ready. It still plays."** with a **Try again** button,
  under a video in the Media panel: the worker tried the smooth copy or the
  frames 3 times and gave up on it. The file still plays and exports from the
  original.
- **A failure the worker has no words for** is stored as what was not made,
  with no guess at why: "The smooth copy was not made.", "The frames were not
  made.", "The scan did not finish." and so on, one line per kind
  (`UNKNOWN_FAILURE_MESSAGES` in `src/server/video/media-workers.ts`). Trim
  clips then reads "Walk.mp4 could not be scanned. The scan did not finish."
  The worker's log keeps the real reason. It said "Walk scan generation
  failed" and the like until 18 Dec 2026, and older failures keep those
  words until they are tried again.
  This shows even when the other half is still being made, so a file never
  says it is getting ready while half of it has already failed.
- **"Frames failed, retry in Media"** on a timeline clip: the frames gave up.
  The button to try again is the one in the Media panel. Pressing it starts
  the clip waiting for its frames again, without a reload.

The rule that turns the two stored statuses into one of these is
`mediaPreparation` in `src/lib/video/media-preparation.ts`, and the words for
the step are `preparationStep` beside it.

## Where the step and percent come from

- **Stored on the job's row:** `stage` (`downloading`, `converting` or
  `saving`) and `progress` (0 to 100, or empty when the step cannot say), on
  `video_media_proxies` and `video_media_filmstrips` (`drizzle/0272`).
  Claiming a job empties both, and the Media list only reads them while the
  job is generating.
- **Written by the worker** (`progressReporter` in
  `src/server/video/media-workers.ts`): a new step at once, the same step's
  percent at most every 5 seconds, one write after another, and only while
  the job's lease is still its own.
- **The download's percent** is how big the half-downloaded file on the
  worker's disk has grown, read every 2 seconds (`watchSize` in
  `src/server/video/file-cache.ts`). Two jobs sharing one download both hear
  it.
- **The smooth copy's percent** is ffmpeg's `-progress pipe:1` output:
  `out_time_us`, the seconds converted, over the video's length.
- **Measured locally, 2 Dec 2026:** a 4-minute 1080p video read "Making the
  smooth copy" at 0, 13, 30, 51, 69 and 87%, then "Saving the smooth copy",
  over about 30 seconds. A long 4K file on the live server takes far longer
  and has not been timed.

## Trying again

**Try again** puts only the half that failed back in the queue, with a fresh
3 tries. A half still being made is left alone, so pressing it never restarts
work already under way. Only the file's owner can press it; anybody else gets
"Media not found". The code is `retryOwnedMediaPreparation` in
`src/server/video/media-list.ts`.

A failure that is really "ffmpeg is not installed" fails again the same way,
because trying again does not install it.

## How often the editor asks

Neither marker asks the server constantly.

- **The Media panel** asks for its list again 5 seconds after each answer,
  and only while at least one video on screen is still getting ready. The next
  request never goes out before the last one has answered. It stops when
  nothing is left getting ready.
- **A timeline clip** asks `GET /api/v1/video/media/{mediaId}/filmstrip`,
  which answers 202 with `Retry-After: 2` while the frames are being made. The
  clip asks again after the 2 seconds the route asks for. Every clip cut from
  the same file shares one set of requests.
- **It keeps waiting for as long as it takes.** It used to give up after 2
  minutes, which left a long video's clip empty for good.
- **It stops when nobody is looking.** When the last clip waiting on a file
  scrolls out of view or is deleted, the requests stop. They start again if
  the clip comes back.
- **A failed strip** answers 422, so the clip can say so instead of waiting.
  The browser's console shows that 422 as a failed request, which is expected.
- **Measured locally:** in one minute with nothing getting ready, the editor
  sent no media or frames requests at all.

## Swapped in place

A clip added before its file was ready plays the original, or a big file's
rough copy ([big-files.md](big-files.md)). Once the smooth copy is made the
preview plays that instead, with the video still open.

- **How it hears:** the read that already asks for the clip's frame rate every
  ten seconds (`useClipFootage`) also says when the copy is ready. It stops
  once the copy is made or has failed.
- **No blink:** the copy loads hidden at the same spot first, then takes over
  (`use-smooth-swap.ts`). While the video plays, a file on screen waits for the
  pause, or for the playhead to leave it.
- **Not an edit:** only the preview changes. Nothing is saved, Undo does not
  move, and a second window swaps by itself the same way.
- **A copy that failed** leaves the clip on the original, as before.

## Limits worth knowing

- **The timeline marks the frames only.** It has no marker for the smooth
  copy.
- **Sound shapes are not marked.** A sound file's waveform is built by the
  same worker, and `waveforms.md` says what shows while it is missing.
