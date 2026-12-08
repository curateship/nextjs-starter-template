/**
 * The thumbnail that stands for a video: the starred one, else the newest
 * (the lists come newest first). The video's Thumbnail card shows it, and a
 * running export's card shows its picture until the export has a cover of
 * its own (export-progress.md).
 */
export function mainThumbnail<T extends { is_main: boolean }>(thumbnails: readonly T[]): T | undefined {
  return thumbnails.find((thumbnail) => thumbnail.is_main) ?? thumbnails[0]
}
