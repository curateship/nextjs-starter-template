import * as React from "react"
import { PinIcon, type LucideIcon, type LucideProps } from "lucide-react"

import type { RecordAction } from "@/components/shared/record-footer"
import { PINNED_PIN } from "@/components/content-app/pinned-mark"
import { cn } from "@/lib/utils"

/**
 * The pinned row moves at once, so a double click's second half lands on the row now under the pointer: it pinned
 * that one too, or opened a draft's editor in Content's List. Dropped here, wherever it lands, until the next first click.
 */
function dropRestOfDoubleClick() {
  const drop = (event: MouseEvent) => {
    if (event.detail > 1) return event.stopPropagation()
    window.removeEventListener("click", drop, true)
    window.removeEventListener("dblclick", drop, true)
  }
  window.addEventListener("click", drop, true)
  window.addEventListener("dblclick", drop, true)
}

const OrangePin: LucideIcon = React.forwardRef<SVGSVGElement, LucideProps>(function OrangePin({ className, ...props }, ref) {
  return <PinIcon ref={ref} className={cn(className, PINNED_PIN)} {...props} />
})

/**
 * Pin and Unpin for a list on `RecordsList` (Tyler, 19 Dec 2026: "its an action icon,clicking it to pin or
 * unpin"). Its row draws the icon when its `rowIcons` has "pin": grey, and orange once pinned.
 */
export const pinAction = (pinned: boolean, onPin: () => void): RecordAction => ({
  tick: "pin",
  label: pinned ? "Unpin" : "Pin",
  icon: pinned ? OrangePin : PinIcon,
  act: () => {
    dropRestOfDoubleClick()
    onPin()
  },
})
