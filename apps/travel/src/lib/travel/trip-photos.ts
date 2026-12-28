import { boardColumns, dayOfColumn, type BoardActivity } from "@/lib/travel/board"
import { cardPhotos, type RowPhoto } from "@/lib/travel/card-photos"
import { notePictures } from "@/lib/travel/note-blocks"
import { readNotes } from "@/lib/travel/notes"
import type { PhotoCredit } from "@/lib/travel/rules"

/** Where a photo on the Photos tab lives, so a click opens it there. */
export type PhotoHome = { kind: "card"; activityId: string } | { kind: "note"; noteId: string | null }

export type TripPhoto = RowPhoto & { home: PhotoHome; caption: string }

/** One heading of the Photos tab: a day, the repeats, Ideas, or the trip's own notes. */
export type TripPhotoGroup = { key: string; day: number | null | "repeats" | "notes"; photos: TripPhoto[] }

type PhotoCard = BoardActivity & {
  id: string
  title: string
  notes: string
  photoUrl: string | null
  photoCredit: PhotoCredit | null
}

/**
 * Every photo on a trip for its Photos tab (Travel features 3, part 6; Tyler,
 * 5 Nov 2026: "Cards and notes"): each card's row of photos and the pictures
 * in its notes, day by day as the board orders them, then each repeat's once,
 * then Ideas, then the pictures in the trip's description and notes. Headings with no photo are
 * left out.
 */
export function tripPhotoGroups(input: {
  days: number
  activities: readonly PhotoCard[]
  photos: readonly (RowPhoto & { activityId: string })[]
  /** Each repeat once, its own photos with it (Travel features 9, part 30). */
  repeats?: readonly (PhotoCard & { repeat: { photos: readonly RowPhoto[] } })[]
  description: string
  notes: readonly { id: string; body: string }[]
}): TripPhotoGroup[] {
  const columns = [...boardColumns(input.days, input.activities).entries()]
  const photosOf = (card: PhotoCard, extra: readonly (RowPhoto & { activityId: string })[]): TripPhoto[] => {
    const home: PhotoHome = { kind: "card", activityId: card.id }
    const fromNotes = notePictures(readNotes(card.notes)).map(({ src, credit }) => ({ url: src, credit }))
    return [...cardPhotos(card, extra), ...fromNotes].map((photo) => ({ ...photo, home, caption: card.title }))
  }
  const groupOf = ([key, cards]: [string, PhotoCard[]]) => ({
    key,
    day: dayOfColumn(key),
    photos: cards.flatMap((card) => photosOf(card, input.photos)),
  })
  const repeats = (input.repeats ?? []).flatMap((card) =>
    photosOf(card, card.repeat.photos.map((photo) => ({ ...photo, activityId: card.id })))
  )
  const groups: TripPhotoGroup[] = [
    ...columns.slice(1).map(groupOf),
    { key: "repeats", day: "repeats", photos: repeats },
    groupOf(columns[0]),
  ]
  const tripNotes: TripPhoto[] = [
    ...notePictures(readNotes(input.description)).map(({ src, credit }) => ({
      url: src,
      credit,
      home: { kind: "note" as const, noteId: null },
      caption: "Trip description",
    })),
    ...input.notes.flatMap((note) =>
      notePictures(readNotes(note.body)).map(({ src, credit }) => ({
        url: src,
        credit,
        home: { kind: "note" as const, noteId: note.id },
        caption: "Trip note",
      }))
    ),
  ]
  groups.push({ key: "notes", day: "notes", photos: tripNotes })
  return groups.filter((group) => group.photos.length)
}

/**
 * The heading Photos goes to for a day or Ideas, as its key (Travel polish 8,
 * part 8). A day with no photos has no heading, so it is the next day that has
 * some, or the last one before it when none follows. Null stays at the top.
 */
export function photoHeadingFor(groups: readonly TripPhotoGroup[], key: string): string | null {
  const day = dayOfColumn(key)
  if (day === null) return groups.find((group) => group.key === key)?.key ?? null
  const days = groups.filter((group) => typeof group.day === "number")
  return (days.find((group) => Number(group.day) >= day) ?? days.at(-1))?.key ?? null
}

/** A smaller copy for the grid when the host makes one (Unsplash); an uploaded photo is shown as it is. */
export function smallPhoto(url: string) {
  try {
    const parsed = new URL(url)
    if (parsed.hostname !== "images.unsplash.com") return url
    parsed.searchParams.set("w", "480")
    parsed.searchParams.set("q", "70")
    return parsed.toString()
  } catch {
    return url
  }
}
