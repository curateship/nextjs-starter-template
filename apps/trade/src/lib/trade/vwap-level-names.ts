import { zoneDayKeyOf, zoneTimeAt } from "@/lib/trade/chart-timezone"
import type { VwapLevel, VwapLevelGroup } from "@/lib/trade/vwap"

/** What a past VWAP level is called, on its tag and in its window. */

const DAY_MS = 86_400_000

function dayOf(level: VwapLevel, zone: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: level.line === "day" ? zone : "UTC",
  }).format(level.startedAt)
}

/** "VWAP 24 Dec", the name a kept level gets. */
export function vwapLevelName(level: VwapLevel, zone: string): string {
  if (level.line === "month") {
    const month = new Intl.DateTimeFormat("en-GB", {
      month: "short",
      timeZone: "UTC",
    }).format(level.startedAt)
    return `Month VWAP ${month}`
  }
  return `${level.line === "week" ? "Week VWAP" : "VWAP"} ${dayOf(level, zone)}`
}

/** "Yesterday", or the date once that word would be wrong. */
function shortName(level: VwapLevel, zone: string, now: number): string {
  if (level.newest && level.line === "week") return "Last week"
  if (level.newest && level.line === "month") return "Last month"
  if (
    level.newest &&
    zoneDayKeyOf(zoneTimeAt(zone, level.startedAt)) ===
      zoneDayKeyOf(zoneTimeAt(zone, now - DAY_MS))
  ) {
    return "Yesterday"
  }
  return dayOf(level, zone)
}

/** "Yesterday + last week" for levels that line up. */
export function vwapGroupTag(
  group: VwapLevelGroup,
  zone: string,
  now: number
): string {
  const [first, ...rest] = group.levels.map((one) => shortName(one, zone, now))
  const words = [
    first,
    ...rest.map((name) => name.replace(/^(Yesterday|Last)/, (word) => word.toLowerCase())),
  ]
  return words.length > 3
    ? `${words.slice(0, 2).join(" + ")} + ${words.length - 2} more`
    : words.join(" + ")
}
