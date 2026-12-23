/**
 * The Real estate map's markers (task real-estate/01, Parts 17 and 19), drawn
 * here as SVG so Google's map can use them as marker images.
 *
 * **The colours are written out, not read from the theme**, for the reason
 * `DEAL_MARKER_ICON` gives: Google's map tiles are the same light grey in dark
 * mode as in light, so a marker painted in a theme colour would turn pale on a
 * pale map. A near-black label with a white outline reads on those tiles
 * either way.
 */

const escapeXml = (text: string) =>
  text.replace(/[<>&"']/g, (char) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[char]!)

const asImage = (svg: string) => `data:image/svg+xml,${encodeURIComponent(svg)}`

const FONT = `font-family="system-ui, -apple-system, 'Segoe UI', sans-serif" font-size="12" font-weight="700"`

/** Wide enough for its words: about 7.5px a character, and never narrower than a short price. */
const labelWidth = (label: string) => Math.max(44, Math.round(18 + label.length * 7.5))

/**
 * A price on a pointed label, such as "$899K" or "From $2,100". Google anchors
 * an image marker at its bottom centre, which is the tip of the pointer.
 */
export function priceMarkerIcon(label: string): string {
  const width = labelWidth(label)
  const middle = width / 2
  return asImage(
    [
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="34" viewBox="0 0 ${width} 34">`,
      `<path d="M${middle - 6} 25 L${middle} 33 L${middle + 6} 25 Z" fill="#111827" stroke="#ffffff" stroke-width="2" stroke-linejoin="round"/>`,
      `<rect x="1" y="1" width="${width - 2}" height="25" rx="12.5" fill="#111827" stroke="#ffffff" stroke-width="2"/>`,
      `<text x="${middle}" y="18" text-anchor="middle" fill="#ffffff" ${FONT}>${escapeXml(label)}</text>`,
      `</svg>`,
    ].join("")
  )
}

/** How wide the circle of a hidden address is drawn, in pixels. */
const CIRCLE = 84

/**
 * A property whose poster hid the exact address: a see-through circle with the
 * price in the middle, centred on a spot near the door and never on it. The
 * circle says "somewhere around here", which a pointed label would not.
 */
export function approximateMarkerIcon(label: string): { url: string; centre: { x: number; y: number } } {
  const width = Math.max(CIRCLE, labelWidth(label))
  const middle = width / 2
  const pill = labelWidth(label)
  return {
    url: asImage(
      [
        `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${CIRCLE}" viewBox="0 0 ${width} ${CIRCLE}">`,
        `<circle cx="${middle}" cy="${CIRCLE / 2}" r="${CIRCLE / 2 - 2}" fill="#4338ca" fill-opacity="0.18" stroke="#4338ca" stroke-width="2" stroke-dasharray="5 4"/>`,
        `<rect x="${middle - pill / 2 + 1}" y="${CIRCLE / 2 - 12.5}" width="${pill - 2}" height="25" rx="12.5" fill="#111827" stroke="#ffffff" stroke-width="2"/>`,
        `<text x="${middle}" y="${CIRCLE / 2 + 4.5}" text-anchor="middle" fill="#ffffff" ${FONT}>${escapeXml(label)}</text>`,
        `</svg>`,
      ].join("")
    ),
    centre: { x: middle, y: CIRCLE / 2 },
  }
}

/** The line above a capped map, or nothing when every property is on it. */
export function realEstateMapCapNotice(shown: number, total: number): string | null {
  if (total <= shown) return null
  return `Showing ${shown} of ${total} properties on the map. Search or filter to narrow it down.`
}
