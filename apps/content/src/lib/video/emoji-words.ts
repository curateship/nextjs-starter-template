/**
 * Emoji typed inside words (`workspace/docs/stickers.md`, "Emoji inside
 * words"). The export has no colour emoji font it can draw, so every emoji is
 * a small picture from one open set, in the editor's preview and in the export
 * alike. This file says which characters those are and how much room each
 * takes; the pictures come from src/server/video/emoji-drawings.ts.
 */

/** One emoji's square, as a share of the font size: about what the Mac's own emoji take. */
export const EMOJI_SIZE_EM = 1.2
/** How far that square reaches under the line the letters stand on. */
export const EMOJI_DROP_EM = 0.25

/**
 * One emoji, however many code points it is made of, or a character that is
 * an emoji only by choice, typed without its colour marker (✔, ➡). The ones
 * listed are left as letters without the marker, because the faces in
 * src/server/assets draw them. The rest are pictures even with the marker for
 * plain text (U+FE0E), since no face has them. Built at runtime as in
 * stickers.ts: the `v` flag is newer than the compile target, not the runtime.
 */
const EMOJI = new RegExp("((?:\\p{RGI_Emoji}|[\\p{Emoji}--[0-9\\#\\*©®‼⁉™↔↕↖-↙↩↪⏏Ⓜ▪▶◀☀♥⚠❤⬆]])\\u{FE0E}?)", "v")

export type WordsPart = { text: string; emoji: boolean }

/** The words cut wherever an emoji starts or ends, every character kept. */
export function splitEmoji(text: string): WordsPart[] {
  // A pattern with one group puts what it matched at every odd place.
  return text.split(EMOJI).flatMap((part, index) => (part ? [{ text: part, emoji: index % 2 === 1 }] : []))
}

export function hasEmoji(text: string) {
  return EMOJI.test(text)
}

/** How wide some words are when `measure` reads the letters and each emoji takes its square. */
export function widthWithEmoji(text: string, fontSize: number, measure: (letters: string) => number) {
  if (!hasEmoji(text)) return measure(text)
  return splitEmoji(text).reduce((width, part) => width + (part.emoji ? EMOJI_SIZE_EM * fontSize : measure(part.text)), 0)
}

/** An emoji's picture in an SVG, its square's left edge at `x` in a line of words standing on `baseline`. */
export function emojiImage(href: string, x: number, baseline: number, fontSize: number) {
  const side = EMOJI_SIZE_EM * fontSize
  const top = baseline - side + EMOJI_DROP_EM * fontSize
  return `<image x="${x.toFixed(2)}" y="${top.toFixed(2)}" width="${side.toFixed(2)}" height="${side.toFixed(2)}" href="${href}"/>`
}

/**
 * The square an emoji takes on the page. The margins take back all of its
 * height, so a line with an emoji is exactly as tall as one without, as in the
 * export, and the box stands on the letters' line and reaches under it.
 */
export const EMOJI_SLOT_STYLE = {
  display: "inline-block",
  position: "relative",
  width: `${EMOJI_SIZE_EM}em`,
  height: `${EMOJI_SIZE_EM}em`,
  maxWidth: "none",
  marginTop: `${EMOJI_DROP_EM - EMOJI_SIZE_EM}em`,
  marginBottom: `${-EMOJI_DROP_EM}em`,
  verticalAlign: "baseline",
} as const
