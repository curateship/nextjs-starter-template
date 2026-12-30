import {
  escapeXml,
  LISTING_SHARE_IMAGE_HEIGHT as HEIGHT,
  LISTING_SHARE_IMAGE_WIDTH as WIDTH,
  shareImageText,
} from "@/lib/directory/listing-share-image"
import type { ListingTypeColor } from "@/lib/directory/listing-types"

/**
 * The drawn card for sharing a person (task people/01, Part 33): the photo on
 * the left, or their initials on their role's colour, with the name, the main
 * role and the first place beside it. A City tracker place is drawn on the
 * same card, with its status, its date and its kind's icon.
 */

export type SideShareImageInput = {
  name: string
  /** The small line over the name: a role, or a status. */
  over: string
  /** The line under it: a place, or a date. */
  under: string
  color: ListingTypeColor
  siteName: string
  accentColor: string
  /** The photo itself as a data address, already cut to the shape. Null draws what stands in for it. */
  photo: string | null
}

export type PersonShareImageInput = Omit<SideShareImageInput, "over" | "under"> & { role: string; place: string; initials: string }

export const PERSON_SHARE_PHOTO_WIDTH = 460
const TEXT_LEFT = PERSON_SHARE_PHOTO_WIDTH + 70
const TEXT_WIDTH = WIDTH - TEXT_LEFT - 60

/** The chips' colours as plain ones, for a picture or a badge drawn with no stylesheet. */
export const INITIALS_COLORS: Record<ListingTypeColor, { back: string; letters: string }> = {
  slate: { back: "#e2e8f0", letters: "#334155" },
  red: { back: "#fee2e2", letters: "#b91c1c" },
  orange: { back: "#ffedd5", letters: "#c2410c" },
  amber: { back: "#fef3c7", letters: "#92400e" },
  green: { back: "#dcfce7", letters: "#15803d" },
  teal: { back: "#ccfbf1", letters: "#0f766e" },
  blue: { back: "#dbeafe", letters: "#1d4ed8" },
  violet: { back: "#ede9fe", letters: "#6d28d9" },
  pink: { back: "#fce7f3", letters: "#be185d" },
}

/** A name on as many lines as it needs, at the largest size that fits in three. */
function nameLines(name: string): { size: number; lines: string[] } {
  for (const size of [72, 60, 48]) {
    // 0.62 of a letter's height is wider than nearly every letter of Arial bold.
    const most = Math.floor(TEXT_WIDTH / (size * 0.62))
    const lines: string[] = []
    let current = ""
    for (const word of name.split(" ")) {
      const longer = current ? `${current} ${word}` : word
      if (longer.length <= most) current = longer
      else {
        if (current) lines.push(current)
        current = word
      }
    }
    lines.push(current)
    if (lines.length <= 3 && lines.every((line) => line.length <= most)) return { size, lines }
  }
  const most = Math.floor(TEXT_WIDTH / (48 * 0.62))
  const letters = Array.from(name)
  return { size: 48, lines: [letters.length > most ? `${letters.slice(0, most - 1).join("").trimEnd()}…` : name] }
}

const oneLine = (text: string, size: number) => {
  const most = Math.floor(TEXT_WIDTH / (size * 0.58))
  const letters = Array.from(text)
  return letters.length > most ? `${letters.slice(0, most - 1).join("").trimEnd()}…` : text
}

export function renderPersonShareImage({ role, place, initials, ...input }: PersonShareImageInput): string {
  return renderSideShareImage(
    { ...input, over: role, under: place },
    (letters) =>
      `<text x="${PERSON_SHARE_PHOTO_WIDTH / 2}" y="${HEIGHT / 2 + 60}" text-anchor="middle" font-family="Arial, sans-serif" font-weight="600" font-size="170" fill="${letters}">${escapeXml(initials)}</text>`
  )
}

/** `standIn` draws what goes on the colour while there is no photo, in the colour it is handed. */
export function renderSideShareImage(input: SideShareImageInput, standIn: (letters: string) => string): string {
  const accent = /^#[0-9a-f]{6}$/i.test(input.accentColor) ? input.accentColor : "#2563eb"
  const name = shareImageText(input.name)
  const { size, lines } = nameLines(name)
  const rows = [
    ...(input.over ? [{ text: oneLine(shareImageText(input.over).toUpperCase(), 34), size: 28, colour: accent, advance: 64, spacing: 3 }] : []),
    ...lines.map((text) => ({ text, size, colour: "#18181b", advance: Math.round(size * 1.2), spacing: 0 })),
    ...(input.under ? [{ text: oneLine(shareImageText(input.under), 32), size: 32, colour: "#52525b", advance: 64, spacing: 0, above: 18 }] : []),
  ]
  let y = 340 - rows.reduce((sum, row) => sum + row.advance, 0) / 2
  const words = rows.map((row) => {
    const baseline = Math.round(y + row.size + ("above" in row ? (row.above ?? 0) : 0))
    y += row.advance
    const spacing = row.spacing ? ` letter-spacing="${row.spacing}"` : ""
    return `<text x="${TEXT_LEFT}" y="${baseline}" font-family="Arial, sans-serif" font-weight="600" font-size="${row.size}"${spacing} fill="${row.colour}">${escapeXml(row.text)}</text>`
  })
  const { back, letters } = INITIALS_COLORS[input.color]
  const picture = input.photo
    ? `<image href="${escapeXml(input.photo)}" x="0" y="0" width="${PERSON_SHARE_PHOTO_WIDTH}" height="${HEIGHT}" preserveAspectRatio="xMidYMid slice"/>`
    : `<rect width="${PERSON_SHARE_PHOTO_WIDTH}" height="${HEIGHT}" fill="${back}"/>${standIn(letters)}`
  return [
    `<svg width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}" xmlns="http://www.w3.org/2000/svg">`,
    `<title>${escapeXml([name, input.over, input.under].filter(Boolean).join(" · "))}</title>`,
    `<rect width="${WIDTH}" height="${HEIGHT}" fill="#ffffff"/>`,
    picture,
    `<text x="${TEXT_LEFT}" y="110" font-family="Arial, sans-serif" font-weight="600" font-size="28" fill="#71717a">${escapeXml(oneLine(shareImageText(input.siteName), 28))}</text>`,
    ...words,
    `<rect x="${TEXT_LEFT}" y="538" width="88" height="8" rx="4" fill="${accent}"/>`,
    "</svg>",
  ].join("")
}

export const personShareImagePath = (slug: string, version: string) =>
  `/people/share-image/${encodeURIComponent(slug)}?v=${encodeURIComponent(version)}`
