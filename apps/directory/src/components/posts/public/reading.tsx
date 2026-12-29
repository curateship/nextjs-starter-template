import * as React from "react"
import { ListIcon } from "lucide-react"

import { ContentsLinks } from "@/components/posts/public/post-contents"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { ScrollArea } from "@/components/ui/scroll-area"
import { usePublicHeader } from "@/lib/branding"
import type { PostHeading } from "@/lib/posts/post-headings"

/**
 * What follows a reader down a post: the line along the top and, on a phone,
 * the Contents button (task posts/01, Parts 42 and 43). Both work from where
 * the post's words are in the window.
 */

type WordsRef = React.RefObject<HTMLElement | null>

/** Runs `read` whenever the page scrolls, or the words change height as photos arrive. */
function useWordsPosition(words: WordsRef, read: (box: DOMRect) => void) {
  const latest = React.useRef(read)
  React.useLayoutEffect(() => {
    latest.current = read
  })
  React.useEffect(() => {
    const element = words.current
    if (!element) return
    let frame = 0
    const look = () => {
      window.cancelAnimationFrame(frame)
      frame = window.requestAnimationFrame(() => latest.current(element.getBoundingClientRect()))
    }
    look()
    const sizes = new ResizeObserver(look)
    sizes.observe(element)
    window.addEventListener("scroll", look, { passive: true })
    window.addEventListener("resize", look)
    return () => {
      window.cancelAnimationFrame(frame)
      sizes.disconnect()
      window.removeEventListener("scroll", look)
      window.removeEventListener("resize", look)
    }
  }, [words])
}

/**
 * Fills from the start of the words to their end, not the page's end. It is
 * exactly where the reader has scrolled to and never moves by itself.
 */
export function ReadingLine({ words }: { words: WordsRef }) {
  const place = React.useRef<HTMLDivElement>(null)
  const line = React.useRef<HTMLDivElement>(null)
  const { sticky } = usePublicHeader()
  useWordsPosition(words, (box) => {
    // Under the site's bar when it stays on screen. Measured, because the bar
    // grows a line when its menu wraps, and the page's first header is the site's.
    const bar = sticky ? document.querySelector("header")?.getBoundingClientRect().bottom : 0
    place.current?.style.setProperty("top", `${Math.max(0, (bar ?? 0) - 1)}px`)
    const toRead = box.height - window.innerHeight
    // Words that fit the window have nothing to measure.
    const read = toRead <= 0 ? 0 : Math.min(1, Math.max(0, -box.top / toRead))
    line.current?.style.setProperty("transform", `scaleX(${read})`)
  })
  return (
    <div
      ref={place}
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-40 h-0.75 print:hidden"
    >
      <div ref={line} className="h-full origin-left bg-primary" style={{ transform: "scaleX(0)" }} />
    </div>
  )
}

/**
 * A button in the corner of a phone that opens the headings. It shows between
 * the start of the words and their end, and leaves while a sign-up box is on
 * the screen, so it never covers either.
 */
export function PhoneContents({ words, headings }: { words: WordsRef; headings: PostHeading[] }) {
  const [shown, setShown] = React.useState(false)
  const [open, setOpen] = React.useState(false)
  useWordsPosition(words, (box) => {
    const inWords = box.top < window.innerHeight / 2 && box.bottom > window.innerHeight
    const onScreen = [...document.querySelectorAll("[data-newsletter-box]")].some((each) => {
      const place = each.getBoundingClientRect()
      return place.top < window.innerHeight && place.bottom > 0
    })
    setShown(inWords && !onScreen)
  })
  if (!shown && !open) return null
  return (
    <div className="fixed right-4 bottom-4 z-40 lg:hidden print:hidden">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button type="button" className="shadow-lg">
            <ListIcon />
            Contents
          </Button>
        </PopoverTrigger>
        <PopoverContent
          side="top"
          align="end"
          className="w-72"
          // Closing must not pull the page back to the button.
          onCloseAutoFocus={(event) => event.preventDefault()}
        >
          <nav aria-label="Contents">
            <ScrollArea viewportClassName="max-h-[50svh]">
              <ContentsLinks headings={headings} onPick={() => setOpen(false)} />
            </ScrollArea>
          </nav>
        </PopoverContent>
      </Popover>
    </div>
  )
}
