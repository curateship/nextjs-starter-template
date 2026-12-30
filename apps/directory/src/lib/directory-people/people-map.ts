/**
 * The People map's markers (task people/01, Part 27), drawn as SVG so Google's
 * map can use them as marker images. The colours are written out and not read
 * from the theme, because Google's tiles are light grey in dark mode too
 * (`real-estate-map.ts` says more).
 */

const asImage = (svg: string) => `data:image/svg+xml,${encodeURIComponent(svg)}`

/** A pointed marker: a head and shoulders for one person, the number for several who share the place. */
export function peopleMarkerIcon(people: number): string {
  const inside =
    people > 1
      ? `<text x="19" y="${people > 99 ? 22.5 : 23}" text-anchor="middle" fill="#ffffff" font-family="system-ui, -apple-system, 'Segoe UI', sans-serif" font-size="${people > 99 ? 11 : 13}" font-weight="700">${people}</text>`
      : `<circle cx="19" cy="15" r="4" fill="#ffffff"/><path d="M11.5 26a7.5 6.5 0 0 1 15 0Z" fill="#ffffff"/>`
  return asImage(
    [
      `<svg xmlns="http://www.w3.org/2000/svg" width="38" height="46" viewBox="0 0 38 46">`,
      `<path d="M12 32 L19 44 L26 32 Z" fill="#111827" stroke="#ffffff" stroke-width="2" stroke-linejoin="round"/>`,
      `<circle cx="19" cy="19" r="17" fill="#111827" stroke="#ffffff" stroke-width="2"/>`,
      inside,
      `</svg>`,
    ].join("")
  )
}

/** The line above a capped map, or nothing when everybody with a place is on it. */
export function peopleMapCapNotice(shown: number, total: number): string | null {
  return total > shown ? `Showing ${shown} of ${total} people on the map. Search or filter to narrow it down.` : null
}

/** "3 people have no place on the map, so they are not shown here." */
export function peopleWithNoPlace(unplaced: number): string | null {
  if (!unplaced) return null
  return unplaced === 1
    ? "1 person has no place on the map, so they are not shown here."
    : `${unplaced} people have no place on the map, so they are not shown here.`
}
