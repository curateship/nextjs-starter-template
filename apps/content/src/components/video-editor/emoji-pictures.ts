import * as React from "react"

import { EMOJI_DRAWINGS_MAX, loadEmojiDrawings } from "@/lib/api/video/emoji-drawings"
import { splitEmoji } from "@/lib/video/emoji-words"
import type { SocialPen } from "@/lib/video/social-stickers"

/**
 * The export's emoji pictures on the page (`workspace/docs/stickers.md`,
 * "Emoji inside words"), read once each: for words drawn as HTML
 * (emoji-words.tsx) and for the social stickers, which are SVG.
 */

/** Pictures read so far, for the whole page. Null is an emoji the export has no picture for. */
let drawings: ReadonlyMap<string, string | null> = new Map()
/** Emoji asked for, so each is asked for once. One whose read failed is taken off, for the next words to ask again. */
const asked = new Set<string>()
let queue: string[] = []
const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

async function readQueue() {
  const batch = queue.slice(0, EMOJI_DRAWINGS_MAX)
  queue = queue.slice(EMOJI_DRAWINGS_MAX)
  if (queue.length) void readQueue()
  try {
    drawings = new Map([...drawings, ...Object.entries(await loadEmojiDrawings(batch))])
    listeners.forEach((listener) => listener())
  } catch {
    // The browser's own emoji stays in the square meanwhile.
    for (const emoji of batch) asked.delete(emoji)
  }
}

function ask(emoji: string[]) {
  const wanted = [...new Set(emoji)].filter((each) => !asked.has(each))
  if (!wanted.length) return
  for (const each of wanted) asked.add(each)
  // Every layer drawn in the same moment shares one read.
  if (!queue.length) queueMicrotask(() => void readQueue())
  queue.push(...wanted)
}

/** The pictures read so far, asking for any these words need and do not have. A new map each time some land. */
export function useEmojiPictures(text: string) {
  const pictures = React.useSyncExternalStore(subscribe, () => drawings, () => drawings)
  React.useEffect(() => ask(splitEmoji(text).flatMap((part) => (part.emoji ? [part.text] : []))), [text])
  return pictures
}

let ruler: CanvasRenderingContext2D | null = null

/** The page's own measure and pictures, for a social sticker's words, which are drawn as SVG (social-stickers.ts). */
export const PAGE_SOCIAL_PEN: SocialPen = {
  measure: (letters, fontSize) => {
    ruler ??= document.createElement("canvas").getContext("2d")!
    ruler.font = `600 ${fontSize}px Inter`
    return ruler.measureText(letters).width
  },
  emoji: (emoji) => drawings.get(emoji),
}
