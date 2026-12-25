import { dayAfter, phoneDay, phoneMoment } from "@/lib/dating/phone-clock"
import { inHourWindow, swipeWindows, type DatingRules, type SwipeWindow } from "@/lib/dating/settings"
import { phoneHour } from "@/server/tinder/limits"

import type { DatingAccount } from "./accounts"
import { draw } from "./draw"

/**
 * When an app swipes inside its swiping hours (part 7 of "features/14"). The
 * schedule starts up to 20 minutes into them, at another minute each day and
 * for each window, and every hour has two short breaks (Tyler, 25 Dec 2026:
 * "2 to 5 min, twice an hour"). Both are drawn from the account and the day,
 * so every pass and the dashboard name the same minute. An hour is the one on
 * the phone's own clock, which in some places turns on the half hour.
 */

const MINUTE_MS = 60_000
const LATEST_START_MINUTES = 20
/** Each break begins at one of the 21 minutes from here on, so the two never touch and the second ends inside its hour. */
const BREAKS_FROM_MINUTE = [5, 35]
const BREAK_STARTS_WITHIN = 20
const BREAK_MINUTES = { min: 2, max: 5 }

type Hours = Parameters<typeof swipeWindows>[0]

/** The swiping window a moment is in, or null outside them all. */
export function openWindow(hours: Hours, timeZone: string, at: Date): SwipeWindow | null {
  const hour = phoneHour(timeZone, at)
  return swipeWindows(hours).find((window) => inHourWindow(window.start, window.end, hour)) ?? null
}

/**
 * The phone-clock day a swiping window opened, such as "2099-01-01", for a
 * moment inside it. A time zone the server does not know counts as UTC, the
 * same as `phoneHour`, so one odd phone never stops its own pass.
 */
export function windowDay(start: number, timeZone: string, now: Date): string {
  const hoursIn = (phoneHour(timeZone, now) - start + 24) % 24
  return phoneDay(timeZone, new Date(now.getTime() - hoursIn * 60 * MINUTE_MS))
}

/** When the schedule starts swiping in the window that opens on this day. */
export function startIn(accountId: string, window: SwipeWindow, day: string, timeZone: string): Date {
  return new Date(phoneMoment(timeZone, day, window.start).getTime() + draw(`${accountId}|${day}|${window.slot}|start`, LATEST_START_MINUTES) * MINUTE_MS)
}

/** Whether a window's start was used on the day it opened, by the schedule, a Start or a Stop inside it. */
export function isUsed(account: Pick<DatingAccount, "scheduleDay" | "scheduleDay2">, window: SwipeWindow, day: string): boolean {
  return (window.slot === 1 ? account.scheduleDay : account.scheduleDay2) === day
}

/**
 * When the schedule starts an app that is not swiping, or null when that is
 * not known: no hours are set, or it is due already and waits for something
 * else, such as the phone or a limit.
 */
export function nextStart(account: Pick<DatingAccount, "id" | "scheduleDay" | "scheduleDay2" | "resumeAt">, rules: DatingRules, timeZone: string, now: Date): Date | null {
  const open = openWindow(rules, timeZone, now)
  if (open && account.resumeAt) return null
  const today = phoneDay(timeZone, now)
  const starts = swipeWindows(rules).map((window) => {
    if (open?.slot === window.slot) {
      const day = windowDay(window.start, timeZone, now)
      return startIn(account.id, window, isUsed(account, window, day) ? dayAfter(day) : day, timeZone)
    }
    return startIn(account.id, window, phoneMoment(timeZone, today, window.start) > now ? today : dayAfter(today), timeZone)
  })
  const [first] = starts.sort((a, b) => a.getTime() - b.getTime())
  return first && first > now ? first : null
}

/** When the break an app is on ends, or null outside one. Swiping that started in the middle of a break skips it. */
export function breakEnds(accountId: string, timeZone: string, runningSince: Date, now: Date): Date | null {
  const day = phoneDay(timeZone, now)
  const hour = phoneHour(timeZone, now)
  const turned = phoneMoment(timeZone, day, hour).getTime()
  for (const from of BREAKS_FROM_MINUTE) {
    const words = `${accountId}|${day}|${hour}|${from}`
    const begins = turned + (from + draw(`${words}|break`, BREAK_STARTS_WITHIN)) * MINUTE_MS
    const ends = begins + (BREAK_MINUTES.min + draw(`${words}|break length`, BREAK_MINUTES.max - BREAK_MINUTES.min)) * MINUTE_MS
    if (begins <= now.getTime() && now.getTime() < ends && runningSince.getTime() <= begins) return new Date(ends)
  }
  return null
}
