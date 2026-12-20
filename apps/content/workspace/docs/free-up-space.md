# Free up space, removed

Free up space deleted a finished video's originals and its Best and 4K
exports and kept 720p copies of both. It was removed on 19 Dec 2026, and
[Archived](archived-videos.md) is the way to save space on a finished video.

Tyler, 19 Dec 2026: "The problem with free up space is that it still keep the
exported 720p AND the raw files thus not really saving much space", then
"yes, remove free up space and add Archived to mass select". Its task was
`workspace/tasks/Features/11-free-up-space.md`.

This page is about the files it freed between 10 and 19 Dec 2026, which keep
working as they did.

## A file it freed

- It plays from its 720p copy everywhere.
- The Media panel says "720p only" under it.
- The Video card's Size line says "1280 × 720 · originals deleted".
- The Export window's Best and 4K rows say "Original deleted" and can't be
  picked. Good and Small are made from the 720p copies. The server refuses
  Best and 4K too.
- Saved frames, covers and project pictures read the 720p copy.
- Trim to what's used leaves it alone: "Its original was deleted to free up
  space, so there is nothing to cut."
- Archiving its video deletes the 720p copy too.

## Putting an original back

Dropping the same file into the project's Media again, the same name and the
same size to the byte, is taken as that original
(`putOriginalBack`, called from `attachMediaToScope`). The freed file reads
the new upload from then on, every clip with it, "720p only" goes, and Best
and 4K come back. The new library row goes, its file kept. The steadied copies
made at 720 go too, so the next export makes them again from the original.

The size to the byte is used, and not the length, because two takes of a walk
can share a name and a length, but not a size.

## A press that had not finished

`drizzle/0316_content_remove_free_up_space.sql` ends it. One still preparing
or waiting its day deleted nothing, so the video keeps all its files. A 720p
export already made for it stays in the Exports list. One part way through
deleting stops where it was: what went stays gone, and the rest stays.

## Code

- `src/server/video/freed-originals.ts`: which files lost their originals, and
  putting one back.
- `src/lib/video/freed-originals.ts`: what the Export window says.
- `video_media_proxies.original_removed_at` marks a freed file
  (`drizzle/0308_content_free_up_space.sql`). The old presses are the rows of
  `video_space_frees` whose `kind` is "free"; Archived keeps its own there.
