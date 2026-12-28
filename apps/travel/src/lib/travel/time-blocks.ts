import type { BoardActivity } from "@/lib/travel/board"
import { drawnHours, hourBlocks } from "@/lib/travel/day-hours"
import type { DayEdge, DayHours, Span } from "@/lib/travel/day-times"

const DAY_MINUTES = 24 * 60
/** The shortest an edge can leave a card. */
const LEAST_LENGTH = 15

/**
 * How cards at the same time share a day's column on the Board, each as tall
 * as the times it takes (Tyler, 27 Dec 2026: "it should just expand the block
 * to fill the time instead"). They sit side by side, as on the Day tab, and
 * one alone has the whole width. Pure, so the rules can be tested without a
 * screen.
 */
type TimeBlocks = {
  /** How many cards sit side by side. */
  lanes: number
  /** The rows of the grid from the top, each as many of the day's lines tall. */
  lines: number[]
  /** Where each card sits: its lane from 0, and the grid lines it starts and ends on, from 1. */
  places: Map<string, { lane: number; from: number; to: number }>
}

/** A row starts or ends wherever a card does. One that runs past midnight is cut off there, as the Day tab cuts it. */
export function timeBlocks(cards: readonly BoardActivity[], hours: DayHours): TimeBlocks {
  const blocks = hourBlocks(cards, drawnHours(cards, hours))
  const edges = [...new Set([...blocks.values()].flatMap(({ start, end }) => [start, end]))].sort((a, b) => a - b)
  return {
    lanes: Math.max(1, ...[...blocks.values()].map((block) => block.lanes)),
    lines: edges.slice(1).map((edge, index) => (edge - edges[index]) / hours.step),
    places: new Map([...blocks].map(([id, { lane, start, end }]) => [id, { lane, from: edges.indexOf(start) + 1, to: edges.indexOf(end) + 1 }])),
  }
}

/**
 * A card with its top or its foot pulled `by` minutes, onto the nearest of the day's times. It stays 15 minutes or
 * longer, starts no earlier than midnight, and ends no later than the next one, unless the day's hours do.
 */
export function pulledCard(card: Span, edge: DayEdge, by: number, { start: first, end: last, step }: DayHours): Span {
  if (Math.abs(by) < step / 2) return card
  const onTime = (minutes: number, round: (lines: number) => number) => first + round((minutes - first) / step) * step
  // With no such time, as for one starting just before midnight, the edge stays where it is.
  const between = (least: number, most: number) => (least > most ? card[edge] : Math.min(most, Math.max(least, onTime(card[edge] + by, Math.round))))
  if (edge === "end") {
    const latest = Math.min(Math.max(DAY_MINUTES, last), card.start + DAY_MINUTES)
    return { ...card, end: between(onTime(card.start + LEAST_LENGTH, Math.ceil), latest) }
  }
  return { ...card, start: between(onTime(Math.max(0, card.end - DAY_MINUTES), Math.ceil), onTime(Math.min(card.end, DAY_MINUTES) - LEAST_LENGTH, Math.floor)) }
}
