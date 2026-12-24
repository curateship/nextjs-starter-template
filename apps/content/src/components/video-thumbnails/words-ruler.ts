import { letterSpacingOf, lineHeightOf } from "@/lib/video/carousel-text"
import { EMOJI_SLOT_STYLE, splitEmoji } from "@/lib/video/emoji-words"
import { requireTextFont } from "@/lib/video/text-fonts"
import type { WordsRuler } from "@/lib/video/thumbnail-words-box"
import type { ThumbnailText } from "@/lib/video/thumbnails"

/**
 * Measures a words layer by laying it out on the page, out of sight, with the
 * board's own text settings at full size (slide-layer.tsx), so lines break
 * where the board breaks them.
 */
export const measureWordsOnPage: WordsRuler = (layer, limit) => {
  const font = requireTextFont(layer.fontId)
  const node = document.createElement("div")
  Object.assign(node.style, {
    position: "absolute",
    left: "-99999px",
    top: "0",
    visibility: "hidden",
    width: "max-content",
    maxWidth: `${limit}px`,
    fontFamily: font.family,
    fontSize: `${layer.fontSize}px`,
    fontWeight: String(font.weight),
    lineHeight: String(lineHeightOf(layer)),
    letterSpacing: `${letterSpacingOf(layer)}em`,
    whiteSpace: "pre-wrap",
    overflowWrap: "break-word",
  })
  // A page leaves out an empty last line; the zero-width space gives it its height.
  const text = !layer.text || layer.text.endsWith("\n") ? `${layer.text}\u200b` : layer.text
  node.append(
    ...splitEmoji(text).map((part) => {
      if (!part.emoji) return part.text
      const slot = document.createElement("span")
      Object.assign(slot.style, EMOJI_SLOT_STYLE)
      return slot
    })
  )
  document.body.append(node)
  const box = node.getBoundingClientRect()
  const range = document.createRange()
  range.selectNodeContents(node)
  const right = Math.max(box.left, ...[...range.getClientRects()].map((line) => line.right))
  node.remove()
  return {
    width: Math.min(limit, right - box.left),
    lines: Math.max(1, Math.round(box.height / (lineHeightOf(layer) * layer.fontSize))),
  }
}

/**
 * Waits for the layers' typefaces when one is not on the page yet, or null
 * when all are. Words measured before then are measured in a stand-in face.
 */
export function wordsFontsLoading(layers: ThumbnailText[]): Promise<unknown> | null {
  const waits = layers.flatMap((layer) => {
    const font = requireTextFont(layer.fontId)
    // Inter's family is a CSS variable, which only a real element turns into a name.
    const node = document.createElement("span")
    node.style.fontFamily = font.family
    document.body.append(node)
    const face = `${font.weight} 100px ${getComputedStyle(node).fontFamily}`
    node.remove()
    try {
      return document.fonts.check(face, layer.text) ? [] : [document.fonts.load(face, layer.text)]
    } catch {
      return []
    }
  })
  return waits.length ? Promise.allSettled(waits) : null
}
