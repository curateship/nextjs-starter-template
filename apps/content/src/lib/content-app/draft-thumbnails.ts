/** A thumbnail's shape in a word, as the + menu's own groups say it. */
export const THUMBNAIL_SHAPE_WORDS = { wide: "Wide", tall: "Tall" } as const

/** What naming a thumbnail needs to know of it. */
export type ThumbnailToName = {
  id: string
  /** The project it sits in: thumbnails are told apart within one project. */
  projectId: string
  /** Its stored title, or null while it has none. */
  title: string | null
  /** Its own name from Rename, which wins over everything else; null or missing while it has none. */
  name?: string | null
  shape: "wide" | "tall"
  /** The name of the video it is for, or null for none. */
  videoName: string | null
  createdAt: Date
}

/**
 * Thumbnails with the names lists show for them (`workspace/docs/thumbnails.md`). A
 * renamed one keeps its own name, and a titled one its title. An untitled one is named after its video
 * ("Frame rate check thumbnail"), else its shape ("Wide thumbnail"). When
 * several in a project would read the same, each is numbered by when it was
 * made, first made first ("Wide thumbnail 1", "Wide thumbnail 2"), titled ones
 * too, as a duplicate keeps its YouTube title (Polish/07 Part 42). Every
 * "Wide thumbnail" read the same until 5 Dec 2026 (Polish/07 Part 4). Only
 * shown: nothing stored changes, and the title YouTube gets stays as typed.
 */
export function nameThumbnails<Row extends ThumbnailToName>(thumbnails: readonly Row[]): Array<Row & { name: string }> {
  const names = new Map<string, string>()
  const groups = new Map<string, Row[]>()
  for (const thumbnail of thumbnails) {
    const base = thumbnail.name?.trim() || thumbnail.title || `${thumbnail.videoName ?? THUMBNAIL_SHAPE_WORDS[thumbnail.shape]} thumbnail`
    const key = `${thumbnail.projectId}\n${base}`
    groups.set(key, [...(groups.get(key) ?? []), thumbnail])
    names.set(thumbnail.id, base)
  }
  for (const group of groups.values()) {
    if (group.length < 2) continue
    const ordered = [...group].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id))
    ordered.forEach((thumbnail, index) => names.set(thumbnail.id, `${names.get(thumbnail.id)} ${index + 1}`))
  }
  return thumbnails.map((thumbnail) => ({ ...thumbnail, name: names.get(thumbnail.id) ?? "" }))
}

/**
 * The line under a thumbnail's name in a list: its shape, then the video it is for, left out when `name`, the one
 * the list shows, already says it (Tyler, 27 Dec 2026: "Remove duplication"). Whole words only, so "Day 10 recap"
 * does not count as saying "Day 1".
 */
export function thumbnailLine({ name, shape, videoName }: { name: string; shape: ThumbnailToName["shape"]; videoName: string | null }): string {
  const shapeWord = THUMBNAIL_SHAPE_WORDS[shape]
  return videoName && !` ${name} `.includes(` ${videoName} `) ? `${shapeWord} · For ${videoName}` : shapeWord
}

/**
 * Each video's own thumbnail: the starred one, else the newest made. The
 * draft panel and a draft's card pick it the same way.
 */
export function pickVideoThumbnails<Row extends { videoId: string | null; isMain: boolean; createdAt: Date }>(rows: readonly Row[]) {
  const picked = new Map<string, Row>()
  for (const row of rows) {
    if (!row.videoId) continue
    const kept = picked.get(row.videoId)
    if (!kept || (row.isMain && !kept.isMain) || (row.isMain === kept.isMain && row.createdAt > kept.createdAt)) picked.set(row.videoId, row)
  }
  return picked
}
