import { COUNTRY_CODES, countryName } from "@/lib/travel/countries"

/** The zones a country keeps, as this browser knows them. Older browsers have a list in place of the question. */
function zonesOf(code: string): readonly string[] {
  const locale = new Intl.Locale(`und-${code}`) as { getTimeZones?: () => string[] | undefined; timeZones?: string[] }
  return locale.getTimeZones?.() ?? locale.timeZones ?? []
}

/** The name this browser goes by for a zone with two, such as Asia/Kolkata and Asia/Calcutta. */
function resolved(zone: string) {
  try {
    return new Intl.DateTimeFormat("en", { timeZone: zone }).resolvedOptions().timeZone
  } catch {
    return zone
  }
}

/**
 * The names of the countries that keep each of these zones, so a search for
 * "Japan" finds Asia/Tokyo (Travel polish 8, part 27). A zone no country is
 * known to keep is left out, and in a browser that can't say, so are all.
 */
export function countriesByZone(zones: readonly string[]): ReadonlyMap<string, string> {
  const listed = new Set(zones)
  const names = new Map<string, string>()
  for (const code of COUNTRY_CODES) {
    for (const zone of zonesOf(code)) {
      const key = listed.has(zone) ? zone : resolved(zone)
      names.set(key, `${names.get(key) ?? ""}${countryName(code)}\n`)
    }
  }
  // A zone saved under its other name is listed beside the browser's own.
  for (const zone of zones) {
    const same = names.has(zone) ? undefined : names.get(resolved(zone))
    if (same) names.set(zone, same)
  }
  return names
}
