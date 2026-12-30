import * as React from "react"

import { useClashQuestion, useFindClash } from "@/components/travel/repeat-clash"
import { useTrip } from "@/components/travel/trip-context"
import { RepeatSaving, type ActivityPatch, type CardSaving } from "@/components/travel/use-save-activity"
import { fillRepeatFromMapsLink } from "@/lib/api/travel/maps-link"
import { saveRepeat, saveRepeatPhotos } from "@/lib/api/travel/repeats"
import { fillRepeatPlacePhoto } from "@/lib/api/travel/services"
import { TRAVEL_ERRORS } from "@/lib/travel/errors"
import { runsOf, type RepeatCard } from "@/lib/travel/repeat-cards"
import type { RepeatRule } from "@/lib/travel/repeat-rules"

/** Which days a change is for (Travel features 9, parts 13, 14 and 120). */
export type Scope = "every" | "day" | "from" | "days"

export const SCOPE_LABEL: Record<Scope, string> = { every: "Every day", day: "This day", from: "From this day on", days: "Pick days" }

/** Only the time and length differ on one day, so the rest of the panel is locked for these. */
export const onlyTimes = (scope: Scope) => scope === "day" || scope === "days"

type TimePatch = Pick<ActivityPatch, "startTime" | "durationMinutes">

const changed = <T extends { startTime: string | null; durationMinutes: number | null }>(time: T, { startTime, durationMinutes }: TimePatch): T => ({
  ...time,
  ...(startTime === undefined ? {} : { startTime }),
  ...(durationMinutes === undefined ? {} : { durationMinutes }),
})

/** The rule with one of its times changed. The slot stays, so every Done tick does too. */
export const withTime = (rule: RepeatRule, slot: number, patch: TimePatch): Pick<RepeatRule, "times"> => ({
  times: rule.times.map((time) => (time.slot === slot ? changed(time, patch) : time)),
})

/** Sends the panel's fields to the repeat, for the days "Changes for" has. `picked` are the ones ticked under Pick days. */
export function RepeatSaves({
  card,
  scope,
  picked,
  children,
}: {
  card: RepeatCard
  scope: Scope
  picked: readonly number[]
  children: React.ReactNode
}) {
  const { repeats } = useTrip()
  const { repeat, run } = card
  const { ask, question } = useClashQuestion()
  const [calledOff, setCalledOff] = React.useState(0)
  const findClash = useFindClash()
  const fromDay = scope === "from" && run ? run.day : null
  const slot = run?.slot ?? repeat.rule.times[0].slot

  async function saveRule(rule: Partial<RepeatRule>) {
    // Asked again only when the time changes for every day (Travel features 9, part 19).
    const clash = scope === "every" ? findClash({ ...repeat, rule: { ...repeat.rule, ...rule } }) : null
    // From this day on, the day on screen takes the new time too, one of its own or not.
    const openDay = fromDay !== null && run?.changed ? [{ day: fromDay, slot, ownTime: null }] : undefined
    const days = clash ? await ask(clash) : openDay
    if (days === null) {
      setCalledOff((was) => was + 1)
      return
    }
    await saveRepeat({ repeatId: repeat.id, fromDay, patch: { rule }, days })
  }

  /** A time for the ticked days alone, or for the open one. What isn't changed stays each day's own. */
  async function saveDays(patch: TimePatch) {
    const wanted = scope === "days" ? picked : run ? [run.day] : []
    if (!wanted.length) throw new Error(TRAVEL_ERRORS.noDaysPicked)
    const days = runsOf(repeats, repeat).flatMap(({ run: each }) =>
      each && each.slot === slot && wanted.includes(each.day)
        ? { day: each.day, slot, ownTime: changed({ startTime: each.startTime, durationMinutes: each.durationMinutes }, patch) }
        : []
    )
    await saveRepeat({ repeatId: repeat.id, fromDay: null, patch: {}, days })
  }

  const saving: CardSaving = {
    save: async ({ mustDo: _mustDo, dayPart: _dayPart, nights: _nights, done: _done, startTime, durationMinutes, foundCity: _city, photoUrl: _url, photoCredit: _credit, ...patch }) => {
      const time = { startTime, durationMinutes }
      if (startTime !== undefined || durationMinutes !== undefined) await (onlyTimes(scope) ? saveDays(time) : saveRule(withTime(repeat.rule, slot, time)))
      else if (!onlyTimes(scope)) await saveRepeat({ repeatId: repeat.id, fromDay, patch })
    },
    saveRule,
    fillFromLink: (link) => fillRepeatFromMapsLink(repeat.id, fromDay, link),
    fillPhoto: (photoName) => fillRepeatPlacePhoto(repeat.id, photoName),
    savePhotos: (photos) => saveRepeatPhotos(repeat.id, photos),
    calledOff,
  }
  return (
    <RepeatSaving.Provider value={saving}>
      {children}
      {question}
    </RepeatSaving.Provider>
  )
}
