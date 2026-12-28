import { minutesOf, type BoardActivity } from "@/lib/travel/board"
import type { Span } from "@/lib/travel/day-times"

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

/** 630 as "10:30", and 1470, half past the next midnight, as "24:30". */
export function timeOfMinutes(minutes: number) {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`
}

/** Whether a card is a block among the hours. The rest sit in the strip on top: no start time, or a stay of some nights. */
export function isBlock(card: HoursCard): card is HoursCard & { startTime: string } {
  return card.startTime !== null && !card.nights
}

/** A card's start and end in minutes after midnight. One that runs past the bottom of the day stops there. */
function spanOf(card: BoardActivity & { startTime: string }, bottom: number) {
  const start = minutesOf(card.startTime)
  return { start, end: Math.min(bottom, start + (card.durationMinutes ?? NO_LENGTH_MINUTES)) }
}

/**
 * The whole hours the Day tab draws (Travel features 9, part 86): the day's
 * own, and further up or down for a card outside them, so none is hidden. A
 * card that runs past midnight is cut off there, unless the day's hours do too
 * or it starts after it.
 */
export function drawnHours(cards: readonly HoursCard[], hours: Span): Span {
  const timed = cards.filter(isBlock)
  const late = timed.filter((card) => minutesOf(card.startTime) >= DAY_MINUTES)
  const bottom = Math.max(DAY_MINUTES, hours.end, ...late.map((card) => spanOf(card, Infinity).end))
  const spans = timed.map((card) => spanOf(card, bottom))
  return {
    start: Math.floor(Math.min(hours.start, ...spans.map((span) => span.start)) / 60) * 60,
    end: Math.ceil(Math.max(hours.end, ...spans.map((span) => span.end)) / 60) * 60,
  }
}

/** Where each timed card sits, cards that overlap side by side. */
export function hourBlocks(cards: readonly HoursCard[], drawn: Span): Map<string, HourBlock> {
  const spans = cards
    .filter(isBlock)
    .map((card) => {
      const { start, end } = spanOf(card, drawn.end)
      return { id: card.id, start, end: Math.min(drawn.end, Math.max(end, start + SHORTEST_DRAWN)) }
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

/** A start at these minutes after midnight, on the nearest step and inside the hours drawn. */
export function startAt(minutes: number, drawn: Span): CardTimes {
  return { startTime: timeOfMinutes(between(toStep(minutes), drawn.start, drawn.end - STEP_MINUTES)) }
}

/** A block dragged `by` minutes: its start moves, and its length stays. */
export function movedBy(card: BoardActivity & { startTime: string }, by: number, drawn: Span): CardTimes {
  return startAt(minutesOf(card.startTime) + by, drawn)
}

/** A block's bottom edge dragged `by` minutes: its end moves, no nearer its start than one step and no later than the last hour drawn. */
export function stretchedBy(card: BoardActivity & { startTime: string }, by: number, drawn: Span): CardTimes {
  const { start, end } = spanOf(card, drawn.end)
  const next = between(toStep(end + by), Math.min(start + STEP_MINUTES, drawn.end), drawn.end)
  return { startTime: card.startTime, durationMinutes: next - start }
}
