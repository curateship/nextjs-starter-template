# Clip preview

Clip preview is a tool in the editor's Tools panel. You move the playhead to a
moment, and the seconds box says how long the clip is. Press Add clip, or P,
and that many seconds from the playhead go to the very start of the
video. Everything else moves later by the same amount, subtitles included.
Each press adds the next clip after the ones already there, so a 15 second
preview is five presses of 3 seconds.

Tyler, 8 Dec 2026, after a highlights preview picked by script missed four
times out of five: "Your prefiew is not very good... Create a new tool called
"Clip preview" what this does is that I drag the playhead where I want to clip
the preview (I can set how many second for the preview) after I click, the
clip automatically gets placed in front of the timeline". The task is
`workspace/tasks/Features/05-clip-preview.md`.

It replaced Teaser, the AI tile that picked the moments itself. Tyler: "We
need to remove this ai teasser feature". Past AI charges for Teaser still show
as "Teaser moments" in the spend lists, and clips Teaser laid on older videos
are plain clips.

## Tyler's rules

- **A clip starts at the playhead.** "Starts at the playhead": 3 seconds
  means the playhead's moment and the 3 seconds after it.
- **One recipe for every video.** "One for every video", kept on the
  YouTube settings page: "the clips preview settings you should in youtube
  settings page" (8 Dec 2026).
- **Each clip plays its own sound to start.** "Each clip's own sound".
- **It opens in the panel, never in a window.** A window would cover the
  timeline, and the timeline is where the playhead is moved.
- **Say Subtitles and Timestamps,** never captions or chapters.

## Adding a clip

- **Where the footage comes from:** the top-most video clip under the
  playhead, skipping the preview's own clips and ads. A sped-up clip gives its
  file's footage at its own speed.
- **Where it goes:** at the end of the preview, on the lane of the clip it
  came from. Every clip on every lane moves later by its length, and the
  subtitles follow their clips
  ([subtitles.md](subtitles.md)).
- **The playhead moves with the footage,** so it stays on the same moment of
  the video and the next press picks up from there.
- **One press is one Undo step,** on the timeline's Undo button.
- **P does the same as the button,** except while typing in a box or with a
  window open.
- **It refuses, with one sentence,** when the playhead is inside the preview,
  when no video is under the playhead, and when fewer seconds are left in
  that clip than asked ("Only 1.5 seconds are left in this clip...", or "The
  playhead is at the very end of this clip..." right at a cut). It never
  takes footage past the end of the clip, because a cut usually means that
  footage was taken out.
- **The seconds box** takes 1 to 10 in whole or half seconds, typed or
  stepped half a second at a time with − and +. What is set saves into the
  recipe, 0.7 seconds after the last change or on leaving the box. Enter
  adds a clip.

## What the tool keeps in step

Every add, Replace, reorder, × and Apply lays these again, so they are always
right for the preview as it is.

- **Crossfade into clips 2 onward,** at the recipe's length (0.3 seconds to
  start, 0 for straight cuts). The first clip opens on a cut.
- **"In this video..."** over the whole preview, on the lane above, or on a
  new lane when that one is busy or holds ads. Inter, size 56, white, at x
  0.17 and y 0.9, with no block behind it. The words come from the recipe
  when the preview starts. Typed over on the timeline, they stay as typed;
  the recipe's switch turned off takes them away.
- **A fade into the video** on the first clip after the preview, 1.5 seconds
  to start, for its picture and its sound. It moves when that clip changes. A
  fade someone set on that clip by hand is never touched.
- **The sound under the preview** (see below).
- **Lanes.** A lane the tool adds for the words or the music goes again once
  nothing is left on it. A lane the video already had stays, empty or not.
- **A slow zoom** on each clip when the recipe asks: the picture grows
  evenly from full size to 1.1x across the whole clip. It is the editor's own
  zoom ([zoom-in-on-a-moment.md](zoom-in-on-a-moment.md)) with a third way in,
  "Slowly, all the way", so it can be changed or deleted on the clip's card
  like any other.

## Sound

- **Each clip's own sound** (the start): each clip plays its own sound with
  a 0.2 second fade at each end, so the cuts don't click.
- **No sound:** the preview's clips are muted.
- **Music:** the first music clip on the video plays under the whole preview
  from where its clip starts in the file, on a lane of its own at the bottom,
  fading out over 0.3 seconds at the end. The clips' own sound is off. With
  no music on the video, the clips play their own sound and the tool says so.
- **Cuts on the beat:** with music under the preview and its beats known
  ([beat-snapping.md](beat-snapping.md)), a new clip's length moves to the
  beat nearest the seconds asked for. It is never under 1 second and never
  longer than the footage left.

## The panel

Built to Tyler's picture of 19 Dec 2026 ("clips preview ui"), top to bottom:

- **The heading:** the arrow back, "Clip preview" and Play, which plays from
  0:00 and stops at the preview's end. It reads Stop while it plays. Play is
  its icon alone while the panel is narrow: with its word it left the name no
  room (8 Dec 2026). The tool sits under For YouTube in Tools (Tyler, 8 Dec
  2026: "The clip preview belongs to youtube section").
- **The bar:** "4 clips" on the left, "0:00–0:12" on the right, and under them
  a block for each clip, as wide as the clip is long. No clips, no bar.
- **Its cards are drawn as in the picture,** not as most tools' grey
  folding ones (Captions' are drawn like these too): Add from playhead is a plain light grey box, and Clips and
  Recipe are white with an outline. None has an icon or folds. Grey folding
  cards were tried first, and Tyler said on 20 Dec 2026 "clip previews ui is
  not changed".
- **The two white cards' outline is the app's card border,** from Settings →
  Styling → Spacing & borders (Tyler, 20 Dec 2026: "the border should be
  linked to style settings"). It is not Panel cards' border, which is for the
  grey folding cards and can be set to none. The lines inside follow Divider
  lines.
- **Add from playhead:** one line on where a new clip goes, the seconds box
  with − and +, a wide Add clip showing its key, P, and Replace as an icon
  named on hover. In a narrow panel Add clip has a row of its own.
- **Clips:** the count and length beside the heading, then the list and any
  warnings. With no clips it says how to add one.
- **Recipe:** "The same for every video", with Change in the heading, which
  opens Settings → YouTube. Then what the preview is laid with, under the
  Settings card's own names (Crossfade, Sound, Words over the preview, Fade
  into the video, Slow zoom on each clip), a 0 reading "None" in both, and
  "Lives in Settings → YouTube" at the foot.
- **Warnings** use the timeline's warning colour, never the red of an error,
  because none of them stops anything. The Export window's "The preview at
  the start" does the same.
- **Settings:** a number out of range turns only its own box red; the others
  stay as they are.

## The list

- **One row per clip,** in play order: a small picture with its number in
  the corner, where its footage sits in the video ("From 4:12"), and its
  length under that ("3.0 s"). A click picks the row,
  selects the clip and moves the playhead to it.
- **Drag a row by its grip** to reorder. Only the preview's clips move.
- **× takes a clip out** and closes the gap. The playhead stays on the same
  moment of the video.
- **Replace:** pick a row, or a preview clip on the timeline, move the
  playhead into the video and press Replace. The new footage goes in at the
  same place and length. The tool keeps the picked row even after a click on
  the ruler, which lets go of the editor's own pick.
- **Out of place:** a preview clip dragged away from the start by hand is
  listed under "Out of place", with × to take it out.

## Warnings

The panel lists them, and the Export window lists them near its top, under
"The preview at the start", with "The export can still go ahead." None of them blocks
anything.

- **"Clip 2 starts too near the start of its file for the crossfade."** A
  crossfade plays the footage just before the clip; with too little there,
  it has nothing to play.
- **"Clip 3 is shorter than 1 second."**

Two clips from one camera file side by side are not warned about (Tyler, 8
Dec 2026: "we dont need these warnings feature").

## Timestamps

When the preview's length changes, the Timestamps in the video's description
move with it ([timestamps.md](timestamps.md)):

- **Every time line moves** later or earlier by the change. Lines that are
  not times stay as they are, and words with no Timestamps are left alone.
- **"00:00 Highlights" heads the list once the preview is 10 seconds or
  longer.** YouTube only splits the play bar when each part lasts 10
  seconds, so a shorter Highlights would stop it splitting at all. Under 10
  seconds the first line stays at 00:00 and the rest move.
- **It works with the description open or shut,** and Undo and Redo move the
  times back and forth with the clips. A preview clip deleted by hand on the
  timeline leaves the times alone, because the video after it didn't move.

## The recipe

The Clip preview card on Settings → App settings → YouTube, saved as it is
typed, one for every video. It had its own Clip preview tab until Tyler moved
it there on 8 Dec 2026:

| Setting | Starts at | Allowed |
| --- | --- | --- |
| Seconds a clip | 3 | 1 to 10, in half seconds |
| Crossfade, in seconds | 0.3 | 0, or 0.1 to 2 |
| Fade into the video, in seconds | 1.5 | 0, or 0.2 to 5 |
| Sound | Each clip's own sound | own, none, music |
| Words over the preview | on, "In this video..." | 1 to 120 characters |
| Slow zoom on each clip | off | |

A change shows on the next clip added, replaced, moved or taken out. A
preview laid with an older recipe shows "This preview was laid with a
different recipe" and Apply the recipe, which lays it again without moving
any clip.

## Who sees it

The video's owner. A guest sent from Project doesn't get the tile or the P
key, and a read-only editor refuses each action.

## The code

- `src/lib/video/clip-preview.ts`: the preview read from the timeline, add,
  ×, reorder, Replace, Apply, the parts kept in step, the beat length and
  the warnings. `clip-preview.test.ts` covers it.
- `src/lib/video/clip-preview-recipe.ts`: the recipe's shape and limits.
- `src/lib/video/preview-timestamps.ts`: moving the Timestamps, with
  `preview-timestamps.test.ts`.
- `src/components/video-editor/clip-preview-tool.tsx`: the panel and the P
  key, with `clip-preview-tool.test.tsx`;
  `use-clip-preview-actions.ts` for add and Replace;
  `use-preview-timestamps.ts` for the Timestamps.
- `src/components/video-editor/clip-preview-settings.tsx`: the recipe card,
  shown on the YouTube settings page by
  `src/components/content-app/youtube-settings.tsx`.
- `src/lib/video/timeline-schema.ts`: a clip's `preview` mark ("clip",
  "text" or "music") and `previewFadeIn`, the fade the tool laid.
- `src/server/video/clip-preview-recipe.ts`: the recipe, in
  `video_settings.clip_preview` (`drizzle/0296`).
