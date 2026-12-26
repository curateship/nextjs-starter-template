import type * as React from "react"

import type { EditorClip } from "@/components/video-editor/editor-store"
import { requireTextFont } from "@/lib/video/text-fonts"
import { TEXT_LINE_HEIGHT, TEXT_WRAP_WIDTH, textOutlineCss } from "@/lib/video/text-lines"

/** The soft shadow under words with no block of colour behind them. */
export const TEXT_SHADOW = "0 2px 12px rgba(0,0,0,0.45)"

/**
 * Where a text clip's words sit on the stage and how they look: anchored at
 * their middle, wrapping at 90% of the frame (less when a caption was fitted
 * into a platform's safe box), and scaled from the 1080-tall design space.
 * Every text clip uses it, and so do Captions' sample line and the end screen
 * backdrop's words.
 */
export function textOverlayCss(clip: Partial<EditorClip>, textScale: number): React.CSSProperties {
  const font = requireTextFont(clip.fontId)
  return {
    maxWidth: `${(clip.wrapWidth ?? TEXT_WRAP_WIDTH) * 100}%`,
    left: `${(clip.x ?? 0.5) * 100}%`,
    top: `${(clip.y ?? 0.5) * 100}%`,
    transform: "translate(-50%, -50%)",
    color: clip.color ?? "#ffffff",
    fontFamily: font.family,
    fontWeight: font.weight,
    fontSize: (clip.fontSize ?? 80) * textScale,
    lineHeight: TEXT_LINE_HEIGHT,
    ...textOutlineCss(clip.strokeColor, clip.strokeWidth, textScale),
    // A block of colour behind the words. With one, the shadow goes
    // — boxed text should read like a sticker, not a drop shadow.
    backgroundColor: clip.highlightColor,
    padding: clip.highlightColor ? "0.2em 0.45em" : undefined,
    borderRadius: clip.highlightColor ? "0.14em" : undefined,
    textShadow: clip.highlightColor ? undefined : TEXT_SHADOW,
  }
}
