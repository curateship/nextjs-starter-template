import * as React from "react"

import { readDay, TALLY_WINDOWS, type TallyRange, type TallyWindow } from "@/lib/content-app/channel-tracker/tally"
import { useEffectBeforePaint } from "@/lib/hooks/use-effect-before-paint"

/** What the tally's time dropdown last held: All time (`since: null`), a preset, or custom days. */
export type TallyTime = { since: TallyWindow | null } | { range: TallyRange }

const KEY = "content-tally-time"
const ALL_TIME: TallyTime = { since: null }

/** "all", "3m", or "2026-11-01..2026-11-15": one string in storage. */
function timeText(time: TallyTime): string {
  return "range" in time ? `${time.range.from}..${time.range.to}` : (time.since ?? "all")
}

/** Anything unrecognised reads as All time. */
export function readTallyTime(text: string | null): TallyTime {
  if (!text || text === "all") return ALL_TIME
  const preset = TALLY_WINDOWS.find((each) => each === text)
  if (preset) return { since: preset }
  const [from, to] = text.split("..").map((day) => readDay(day))
  return from && to ? { range: { from, to } } : ALL_TIME
}

/**
 * The time dropdown's last pick, on any tally, kept in this browser (Tyler,
 * 29 Nov 2026: "remember the time dropdown and long/shorts too"). Read a beat
 * after the first render, as every remembered choice is, so the server's page
 * and the browser's agree.
 */
export function useRememberedTallyTime(): [TallyTime, (next: TallyTime) => void] {
  const [time, setTime] = React.useState<TallyTime>(ALL_TIME)
  useEffectBeforePaint(() => setTime(readTallyTime(window.localStorage.getItem(KEY))), [])
  const remember = React.useCallback((next: TallyTime) => {
    setTime(next)
    window.localStorage.setItem(KEY, timeText(next))
  }, [])
  return [time, remember]
}
