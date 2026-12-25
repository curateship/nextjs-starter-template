# How far an export has got

A waiting or running export is a card, the same in the editor's Exports
panel, the Export window and the draft's Exports card: its picture, name,
shape and length ("16:9 · 30:57 runtime"), Stop, a bar of how much of the
film is exported, what it is doing, and at the right the time left or how
long it has run. Tyler, 6 Dec 2026, watching a 31-minute walk export with
only "Making it now · 3:17 so far" to go on: "show how much of the video was
encoded along with how long it ran"; on 7 Dec 2026 he drew the card and
asked to "revamp ui". The picture is the video's main thumbnail, the
starred one or else the newest (`mainThumbnail` in
`src/lib/video/main-thumbnail.ts`), because an export has no cover of its
own until it is made; with no thumbnail, or one never drawn to a picture,
it is a film icon. In the editor the thumbnails are read only while an
export is running (`useMainThumbnailPicture`); from Content, the Export
window and the Exports card use the thumbnails the video's panel already
read. The window is handed the picture rather than reading it, because it
opens outside the editor too. `RunningExportCard` in
`src/components/video-editor/running-export-card.tsx` draws it, and a
finished, failed or stopped export keeps its own row in each place.

## What the card says

How long it has run counts up once a second from when the worker began the
export (the job's `started_at`), not from when Export was pressed.

| While it | The bar | The line, and at the right |
| --- | --- | --- |
| waits | empty | Waiting to start…, or Waiting, 2 ahead of it |
| gets its clips ready, before anything is made | empty | Getting the clips ready · 0:04 so far |
| mixes the whole film's sound, for an export made in parts, before the picture starts ([export-in-parts.md](export-in-parts.md)) | empty | Mixing the sound · 6:30 so far |
| makes the picture | fills with it | 8:13 of 30:57 exported · ~79 min left |
| evens out the sound, when that was ticked | full | Evening out the sound · 41:02 so far |
| sends the file to storage | full | Saving the file · 44:10 so far |

- **The first line was "Making it now"** until 7 Dec 2026, when Tyler said
  it "doesnt make sense": it covered getting ready and mixing the sound
  without saying either, and read as if the film were being encoded.
- **Mixing the sound** reads every video clip for its sound, which means
  fetching the camera's files from storage. On the 31-minute 4K walk it
  took 9 minutes on live.
- **"8:13 of 30:57 exported"** is how much of the finished film is made, out
  of how long it runs, intro and outro included. It never reads past the
  length.
- **The time left** is the picture's alone, at the speed this page has seen
  it go: the first amount the page saw and the latest, with when it saw
  them (`pictureMsLeft`). It shows after 20 seconds of watching and once
  the amount has moved; until then the right says how long it has run, and
  a page opened afresh starts watching again. Evening out the sound and
  saving the file come after it, so the export ends later than it says.
- **Evening out the sound** goes through the whole file twice, once to
  measure and once to change it, so on a long export it takes minutes
  after the picture reaches the end.
- **Saving the file** sends it to storage in pieces. A 4K walk of 17GB
  takes a while here too.
- **Waiting** shows an hourglass in place of the turning circle, and the
  worker's own words while it waits for disk room, as in
  [retrying-an-export.md](retrying-an-export.md).

## Where it sits in the Export window

- **An export that waits or runs is first,** above "What to call it" and under
  the warnings, so its bar and Stop export show without scrolling. The
  heading is "This export", or "These exports" for several.
- **It stays there when it ends,** until the window is shut, and keeps the
  height its card had, so the choices don't jump under the mouse
  (`KeepsItsHeight` in `export-popover.tsx`). Opened again, it is at the bottom.
- **Finished, failed and stopped ones** are at the bottom, one for each shape.

## How it fits a narrow place

The card lays itself out by its own width, since the Exports panel and a
right panel open at their narrowest (about 150px). From 20rem inside, Stop
export is a button at the right of the name, as in Tyler's drawing.
Narrower, Stop sits on the picture (Tyler, 7 Dec 2026: "put the stop export
right on top of the image"), the name takes two lines and the line under
the bar wraps. Both Stops are in the card and its width shows one.

## How it is kept

- **ffmpeg reports it.** The picture is made with `-progress pipe:1`, and
  ffmpeg prints how many seconds of output are done about twice a second
  (`runFfmpeg`'s `onProgressSeconds` in `src/server/video/ffmpeg.ts`, read
  with `progressSeconds`, which the smooth copies use too).
- **The worker saves it on the export's row**, in `progress_stage`,
  `progress_ms` and `progress_of_ms` (drizzle/0293). A new step is saved at
  once and the film's progress at most every 5 seconds
  (`PROGRESS_WRITE_MS` in `render-queue.ts`), since the pages read every
  three. A write only lands while the run still holds the job, so a run that
  lost it can't overwrite another's.
- **A retry starts it again.** Claiming a job clears all three, so a job
  picked up again after a restart doesn't show the last run's progress.
- **The pages read it** with the export: `progress` on `RenderJobSummary`,
  and the card's words, bar and time left come from `exportProgressView` in
  `src/lib/video/export-status.ts`.

## Tests

- `export-status.test.ts`: each line above, the bar, the time left and
  when it waits to show, a report a frame past the end, and progress left
  on an export that isn't running.
- `export-popover.test.tsx`: the Export window's card, where it sits, its Stop export, and
  Stop all at the foot only when several are going.
- `ffmpeg.test.ts`: a real ffmpeg run reports its seconds, never backwards,
  ending at the film's length.
