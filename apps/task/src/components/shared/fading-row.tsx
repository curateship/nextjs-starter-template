import * as React from "react"

import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area"

const FADE = "1.75rem"
/** The fade in pixels, which an open tab stays clear of. */
const CLEAR = 32

/**
 * A row that slides sideways when it runs out of room, and fades at the edge
 * there is more behind (Tyler's polish pick, 1 Jan 2027: "Show there are more
 * tabs"). The fade goes once it has been slid to that end. `showing` names the tab
 * that is open: when it changes, the row slides until that tab is in sight.
 */
export function FadingRow({ children, showing, ...props }: React.ComponentProps<typeof ScrollArea> & { showing?: string }) {
  const ref = React.useRef<HTMLDivElement>(null)
  React.useEffect(() => {
    const box = ref.current?.querySelector<HTMLElement>("[data-slot=scroll-area-viewport]")
    if (!box || typeof ResizeObserver === "undefined") return
    // Written straight to the element: a slide would otherwise redraw the row at every step.
    const look = () => {
      const before = box.scrollLeft > 1
      const after = box.scrollLeft + box.clientWidth < box.scrollWidth - 1
      box.style.maskImage =
        before || after
          ? `linear-gradient(to right, ${before ? "transparent" : "black"}, black ${FADE}, black calc(100% - ${FADE}), ${after ? "transparent" : "black"})`
          : ""
    }
    look()
    box.addEventListener("scroll", look, { passive: true })
    const watch = new ResizeObserver(look)
    watch.observe(box)
    if (box.firstElementChild?.firstElementChild) watch.observe(box.firstElementChild.firstElementChild)
    return () => {
      box.removeEventListener("scroll", look)
      watch.disconnect()
    }
  }, [])
  React.useEffect(() => {
    const box = ref.current?.querySelector<HTMLElement>("[data-slot=scroll-area-viewport]")
    const tab = showing === undefined ? null : box?.querySelector<HTMLElement>("[data-state=active]")
    if (!box || !tab) return
    const [row, open] = [box.getBoundingClientRect(), tab.getBoundingClientRect()]
    if (open.right > row.right - CLEAR) box.scrollLeft += open.right - row.right + CLEAR
    else if (open.left < row.left + CLEAR) box.scrollLeft += open.left - row.left - CLEAR
  }, [showing])
  return (
    <ScrollArea ref={ref} {...props}>
      {children}
      <ScrollBar orientation="horizontal" />
    </ScrollArea>
  )
}
