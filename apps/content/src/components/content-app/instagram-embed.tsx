import * as React from "react"

import { cn } from "@/lib/utils"

const INSTAGRAM = "https://www.instagram.com"
/** Instagram draws a post no narrower than this, so in a smaller panel the whole frame is drawn at it and shrunk to fit. */
const NARROWEST = 250
/** What Instagram adds around a post's picture, which it draws 4 by 5: its header, its buttons, its likes and the comment line. */
const AROUND_PICTURE = 208
/** A height past this is not one post's. */
const TALLEST = 3_000

/** The height Instagram's embed says it needs (its MEASURE message), or null for any other message. */
function askedHeight(data: unknown): number | null {
  if (typeof data !== "string") return null
  try {
    const message = JSON.parse(data) as { type?: unknown; details?: { height?: unknown } } | null
    const height = message?.type === "MEASURE" ? message.details?.height : null
    return typeof height === "number" && height > 0 && height <= TALLEST ? Math.ceil(height) : null
  } catch {
    return null
  }
}

/**
 * A post in Instagram's own embed, which costs no reading account a post. The
 * frame is as tall as Instagram says the post needs, so it never scrolls
 * inside itself and nothing is cut off (Tyler, 24 Dec 2026: "fix the frame
 * ui"). Until Instagram says, it is given the height it usually asks for.
 */
export function InstagramEmbed({ code, kind, title, className }: { code: string; kind: "reel" | "p"; title: string; className?: string }) {
  const box = React.useRef<HTMLDivElement>(null)
  const frame = React.useRef<HTMLIFrameElement>(null)
  const [width, setWidth] = React.useState<number | null>(null)
  const [asked, setAsked] = React.useState<number | null>(null)

  React.useLayoutEffect(() => {
    const element = box.current
    if (!element) return
    const measure = () => setWidth(element.clientWidth || null)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  React.useEffect(() => {
    function hear(event: MessageEvent) {
      if (event.origin !== INSTAGRAM || event.source !== frame.current?.contentWindow) return
      const height = askedHeight(event.data)
      if (height !== null) setAsked(height)
    }
    window.addEventListener("message", hear)
    return () => window.removeEventListener("message", hear)
  }, [])

  const drawn = Math.max(width ?? NARROWEST, NARROWEST)
  const scale = width === null ? 1 : width / drawn
  const height = asked ?? Math.round(drawn * 1.25) + AROUND_PICTURE

  return (
    <div className={cn("mx-auto w-full max-w-[400px] overflow-hidden bg-white", className)}>
      <div ref={box} style={{ height: height * scale }}>
        <iframe
          ref={frame}
          src={`${INSTAGRAM}/${kind}/${encodeURIComponent(code)}/embed/`}
          title={title}
          allow="autoplay; clipboard-write; encrypted-media; picture-in-picture"
          allowFullScreen
          // As Instagram's own embed script sets it: a scrollbar would narrow the post and change the height it asks for.
          scrolling="no"
          className="block origin-top-left border-0"
          style={{ width: drawn, height, transform: scale < 1 ? `scale(${scale})` : undefined }}
        />
      </div>
    </div>
  )
}
