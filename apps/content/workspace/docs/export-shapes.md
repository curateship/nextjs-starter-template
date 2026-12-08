# Exporting in several shapes

One press of Export can make the same project as a tall reel, a square post, a
wide video and a 4:3 video, one file for each shape ticked. Shape belongs to the
export now, not only to the project.

## Where it opens

The video editor's Export button opens a popover hung from the button, not a
window over the page. Tyler, 3 Dec 2026: "Instead of modal. Open export in
popover instead".

- **It shuts the way any popover does:** a press outside it, Escape, or the
  Export button again. There is no Close button.
- **A toast or a list opened from inside keeps it open,** such as the error
  toast when a part is typed wrong.
- **Export and Stop stay at its foot** while the rest scrolls under them, as
  in Promote's New post.
- **No grey lines under the headings.** Tyler, 3 Dec 2026: "remove labels".
  Each part is its heading and its fields. The notes inside a row, such as
  "Reels, Shorts, TikTok and stories", stay.
- **No "Which part".** Every export is the whole project (big-files.md).
- **Opening it again starts the same way the window did.** The name and the
  shapes start afresh each time. The quality and "Even out the
  sound" stay as picked until the editor is left.
- **The carousel editor's export is still a window.** Only the video
  editor's moved.

The rest of this doc says "the window" for the popover too.

## What the export window does

- **Which shapes.** The window lists all four shapes a project can be, each
  with its own tick box. The project's own shape is ticked every time the window
  opens, and is marked "this project".
- **Nothing ticked.** Pressing Export with every box empty is refused with "Tick
  at least one shape to export", the boxes are marked, and nothing is queued.
- **One press, several files.** The button reads "Export 3 shapes" when three
  are ticked. Each shape becomes its own row in `video_render_jobs` with the same
  name, quality and sound setting. They wait in the queue like any other export.
- **Export or Re-export.** Once every ticked shape has a finished export,
  the button reads "Re-export", or "Re-export 3 shapes" for several. If any
  ticked shape has never been exported, or every try at it failed or was
  stopped, it reads "Export". Until 5 Dec 2026 a failed try counted as
  exported, so Frame rate check, whose exports had all failed, read
  "Re-export".
- **The preview at the start.** When a Clip preview breaks one of its
  rules (a crossfade with no footage before it, a clip under a second), the
  window lists them under "The preview at the start" with "The export can
  still go ahead." It never stops an export ([clip-preview.md](clip-preview.md)).
- **The window's title** is "Export this video"; it said "Export this
  project" until 5 Dec 2026, from before a project held several videos.
- **Watching them.** The window lists the newest export in each shape the
  project has ever been exported in, with its progress and its own download
  button. That list comes from `getLatestRenderJobs` in
  `src/server/video/render-queue.ts`.
- **Stopping.** Each export on its way has Stop export on its own card.
  When several are on their way, "Stop all 3 exports" at the window's foot
  stops every shape of the project at once. See
  [stopping-an-export.md](stopping-an-export.md).

## One at a time per project and shape

- **The rule.** A project can have one export waiting or rendering in each
  shape. A tall, a square and a wide export of one project can all wait at the
  same time. A second tall one cannot.
- **What a refusal says.** "A 9:16 export of this project is already being made.
  Wait for it to finish, or stop it first." It names the shape. If any ticked
  shape is already on its way, the whole press is refused and none of it is
  queued.
- **Why the database enforces it.** The partial unique index
  `ux_video_render_jobs_project_aspect_active` covers project and shape. Two
  presses landing at the same instant cannot both get in, and because every
  shape of one press goes in as one statement, a refusal leaves none of them
  behind.
- **The person's own limit still holds.** Twenty exports waiting or rendering at
  once, counted per export, so ticking four shapes uses four.

## Where the shape is read

- **The renderer.** `renderTimeline` in `src/server/video/render.ts` takes the
  export's `aspect` and sizes the frame from it: 1080×1920 tall, 1080×1080
  square, 1920×1080 wide, 1440×1080 for 4:3, scaled down for the smaller
  qualities.
- **The Exports panel.** Each cover is shown whole, so a tall one reads as
  tall. The Exports page's Shape column went with the page (polish batch 14).

## What happens to words and pictures

Nothing in the project is rearranged for a different shape. Check each shape by
eye before posting it.

- **Position.** Every clip's position is a share of the frame. A caption placed
  in the middle stays in the middle, and one placed near the bottom stays near
  the bottom.
- **Size of words.** Words are sized against the frame's height, from a
  1080-tall design. A tall frame is 1920 high, so words there come out 1.78
  times bigger than the same words in a wide frame, which is 1080 high. In the
  test on 24 Sep 2026, one line of words wrapped onto two lines in the tall
  file, filled about four fifths of the square file's width, and filled under
  half of the wide file's width.
- **Long lines.** Words wrap at nine tenths of the frame's width. A line that
  wrapped onto two lines in a tall frame may sit on one line in a wide one.
- **Videos and pictures.** Each clip keeps its own Fit or Fill choice. A tall
  clip set to Fit shows black bands down the sides of a wide frame, and set to
  Fill loses its top and bottom. See [clip-frame-fit.md](clip-frame-fit.md).

## Exports made before this

The column was added by `drizzle/0084_video_render_job_aspect.sql`. A finished
export was given the shape its own file came out as, read from its width and
height, which is right even when the project's shape was changed afterwards.
Every other old row took its project's shape, because that is what it would
have been made in.
