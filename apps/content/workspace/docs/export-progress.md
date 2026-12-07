# How far an export has got

While an export is being made, its line in the Exports panel, the Export
window and the draft's Exports card says what it is doing and how long it
has run. Tyler, 6 Dec 2026, watching a 31-minute walk export with only
"Making it now · 3:17 so far" to go on: "show how much of the video was
encoded along with how long it ran".

## What the line says

The time after the dot always counts up once a second from when the worker
began the export (the job's `started_at`), not from when Export was pressed.

| While it | The line reads |
| --- | --- |
| gets its clips ready, and for an export made in parts mixes the whole film's sound, before the picture starts ([export-in-parts.md](export-in-parts.md)) | Making it now · 0:04 so far |
| makes the picture | 12:40 of 30:57 made · 3:17 so far |
| evens out the sound, when that was ticked | Evening out the sound · 41:02 so far |
| sends the file to storage | Saving the file · 44:10 so far |

- **"12:40 of 30:57 made"** is how much of the finished film is made, out of
  how long it runs, intro and outro included. It never reads past the
  length.
- **Evening out the sound** goes through the whole file twice, once to
  measure and once to change it, so on a long export it takes minutes
  after the picture reaches the end.
- **Saving the file** sends it to storage in pieces. A 4K walk of 17GB
  takes a while here too.
- Waiting exports keep their own words ("Waiting to start…", "Waiting, 2
  ahead of it", or the worker's words while it waits for disk room),
  as in [retrying-an-export.md](retrying-an-export.md).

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
  and the words come from `exportProgressText` in
  `src/lib/video/export-status.ts`.

## Tests

- `export-status.test.ts`: each line above, a report a frame past the end,
  and progress left on an export that isn't running.
- `ffmpeg.test.ts`: a real ffmpeg run reports its seconds, never backwards,
  ending at the film's length.
