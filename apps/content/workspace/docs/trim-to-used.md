# Trim to what's used

A long recording often gives a video a few short clips. **Trim to what's used**,
a row in the video's ⋮, cuts each of the video's files down to the parts the
video uses and deletes the rest of the footage, so the library stops paying
for an hour of video that a two-minute cut came from.

Tyler, 4 Dec 2026, on how it starts: "A button, by hand". It says how much
storage it frees and asks before cutting, keeps "a few seconds either side",
and never trims a file used anywhere else.

## What it does

1. The ⋮ (on Content, the Editors block and in the editor) has **Trim to
   what's used** for a video. In the editor the last edit is saved first.
2. A window says how many files it cuts, about how much it frees, that the
   cut-away footage is gone for good, and that older saved versions of this
   video lose it too. Each file it leaves whole is listed with the reason.
   The button reads "Trim and free about 1.2 GB".
3. Nothing to cut, or a trim of this video already under way, is said in a
   red note instead of the window.
4. The worker cuts, one trim at a time on the server, alongside its other
   work rather than in its way. A long cut keeps its claim by renewing it
   every five minutes, so it is never picked up a second time. The row reads
   "Trimming" with a turning circle while the trim runs, and goes back to
   "Trim to what's used" once it is done: the page looks every 10 seconds
   whether the trim still runs. The same circle shows while the window's
   plan is being read. The bell says "Trimmed to what's
   used: about 1.2 GB freed" when it is done, "Nothing was trimmed" when every
   file turned out to be left whole, or why it stopped.
5. **Each file is its own step.** A file that cannot be cut is left whole and
   named in the bell ("talk.mov could not be cut, so it was left whole."),
   and the files after it are still cut.

## Which parts are kept

- Each clip of a file reads it from its trim start for as long as it runs,
  times its speed. That part, with **3 seconds either side**, is kept. Parts
  that touch become one.
- **Street sound laid over music** ([cover-music.md](cover-music.md)) reads its
  stretch from the same file, so that stretch is kept too.
- The file is cut without being made again, so nothing is lost in quality and
  an hour cuts in seconds. A cut can only start on a keyframe, so each part
  starts at the keyframe at or before it: a little more than 3 seconds can be
  kept before a part.
- The kept parts are joined into a new file of the same name, added to the
  library and to the project's Media. Every clip of the old file then reads
  the same footage from the new one. The old file is deleted with its smooth
  and rough copies. An old file kept for an email is not deleted, and keeps
  its copies.
- **A steadied clip** asks for a steadied copy of the new file at once, so
  the next export waits for it as it would for any steadied clip.

## Files left whole

- **Used somewhere else**: by another video (or its saved versions), an intro
  or outro, another project's Media, a carousel, music, sound effects,
  voiceovers, thumbnails, lip syncs, actors, extras, first frames, AI shots
  and AI clips, a collection, a project's look, a saved viral video, an
  Archive item or a Vault item.
- **No longer used by this video**: its clips were taken out after the press.
- **Looped**: a looped clip may read the whole file.
- **Nearly all used**: under 10% would be freed.
- **Length not read yet**: the file is still being made ready to edit.
- **Original deleted**: Free up space deleted it, and its 720p copy is not cut
  (free-up-space.md).
- Pictures and sounds are never cut; only video files.

## When the video changes meanwhile

What is kept is worked out again from the video as it is when the worker
starts, so an edit made after pressing is never cut away. If the video is
saved while the worker is cutting, the save wins: the new file is deleted,
the original stays, and the bell says to press Trim to what's used again. An
editor left open on the video during a trim is told its video changed
elsewhere when it next saves, as with two open tabs.

## Not undoable

Older saved versions of the video still name the old file. Going back to one
gives clips with no footage; the window says so before the press.

## Where it lives

- The sums (used parts, keyframes, moving clips): `src/lib/video/trim-to-used.ts`.
- The plan, the press and the worker's cut: `src/server/video/trim-to-used.ts`,
  run by the `content-trim-to-used` worker in `src/app/server-options.ts`. It
  is pressed by hand, so it runs without `VIRAL_WATCH_ENABLED`.
- The presses: `src/lib/api/video/trim-to-used.ts`, owner only.
- The row and window: `src/components/content-app/draft-details/draft-menu.tsx`.
- Each press is a row of `video_media_trims` (`drizzle/0280`): the plan, its
  status, and the bytes freed.
