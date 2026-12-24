import * as React from "react"

import { useEmojiPictures } from "@/components/video-editor/emoji-pictures"
import { EMOJI_SLOT_STYLE, hasEmoji, splitEmoji } from "@/lib/video/emoji-words"

/**
 * Words with their emoji drawn as the export draws them
 * (`workspace/docs/stickers.md`, "Emoji inside words"). The video preview, the
 * carousel canvas and the Thumbnail board all draw words through this.
 */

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
  const pictures = useEmojiPictures(text)
  const parts = React.useMemo(() => splitEmoji(text), [text])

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
