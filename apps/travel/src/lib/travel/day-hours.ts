import { minutesOf, type BoardActivity } from "@/lib/travel/board"

/**
 * How the Day tab lays one day out by the hour (Travel features 6, part 9).
 * Pure, so the rules can be tested without a screen.
 */

const DAY_MINUTES = 24 * 60
/** Dragging moves a start, or an end, in steps of this many minutes. */
const STEP_MINUTES = 15
/** A card with no length is drawn this long. */
const NO_LENGTH_MINUTES = 60
/** A shorter card is drawn this tall, so its name fits. */
const SHORTEST_DRAWN = 25

type HoursCard = BoardActivity & { nights?: number | null }
export type CardTimes = { startTime: string; durationMinutes?: number }
export type HourBlock = { start: number; end: number; lane: number; lanes: number }

/** 630 as "10:30". */
export function timeOfMinutes(minutes: number) {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`
}

/** Whether a card is a block among the hours. The rest sit in the strip on top: no start time, or a stay of some nights. */
export function isBlock(card: HoursCard): card is HoursCard & { startTime: string } {
  return card.startTime !== null && !card.nights
}

/** A card's start and end in minutes after midnight. One that runs past midnight stops at the bottom of the day. */
function spanOf(card: BoardActivity & { startTime: string }) {
  const start = minutesOf(card.startTime)
  return { start, end: Math.min(DAY_MINUTES, start + (card.durationMinutes ?? NO_LENGTH_MINUTES)) }
}

/** Where each timed card sits, cards that overlap side by side. */
export function hourBlocks(cards: readonly HoursCard[]): Map<string, HourBlock> {
  const spans = cards
    .filter(isBlock)
    .map((card) => {
      const { start, end } = spanOf(card)
      return { id: card.id, start, end: Math.min(DAY_MINUTES, Math.max(end, start + SHORTEST_DRAWN)) }
    })
    .sort((a, b) => a.start - b.start || b.end - a.end)
  const blocks = new Map<string, HourBlock>()
  let together: HourBlock[] = []
  let reached = 0
  for (const { id, start, end } of spans) {
    if (start >= reached) together = []
    const taken = new Set(together.filter((other) => other.end > start).map((other) => other.lane))
    let lane = 0
    while (taken.has(lane)) lane += 1
    const block = { start, end, lane, lanes: 1 }
    together.push(block)
    const lanes = Math.max(...together.map((each) => each.lane)) + 1
    for (const each of together) each.lanes = lanes
    blocks.set(id, block)
    reached = Math.max(together.length === 1 ? 0 : reached, end)
  }
  return blocks
}

const toStep = (minutes: number) => Math.round(minutes / STEP_MINUTES) * STEP_MINUTES
const between = (value: number, least: number, most: number) => Math.min(most, Math.max(least, value))

/** A start at these minutes after midnight, on the nearest step and inside the day. */
export function startAt(minutes: number): CardTimes {
  return { startTime: timeOfMinutes(between(toStep(minutes), 0, DAY_MINUTES - STEP_MINUTES)) }
}

/** A block dragged `by` minutes: its start moves, and its length stays. */
export function movedBy(card: BoardActivity & { startTime: string }, by: number): CardTimes {
  return startAt(minutesOf(card.startTime) + by)
}

/** A block's bottom edge dragged `by` minutes: its end moves, no nearer its start than one step and no later than midnight. */
export function stretchedBy(card: BoardActivity & { startTime: string }, by: number): CardTimes {
  const { start, end } = spanOf(card)
  const next = between(toStep(end + by), Math.min(start + STEP_MINUTES, DAY_MINUTES), DAY_MINUTES)
  return { startTime: card.startTime, durationMinutes: next - start }
}
