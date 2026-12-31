import { safeLinkUrl } from "@/lib/broadcasts/blocks"
import { escapeHtml } from "@/lib/email/escape-html"
import { formatEventDayHeading } from "@/lib/events/event-time"
import {
  NUMBER_KEYS,
  NUMBER_LABELS,
  readBlockContent,
  SEND_US_KEYS,
  SEND_US_LABELS,
  type IntroContent,
  type NewsletterBlock,
  type NewsletterPlace,
  type NumbersContent,
  type PlacesContent,
  type SendUsContent,
  type UsedName,
} from "@/lib/newsletters/block-types"
import { wordPieces } from "@/lib/newsletters/word-pieces"

/**
 * Newsletters' blocks as email HTML (task newsletters/01, Parts 12 to 22): tables
 * with inline styles, the only layout mail apps agree on.
 *
 * The server sends exactly this and the editor draws the same rows, so an email
 * arrives looking the way it was reviewed. **What only the editor shows is never
 * here:** why a place was picked, a marked name and a banned word are added by
 * `components/newsletters/block-drawing.tsx` around these rows.
 */

const FONT = "font-family:Arial,sans-serif;"
const INK = "#111827"
const QUIET = "#4b5563"
const LINK = "color:#111827;text-decoration:underline;"

/** One stretch of a block, on a line of its own. `place` is the key of the place it shows. */
export type EmailRow = { id: string; place?: string; html: string }

/** Turns a text into HTML with its known names linked. The editor hands in one that marks things too. */
export type DrawWords = (text: string, names: readonly UsedName[]) => string

const words: DrawWords = (text, names) =>
  wordPieces(text, names)
    .map((piece) => (piece.href ? linked(piece.text, piece.href) : escapeHtml(piece.text)))
    .join("")

/** Words that lead to a page, or the words alone when the address is no use in an email. */
export const linked = (text: string, url: string, style = LINK) => linkedHtml(escapeHtml(text), url, style)

/** The same for words that are HTML already. */
function linkedHtml(html: string, url: string, style = LINK) {
  const href = safeLinkUrl(url)
  return href ? `<a href="${escapeHtml(href)}" style="${style}">${html}</a>` : html
}

const table = (inner: string, style = "") =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"${style ? ` style="${style}"` : ""}>${inner}</table>`

const line = (inner: string, style: string) => `<p style="margin:0;${FONT}${style}">${inner}</p>`

function headingRow(heading: string): EmailRow[] {
  const text = heading.trim()
  if (!text) return []
  // The space over and under is on the cell. Outlook drops it from a heading.
  const inner = `<h2 style="margin:0;${FONT}font-size:22px;line-height:1.3;font-weight:bold;color:${INK};">${escapeHtml(text)}</h2>`
  return [{ id: "heading", html: table(`<tr><td style="padding:0 0 14px 0;">${inner}</td></tr>`) }]
}

/** Dark words on a light button and light words on a dark one, whatever colour is picked. */
function wordsOn(background: string) {
  const hex = background.slice(1)
  const full = hex.length === 3 ? hex.replace(/(.)/g, "$1$1") : hex
  const [red = 0, green = 0, blue = 0] = [0, 2, 4].map((at) => Number.parseInt(full.slice(at, at + 2), 16))
  return red * 0.299 + green * 0.587 + blue * 0.114 > 150 ? "#111827" : "#fafafa"
}

/** The email editor's own Button block, smaller: a one-cell table with the colour on the cell, for Outlook. */
function buttonHtml(label: string, url: string, color: string) {
  const href = safeLinkUrl(url)
  if (!href || !label.trim()) return ""
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="display:inline-table;border-collapse:separate;"><tr><td style="background-color:${escapeHtml(color)};border-radius:8px;text-align:center;"><a href="${escapeHtml(href)}" style="display:inline-block;padding:9px 16px;${FONT}font-size:14px;font-weight:bold;line-height:1.2;color:${wordsOn(color)};text-decoration:none;border-radius:8px;">${escapeHtml(label.trim())}</a></td></tr></table>`
}

function photo(place: NewsletterPlace, width: number) {
  const src = safeLinkUrl(place.photo)
  // The photo's own shape is kept. Outlook stretches a photo given both a width and a height.
  const image = `<img src="${escapeHtml(src)}" alt="${escapeHtml(place.name)}" width="${width}" style="display:block;width:100%;max-width:${width}px;height:auto;border:0;border-radius:8px;outline:none;text-decoration:none;" />`
  const href = safeLinkUrl(place.href)
  return href ? `<a href="${escapeHtml(href)}" style="text-decoration:none;">${image}</a>` : image
}

function placeRow(place: NewsletterPlace, content: PlacesContent, draw: DrawWords, grouped: boolean): EmailRow {
  const said = place.words.trim()
  const facts = [grouped && place.day ? place.underDay : place.when, ...place.facts].filter(Boolean)
  const under = [
    content.button ? buttonHtml(content.buttonWords, place.href, content.buttonColor) : "",
    content.calendar && place.calendar ? line(linked("Add to calendar", place.calendar), "font-size:14px;line-height:1.5;") : "",
  ].filter(Boolean)
  const text = [
    line(linked(place.name, place.href, `color:${INK};text-decoration:none;`), `font-size:17px;line-height:1.35;font-weight:bold;color:${INK};`),
    facts.length ? line(escapeHtml(facts.join(", ")), `padding-top:3px;font-size:14px;line-height:1.5;color:${QUIET};`) : "",
    said ? line(draw(said, place.names), "padding-top:4px;font-size:16px;line-height:1.5;color:#333333;") : "",
    ...place.more.map((more) => line(more.href ? linked(more.text, more.href) : escapeHtml(more.text), "padding-top:4px;font-size:14px;line-height:1.5;color:#333333;")),
    ...under.map((each) => `<div style="padding-top:10px;">${each}</div>`),
  ].join("")
  // A place with no photo is words only inside a photo block, never an empty grey box (Part 16).
  const look = content.images && safeLinkUrl(place.photo) ? content.look : "words"
  const html =
    look === "top"
      ? table(`<tr><td style="padding:0 0 12px 0;">${photo(place, 560)}</td></tr><tr><td style="padding:0 0 26px 0;">${text}</td></tr>`)
      : look === "side"
        ? table(`<tr><td width="132" valign="top" style="width:132px;padding:0 16px 22px 0;">${photo(place, 132)}</td><td valign="top" style="padding:0 0 22px 0;">${text}</td></tr>`)
        : table(`<tr><td style="padding:0 0 20px 0;">${text}</td></tr>`)
  return { id: place.key, place: place.key, html }
}

const dayRow = (day: string): EmailRow => ({
  id: `day-${day}`,
  html: table(
    `<tr><td style="padding:0 0 8px 0;border-bottom:1px solid #e5e7eb;">${line(escapeHtml(formatEventDayHeading(day)), `font-size:15px;line-height:1.4;font-weight:bold;color:${INK};`)}</td></tr><tr><td height="14" style="height:14px;line-height:14px;font-size:0;">&nbsp;</td></tr>`
  ),
})

/** A block of places, row by row. */
function placesRows(content: PlacesContent, draw: DrawWords = words, grouped = content.byDay): EmailRow[] {
  if (!content.places.length) return []
  const rows = [...headingRow(content.heading)]
  let day = ""
  // A place put in by hand is first in the block, and still under its own day.
  const places = grouped ? [...content.places].sort((a, b) => a.day.localeCompare(b.day)) : content.places
  for (const place of places) {
    if (grouped && place.day && place.day !== day) {
      day = place.day
      rows.push(dayRow(day))
    }
    rows.push(placeRow(place, content, draw, grouped))
  }
  const all = content.seeAll && content.seeAllWords.trim() && safeLinkUrl(content.seeAllHref)
  if (all) {
    rows.push({ id: "see-all", html: table(`<tr><td style="padding:0 0 4px 0;">${line(linked(content.seeAllWords.trim(), all, `${LINK}font-weight:bold;`), "font-size:15px;line-height:1.5;")}</td></tr>`) })
  }
  return rows
}

function introRows(content: IntroContent, appName: string, draw: DrawWords = words): EmailRow[] {
  const cell = (inner: string, gap: number) => table(`<tr><td style="padding:0 0 ${gap}px 0;">${inner}</td></tr>`)
  const body = "font-size:16px;line-height:1.6;color:#333333;"
  const rows: EmailRow[] = []
  if (content.hello.trim()) {
    rows.push({ id: "hello", html: cell(line(draw(content.hello.trim(), content.names), `font-size:18px;line-height:1.4;font-weight:bold;color:${INK};`), 12) })
  }
  content.paragraphs.forEach((paragraph, index) => {
    if (paragraph.trim()) rows.push({ id: `paragraph-${index}`, html: cell(line(draw(paragraph.trim(), content.names), body), 14) })
  })
  const points = content.points.filter((point) => point.text.trim())
  if (points.length) {
    // Each one is a link already, so a name in it gets no link of its own.
    const names = content.names.filter((name) => !name.href)
    if (content.lead.trim()) rows.push({ id: "lead", html: cell(line(draw(content.lead.trim(), content.names), body), 6) })
    const items = points
      .map((point) => `<li style="margin:0 0 4px 0;">${linkedHtml(draw(point.text, names), point.href)}</li>`)
      .join("")
    rows.push({ id: "points", html: cell(`<ul style="margin:0;padding:0 0 0 22px;${FONT}${body}list-style-type:disc;">${items}</ul>`, 12) })
  }
  if (rows.length && content.signOff.trim()) {
    rows.push({ id: "sign-off", html: cell(line(escapeHtml(`${content.signOff.trim()}, ${appName}`), body), 4) })
  }
  return rows
}

function numbersRows(content: NumbersContent): EmailRow[] {
  const shown = NUMBER_KEYS.flatMap((key) => {
    const count = content.show[key] ? (content.counts[key] ?? 0) : 0
    const { one, many } = NUMBER_LABELS[key]
    return count ? [`<b>${count.toLocaleString("en-US")}</b> ${count === 1 ? one : many}`] : []
  })
  if (!shown.length) return []
  return [
    ...headingRow(content.heading),
    { id: "counts", html: table(`<tr><td style="padding:0 0 4px 0;">${line(shown.join(", "), "font-size:16px;line-height:1.7;color:#333333;")}</td></tr>`) },
  ]
}

function sendUsRows(content: SendUsContent): EmailRow[] {
  const shown = SEND_US_KEYS.flatMap((key) => {
    const link = content.show[key] ? content.links.find((each) => each.key === key) : undefined
    return link && safeLinkUrl(link.href) ? [linked(SEND_US_LABELS[key], link.href)] : []
  })
  if (!shown.length) return []
  return [
    ...headingRow(content.heading),
    ...shown.map((link, index) => ({
      id: `form-${index}`,
      html: table(`<tr><td style="padding:0 0 6px 0;">${line(link, "font-size:16px;line-height:1.5;")}</td></tr>`),
    })),
  ]
}

/** The rows of any Newsletters block, or none when it has nothing to show. */
export function blockRows(kind: NewsletterBlock, value: unknown, appName: string, draw: DrawWords = words): EmailRow[] {
  if (kind === "intro") return introRows(readBlockContent(kind, value), appName, draw)
  if (kind === "numbers") return numbersRows(readBlockContent(kind, value))
  if (kind === "send-us") return sendUsRows(readBlockContent(kind, value))
  const content = readBlockContent(kind, value)
  return placesRows(content, draw, kind === "events" && content.byDay)
}

/** The whole block as it is mailed, or "" to leave it out of the email. */
export function newsletterBlockHtml(kind: NewsletterBlock, value: unknown, appName: string): string {
  const rows = blockRows(kind, value, appName)
  if (!rows.length) return ""
  const { background, space } = readBlockContent(kind, value)
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:${escapeHtml(background)};"><tr><td style="padding:${space}px;">${rows.map((row) => row.html).join("")}</td></tr></table>`
}
