import { useBrowserLayout } from "@/components/fitness/use-browser-layout"
import { WEEK_MONDAY_FIRST } from "@/lib/fitness/dates"
import type { BodyPart } from "@/lib/fitness/exercise-catalog"

/** A column: a weekday, or null for Ideas. */
export type ColumnDay = number | null

export const columnKey = (day: ColumnDay) => (day === null ? "ideas" : String(day))
export const columnDay = (key: string): ColumnDay => (key === "ideas" ? null : Number(key))

/** What can be left off the cards (Tyler, 1 Jan 2027, pick 29). */
export const CARD_PARTS = { picture: "Picture", rest: "Rest", last: "Last time" } as const
export type CardPart = keyof typeof CARD_PARTS

const START_LAYOUT = { folded: [] as string[], parts: [] as string[], ideasHidden: false, ideasPinned: false, pastHidden: false }
const START_CARDS = { compact: false, hidden: [] as string[] }

const toggled = (list: readonly string[], item: string) => (list.includes(item) ? list.filter((each) => each !== item) : [...list, item])

/**
 * How one program's Board is laid out in this browser: the days and body parts
 * that are folded, and whether Ideas and the past days show. The header's
 * buttons and the Board read the same one.
 */
export function useBoardLayout(programId: string) {
  const { layout, change, ready } = useBrowserLayout(`fitness-board:${programId}`, START_LAYOUT)
  const days = WEEK_MONDAY_FIRST.map(columnKey)
  const allFolded = days.every((day) => layout.folded.includes(day))
  const partKey = (day: ColumnDay, part: BodyPart) => `${columnKey(day)}|${part}`
  return {
    ...layout,
    ready,
    allFolded,
    isFolded: (day: ColumnDay) => layout.folded.includes(columnKey(day)),
    toggleFolded: (day: ColumnDay) => change({ folded: toggled(layout.folded, columnKey(day)) }),
    toggleFoldAll: () => change({ folded: allFolded ? [] : days }),
    isPartFolded: (day: ColumnDay, part: BodyPart) => layout.parts.includes(partKey(day, part)),
    togglePart: (day: ColumnDay, part: BodyPart) => change({ parts: toggled(layout.parts, partKey(day, part)) }),
    setIdeasHidden: (ideasHidden: boolean) => change({ ideasHidden }),
    setIdeasPinned: (ideasPinned: boolean) => change({ ideasPinned }),
    setPastHidden: (pastHidden: boolean) => change({ pastHidden }),
  }
}

/** How the cards look, the same on every program's Board. */
export function useCardLook() {
  const { layout, change } = useBrowserLayout("fitness-board-cards", START_CARDS)
  return {
    compact: layout.compact,
    shows: (part: CardPart) => !layout.compact && !layout.hidden.includes(part),
    isHidden: (part: CardPart) => layout.hidden.includes(part),
    toggleCompact: () => change({ compact: !layout.compact }),
    togglePart: (part: CardPart) => change({ hidden: toggled(layout.hidden, part) }),
  }
}
