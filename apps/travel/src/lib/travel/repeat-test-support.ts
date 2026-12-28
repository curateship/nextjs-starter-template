import { newRule, repeatRuleSchema, type RepeatRule } from "@/lib/travel/repeat-rules"
import type { Repeat, RepeatDayRow, RepeatFacts } from "@/lib/travel/repeats"

/** Repeats and trips for the tests of Travel features 9. */

/** Day 1 is Thu 17 Dec 2026, so Day 9 is Christmas Day, a Friday. */
export const factsOf = (more: Partial<RepeatFacts> = {}): RepeatFacts => ({
  days: 20,
  startDate: "2026-12-17",
  firstOpenDay: 1,
  flightDays: new Set(),
  holidays: new Set(),
  rain: new Map(),
  spots: Array.from({ length: 20 }, () => null),
  taken: new Map(),
  ...more,
})

export const rowOf = (day: number, more: Partial<RepeatDayRow> = {}): RepeatDayRow => ({
  day, slot: 0, added: false, shown: false, skip: null, rain: null, ownTime: null, done: false, notes: "", ticks: null, overlapOk: null, ...more,
})

/** Video editing, 1:00 PM to 3:00 PM every day. */
export const repeatOf = (rule: Partial<RepeatRule> = {}, more: Partial<Repeat> = {}): Repeat => ({
  id: "r1", seriesId: "s1", title: "Working on video editing", typeId: null,
  rule: repeatRuleSchema.parse(newRule({ startTime: "13:00", durationMinutes: 120 }, rule)),
  place: null, openingHours: null, website: null, menuUrl: null, phone: null, notes: "", costCents: null, costOnce: false, rating: null,
  goAgain: false, photoUrl: null, photoCredit: null, photos: [], color: null, skipHolidays: true, skipFlights: true, skipClosed: true,
  skipRain: false, onlyCity: null, onPhone: true, inBar: true, bookOver: false, locked: false, offDays: [], days: [], ...more,
})
