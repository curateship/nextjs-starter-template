import { EmojiWords } from "@/components/video-editor/emoji-words"
import type { EditorClip } from "@/components/video-editor/editor-store"
import { TEXT_SHADOW } from "@/components/video-editor/text-overlay-css"
import { captionWordHighlight } from "@/lib/video/caption-words"
import { hasEmoji } from "@/lib/video/emoji-words"

/**
 * A text clip's words. A caption that lights up word by word has each word in
 * a span of its own, numbered, for the frame loop to colour. The spaces and
 * line breaks between them are kept exactly as typed, so the line wraps the
 * same as the plain text would. A word with an emoji in it is kept whole,
 * because the export never breaks inside a word and a browser would.
 */
export function CaptionText({ clip }: { clip: Pick<EditorClip, "kind" | "text" | "highlightColor" | "wordTimes"> }) {
  const text = clip.text ?? ""
  const lights = captionWordHighlight(clip) !== null
  if (!lights && !hasEmoji(text)) return text
  const shadow = clip.highlightColor ? undefined : TEXT_SHADOW
  let index = 0
  return text.split(/(\s+)/).map((part, at) =>
    !part || /^\s+$/.test(part) ? (
      part
    ) : hasEmoji(part) ? (
      <span key={at} data-word={lights ? index++ : undefined} className="whitespace-nowrap">
        <EmojiWords text={part} shadow={shadow} />
      </span>
    ) : lights ? (
      <span key={at} data-word={index++}>
        {part}
      </span>
    ) : (
      part
    )
  )
}
