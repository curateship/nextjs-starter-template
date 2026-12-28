import type { RepeatCard } from "@/lib/travel/repeat-cards"

/** One unbroken stretch of a repeat inside a week, for the Calendar tab. */
export type RepeatBar = { lane: number; from: number; to: number; cards: RepeatCard[] }

/**
 * A week's repeats as bars (Travel features 9, part 26): days in a row are one
 * bar, which breaks where a day is left out or has a time of its own. Bars that
 * never meet share a line, so a week is only as tall as its busiest day.
 */
export function repeatBars(cards: readonly RepeatCard[], first: number, last: number): { bars: RepeatBar[]; lanes: number } {
  const open = new Map<string, RepeatBar>()
  const bars: RepeatBar[] = []
  const inWeek = cards.filter((card) => card.day! >= first && card.day! <= last)
  for (const card of [...inWeek].sort((a, b) => a.day! - b.day! || a.position - b.position)) {
    const key = `${card.repeat.seriesId} ${card.run!.slot} ${card.title} ${card.startTime} ${card.durationMinutes}`
    const bar = open.get(key)
    if (bar && bar.to === card.day! - 1) {
      bar.to = card.day!
      bar.cards.push(card)
      continue
    }
    const next = { lane: 0, from: card.day!, to: card.day!, cards: [card] }
    open.set(key, next)
    bars.push(next)
  }
  // Longest first, so a repeat on every day keeps the top line and the short ones fill in under it.
  const byLength = [...bars].sort((a, b) => b.to - b.from - (a.to - a.from) || a.from - b.from || a.cards[0].position - b.cards[0].position)
  const lanes: RepeatBar[][] = []
  for (const bar of byLength) {
    const free = lanes.findIndex((lane) => lane.every((other) => other.to < bar.from || other.from > bar.to))
    bar.lane = free === -1 ? lanes.push([]) - 1 : free
    lanes[bar.lane].push(bar)
  }
  return { bars: byLength, lanes: lanes.length }
}
