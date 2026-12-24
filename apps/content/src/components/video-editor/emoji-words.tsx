import * as React from "react"

import { EMOJI_DRAWINGS_MAX, loadEmojiDrawings } from "@/lib/api/video/emoji-drawings"
import { EMOJI_SLOT_STYLE, hasEmoji, splitEmoji } from "@/lib/video/emoji-words"

/**
 * Words with their emoji drawn as the export draws them
 * (`workspace/docs/stickers.md`, "Emoji inside words"). The video preview, the
 * carousel canvas and the Thumbnail board all draw words through this.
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

export function EmojiWords({
  text,
  hidden = false,
  shadow,
}: {
  text: string
  /** Leaves the squares empty: a pass that only draws what is behind or round the letters. */
  hidden?: boolean
  /** The words' own shadow, which CSS gives letters and not pictures. */
  shadow?: string
}) {
  return hasEmoji(text) ? <Drawn text={text} hidden={hidden} shadow={shadow} /> : text
}

function Drawn({ text, hidden, shadow }: { text: string; hidden: boolean; shadow?: string }) {
  const pictures = React.useSyncExternalStore(subscribe, () => drawings, () => drawings)
  const parts = React.useMemo(() => splitEmoji(text), [text])
  React.useEffect(() => ask(parts.flatMap((part) => (part.emoji ? [part.text] : []))), [parts])

  return parts.map((part, index) => {
    if (!part.emoji) return part.text
    const picture = pictures.get(part.text)
    if (picture && !hidden) {
      return (
        <img
          key={index}
          src={picture}
          alt={part.text}
          draggable={false}
          style={{ ...EMOJI_SLOT_STYLE, filter: shadow ? `drop-shadow(${shadow})` : undefined }}
        />
      )
    }
    return (
      <span key={index} style={EMOJI_SLOT_STYLE}>
        {/* Out of the line's layout, so the square is the same before the picture lands. */}
        {picture === undefined && !hidden ? (
          <span className="absolute inset-0 grid place-items-center leading-none">{part.text}</span>
        ) : null}
      </span>
    )
  })
}
