import { readFileSync } from "node:fs"
import { createRequire } from "node:module"

import { EMOJI_DROP_EM, EMOJI_SIZE_EM } from "@/lib/video/emoji-words"

/**
 * The picture for each emoji inside words (`workspace/docs/stickers.md`), from
 * two open sets: Google's Noto Emoji, and flag-icons for country flags, which
 * Noto's set leaves out. The export draws these and the editor's preview is
 * handed the same ones, so both show the same emoji.
 */

// Found when needed rather than imported: the sets are 30MB together and must not reach a bundle.
const requireFile = createRequire(import.meta.url)
const readJson = (file: string) => JSON.parse(readFileSync(requireFile.resolve(file), "utf8")) as unknown

type Drawings = { icons: Record<string, { body: string } | undefined> }
type NotoSet = Drawings & { names: Record<string, string | undefined> }

/** A set stays read only while something uses it: Noto's takes 50MB of memory, one emoji a few KB. */
function readWhenNeeded<T extends object>(read: () => T) {
  let held: WeakRef<T> | undefined
  return () => {
    const known = held?.deref()
    if (known) return known
    const set = read()
    held = new WeakRef(set)
    return set
  }
}

const notoSet = readWhenNeeded(
  (): NotoSet => ({
    icons: (readJson("@iconify-json/noto/icons.json") as Drawings).icons,
    names: readJson("@iconify-json/noto/chars.json") as NotoSet["names"],
  })
)
const flagSet = readWhenNeeded(() => readJson("@iconify-json/flag/icons.json") as Drawings)

const FIRST_FLAG_LETTER = 0x1f1e6
const FIRST_TAG_LETTER = 0xe0061
const letter = (offset: number) => String.fromCharCode(97 + offset)

/** Two islands the set files under Saint Helena, which they belong to: Ascension and Tristan da Cunha. */
const FLAG_NAMES: Record<string, string | undefined> = { ac: "sh-ac", ta: "sh-ta" }

/** The flag's name in its set, such as "ca" or "gb-sct", or null for an emoji that is not one. */
function flagName(points: number[]) {
  const letters = points.map((point) => point - FIRST_FLAG_LETTER)
  if (letters.length === 2 && letters.every((offset) => offset >= 0 && offset < 26)) {
    const code = letters.map(letter).join("")
    return FLAG_NAMES[code] ?? code
  }
  // England, Scotland and Wales are a black flag followed by their names in hidden letters.
  const hidden = points.slice(1, -1).map((point) => point - FIRST_TAG_LETTER)
  if (hidden.length === 5 && hidden.every((offset) => offset >= 0 && offset < 26)) {
    const name = hidden.map(letter).join("")
    return `${name.slice(0, 2)}-${name.slice(2)}`
  }
  return null
}

const svg = (viewBox: string, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="128" height="128" viewBox="${viewBox}">${body}</svg>`

function draw(emoji: string) {
  const points = [...emoji].map((character) => character.codePointAt(0)!).filter((point) => point !== 0xfe0e && point !== 0xfe0f)
  const flag = flagName(points)
  if (flag) {
    const body = flagSet().icons[`${flag}-4x3`]?.body
    // 640 by 480 in the middle of the square, with a little room at the sides, and cut at the flag's own edges.
    return body ? svg("0 0 694 694", `<svg x="27" y="107" width="640" height="480" viewBox="0 0 640 480">${body}</svg>`) : null
  }
  const { icons, names } = notoSet()
  const name = names[points.map((point) => point.toString(16).padStart(4, "0")).join("-")]
  const body = name && icons[name]?.body
  return body ? svg("0 0 128 128", body) : null
}

/** Each emoji drawn so far, a few KB apiece. */
const drawn = new Map<string, string | null>()

/** The emoji as an address a page or a drawing can show, or null when neither set has it. */
export function emojiDrawing(emoji: string): string | null {
  const known = drawn.get(emoji)
  if (known !== undefined) return known
  const picture = draw(emoji)
  const address = picture && `data:image/svg+xml;base64,${Buffer.from(picture).toString("base64")}`
  if (drawn.size >= 1_000) drawn.clear()
  drawn.set(emoji, address)
  return address
}

/** An emoji in an export's drawing, its left edge at `x` in a line of words standing on `baseline`. */
export function emojiSvgPart(emoji: string, x: number, baseline: number, fontSize: number) {
  const href = emojiDrawing(emoji)
  if (!href) return ""
  const side = EMOJI_SIZE_EM * fontSize
  const top = baseline - side + EMOJI_DROP_EM * fontSize
  return `<image x="${x.toFixed(2)}" y="${top.toFixed(2)}" width="${side.toFixed(2)}" height="${side.toFixed(2)}" href="${href}"/>`
}
