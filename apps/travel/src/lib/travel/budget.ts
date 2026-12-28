/**
 * The trip's money (task part 28). Every cost is in the trip's one currency.
 * The trip's total counts the activities on its days; Ideas aren't planned
 * yet, so their costs are listed apart and left out. A stay of several
 * nights carries its whole cost on its first day, so it counts once.
 */
export function tripTotals(
  days: number,
  activities: readonly { day: number | null; costCents: number | null; typeId?: string | null }[]
) {
  const perDay = Array.from({ length: days }, () => 0)
  // More Travel features part 13 (Tyler: "Switch: day or type"): the same costs by activity type. No type is "".
  const perType = new Map<string, number>()
  let ideas = 0
  for (const activity of activities) {
    if (activity.costCents === null) continue
    if (activity.day === null || activity.day > days) {
      ideas += activity.costCents
      continue
    }
    perDay[activity.day - 1] += activity.costCents
    const type = activity.typeId ?? ""
    perType.set(type, (perType.get(type) ?? 0) + activity.costCents)
  }
  const total = perDay.reduce((sum, value) => sum + value, 0)
  return { total, perDay, perType, ideas }
}

/**
 * The trip's costs by activity type, biggest first, as rows to show. A card
 * with no type, or one whose type was removed, counts under Other, with the
 * person's own Other when they still have it.
 */
export function spendingByType<T extends { id: string; builtin: string | null }>(
  perType: ReadonlyMap<string, number>,
  types: readonly T[]
): { type: T | null; cents: number }[] {
  const byId = new Map(types.map((type) => [type.id, type]))
  const other = types.find((type) => type.builtin === "other") ?? null
  const totals = new Map<string, { type: T | null; cents: number }>()
  for (const [typeId, cents] of perType) {
    const type = byId.get(typeId) ?? other
    const key = type?.id ?? ""
    const was = totals.get(key)
    totals.set(key, { type, cents: (was?.cents ?? 0) + cents })
  }
  return [...totals.values()].filter((row) => row.cents > 0).sort((a, b) => b.cents - a.cents)
}

type CostedRun = { day: number | null; repeat: { seriesId: string; title: string; typeId: string | null; costCents: number | null; costOnce: boolean } }

/** One repeat's money under one type: what it costs a day and on how many, or once. */
type RepeatCost = {
  id: string
  title: string
  typeId: string | null
  /** More than one when its cost was changed from a day on. */
  parts: { cents: number; days: number | null }[]
  total: number
}

/**
 * What the trip's repeats cost on the days they run (Travel features 9, parts
 * 28 and 29). A daily cost is counted once a day however many times it runs
 * that day, and a cost counted once is once for the whole repeat, a repeat cut
 * in two included. `entries` go into `tripTotals` beside the activities.
 */
export function repeatCosts(runs: readonly CostedRun[]) {
  const lines = new Map<string, RepeatCost>()
  const seen = new Set<string>()
  const entries: { day: number; costCents: number; typeId: string | null }[] = []
  for (const { day, repeat } of [...runs].sort((a, b) => a.day! - b.day!)) {
    const { seriesId, title, typeId, costCents, costOnce } = repeat
    if (!costCents || day === null) continue
    const id = `${seriesId} ${typeId ?? ""}`
    const once = costOnce ? `${seriesId} ${costCents}` : `${seriesId} ${day}`
    if (seen.has(once)) continue
    seen.add(once)
    entries.push({ day, costCents, typeId })
    const line = lines.get(id) ?? { id, title, typeId, parts: [], total: 0 }
    const part = line.parts.find((each) => each.cents === costCents && (each.days === null) === costOnce)
    if (part && part.days !== null) part.days += 1
    else line.parts.push({ cents: costCents, days: costOnce ? null : 1 })
    lines.set(id, { ...line, title, total: line.total + costCents })
  }
  return { entries, lines: [...lines.values()] }
}

/** "$12 × 94 days = $1,128", or "$60 once". */
export function repeatCostWords({ parts, total }: Pick<RepeatCost, "parts" | "total">, money: (cents: number) => string) {
  const words = parts.map(({ cents, days }) => (days === null ? `${money(cents)} once` : `${money(cents)} × ${days} ${days === 1 ? "day" : "days"}`))
  return parts.length === 1 && parts[0].days === null ? words[0] : `${words.join(" + ")} = ${money(total)}`
}
