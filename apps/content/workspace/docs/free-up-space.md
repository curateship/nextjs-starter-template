# Free up space

A finished video does not need its raw footage or its full-size exports any
more. **Free up space** deletes a video's originals and its Best and 4K
exports and keeps the 720p copies, so the video still plays everywhere and
storage stops paying for the big files.

Tyler, 10 Dec 2026: "I need a function to remove all raw and best quality
export with one click to free up space. We just keep the 720p for playback
refference". Task: `workspace/tasks/Features/11-free-up-space.md`.

## Tyler's rules

- **Nothing deletes on its own.** "Button only" (storage.md) and "A button, by
  hand" (trim-to-used.md). Every free starts with a press.
- **No storage total in a header.** How much a press frees shows on the ⋮ row
  and in its window only.
- **Tall videos: "405×720 is enough"** (10 Dec 2026). A tall phone video's
  smooth copy stays 405×720. The 720p copy of a finished tall export is a
  true 720×1280, because it is made from the export.
- **Undo lasts a day: "Yes, that's fine"** (10 Dec 2026). After the day,
  putting the original back is the only way back.

## Where it is

- **A video's ⋮**, on Content, the Editors block and in the editor. The row
  reads "Free up space · 22 GB", read each time the menu opens. In the editor
  the last edit is saved first.
- **Right-click on a video** in a project's Content list.
- **Ticked videos**: the "N selected" menu has "Free up space on 3 videos".
- **A project's ⋮** frees every finished video in the project.
- **Settings → Storage** has "Free up space on every posted video".
- **Biggest first** in the Content list's Filter → Sort puts the videos that
  would free the most at the top.

All of them open the same window. It is the owner's alone: a project guest
never sees it, and the server answers only for the asker's own videos.

## The window

- What goes and about how much it frees, and that the video keeps playing
  from its 720p copies. The button reads "Free up about 22 GB".
- Notes: nothing goes for a day, with Undo on the video's ⋮; Best and 4K
  can't be exported again unless the original is put back; files whose 720p
  copy is made first; posting copies that go ("Archive copies" until 16 Dec 2026), their items then pointing at the 720p export; older saved versions
  that won't bring the originals back.
- **Kept**: each file that stays, with why.
- A box for exports with a live share link: they stay unless ticked, and
  ticking says how many links stop working.
- **Only shared exports left:** when nothing else would go, the window says
  "Only exports with a live share link are left.", what would go and that
  the links stop working, with no box. Its button reads "Delete the shared
  exports too, 4 GB" and frees them in one press.
- **Download the originals first**: each original that goes, with its size
  and a Download button. A name cut short shows whole on hover, and each
  button is read out as "Download" and the file's name. The download keeps the file's own name and can pick
  up again if it breaks (`/api/v1/video/media/$mediaId/original`).

A Draft, a video with nothing left to free, or one already being freed is
said in the red note instead of the window. Both windows keep their words
while they fade out after a press or Cancel.

## What goes and what stays

**Originals.** Every video file on the video's timeline goes, except:

- one made with AI (AI clips, AI shots, lip syncs), which costs money to make
  again;
- one used anywhere else, the same check as Trim to what's used
  (`usedElsewhere` in `trim-to-used.ts`);
- one whose 720p smooth copy still fails after a second round of tries;
- one with a steadied clip whose steadied copy can't be made.

Pictures and sound files are never touched. Only the original's file leaves
storage: the library row stays, because the 720p copy hangs off it. The
server's own disk copy goes too.

**Exports**, worked out per shape (`exportFates` in
`src/lib/video/free-up-space.ts`):

- The shape's finished video is its newest export at Good or better. At Best
  or 4K a 720p copy of it is made first, as an export of its own, and the
  Best or 4K one goes. At Good it stays as it is. A shape that only ever had
  Small keeps its newest Small.
- Every other export of the shape goes: older Best, 4K, Good and Small.
- One with a live share link stays unless the box was ticked.

Everything that named a deleted export moves onto its 720p replacement: the
pasted YouTube link and its numbers, Promo sends, and the posting copies,
which point at the 720p export's own file. An item that kept a copy of its
own, as every item did before 16 Dec 2026, has the copy deleted
([archive.md](archive.md), "Files the Archive shares"). So a Posted video stays
Posted and an Exported one stays Exported.

## The day's wait

A press is a row of `video_space_frees` per video, which the worker
(`content-free-up-space` in `server-options.ts`) takes through three steps:

1. **Preparing.** Missing 720p copies are made, steadied copies are made from
   the originals, and each shape's finished Best or 4K export gets its 720p
   copy. The bell then says "Rain walk frees about 22 GB tomorrow at 3:40 PM",
   in the presser's own time zone.
2. **Waiting** 24 hours. The ⋮ row reads "Freeing tomorrow at 3:40 PM" and
   opens Undo. Undo deletes the 720p copies made for the press; nothing else
   was touched.
3. **Deleting.** Each original is checked once more for use elsewhere, then
   deleted. Steadied copies are made again at 720 on the short side. The
   exports go with their links moved. The bell says "Rain walk: 22 GB freed"
   and lists what went, what stayed and why.

A file storage refuses keeps its row and is named in the bell. Pressing Free
up space again finishes it straight after the copies, without another day.

One press runs per video at a time. A press that stops on an error takes its
copies back with it and says why in the bell.

## After a video is freed

- Its files play from their 720p copies everywhere, as before.
- The Media panel says "720p only" under each freed file.
- The Video card's Size line says "1280 × 720 · originals deleted".
- The Export window's Best and 4K rows say "Original deleted" and can't be
  picked. Good and Small are made from the 720p copies. The server refuses
  Best and 4K too.
- Saved frames, covers and project pictures read the 720p copy.
- Trim to what's used leaves a freed file alone: "Its original was deleted to
  free up space, so there is nothing to cut."

## Putting an original back

Dropping the same file into the project's Media again, the same name and the
same size to the byte, is taken as that original
(`putOriginalBack`, called from `attachMediaToScope`). The freed file reads
the new upload from then on, every clip with it, "720p only" goes, and Best
and 4K come back. The new library row goes, its file kept. The steadied copies
made at 720 go too, so the next export makes them again from the original.

The task said "by its name and length". The size to the byte is used instead,
because two takes of a walk can share a name and a length, but not a size.

## Code

- `src/lib/video/free-up-space.ts`: the rules the window and the worker share
  (fates, sums, words, refusals).
- `src/server/video/free-up-space.ts`: the plan, the press, Undo, the worker's
  steps, the Archive swap, putting an original back.
- `src/server/video/freed-originals.ts`: which files lost their originals.
- `src/lib/api/video/free-up-space.ts`: the server calls.
- `src/components/content-app/free-up-space.tsx`: the window, Undo and the
  row's words.
- `drizzle/0308_content_free_up_space.sql`: `video_space_frees` and
  `video_media_proxies.original_removed_at`.
