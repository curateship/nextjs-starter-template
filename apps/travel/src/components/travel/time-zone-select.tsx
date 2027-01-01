import * as React from "react"

import { FindChoices } from "@/components/travel/find-choices"
import { formatTime } from "@/lib/travel/board"
import { plainText } from "@/lib/travel/countries"
import { countriesByZone } from "@/lib/travel/zone-countries"

type ZoneRow = { value: string; label: string }

const zoneLabel = (zone: string) => zone.replaceAll("_", " ")

const browserTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"

/**
 * The zones a picker lists: `pinned` first, then a saved zone the browser
 * doesn't know, then the browser's own, then every zone it knows.
 */
export function useZoneRows(value: string, pinned: ZoneRow[] = []) {
  return React.useMemo(() => {
    const all = typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : ["UTC"]
    const first = [browserTimeZone()]
    const pinnedValues = new Set(pinned.map((row) => row.value))
    const saved = pinnedValues.has(value) || all.includes(value) ? [] : [value]
    const zones = [...new Set([...saved, ...first, ...all])]
    return [...pinned, ...zones.map((zone) => ({ value: zone, label: zoneLabel(zone) }))]
  }, [pinned, value])
}

/** The time there now, such as "9:05 PM". A row that names no zone, "Where I am", is this computer's. */
function timeIn(zone: string, now: Date) {
  try {
    return formatTime(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: zone || undefined }).format(now))
  } catch {
    // A saved zone this browser doesn't know has no time to show.
    return null
  }
}

const ZONES = { one: "time zone", many: "time zones" }

/**
 * The list of zones with its search box, each with its time now on the right.
 * "tor" then Enter is Toronto. A country finds its zones, after the zones with
 * the words in their own name (Travel polish 8, part 27).
 */
export function ZoneChoices({ rows, value, onPick }: { rows: ZoneRow[]; value: string; onPick: (zone: string) => void }) {
  // Over 400 of them, so they are worked out once as the list opens, never while typing (Travel polish 3, part 29).
  const [timed] = React.useState(() => {
    const now = new Date()
    return rows.map((row) => ({ ...row, end: timeIn(row.value, now) }))
  })
  // Worked out once, on the first letter, for the same reason.
  const countries = React.useRef<ReadonlyMap<string, string> | null>(null)
  return (
    <FindChoices
      rows={timed}
      value={value}
      noun={ZONES}
      onPick={onPick}
      find={(typed) => {
        const needle = typed.replaceAll("_", " ")
        countries.current ??= countriesByZone(rows.map((row) => row.value))
        const named = timed.filter((row) => row.label.toLowerCase().includes(needle))
        return [...named, ...timed.filter((row) => !named.includes(row) && plainText(countries.current?.get(row.value) ?? "").includes(needle))]
      }}
    />
  )
}
