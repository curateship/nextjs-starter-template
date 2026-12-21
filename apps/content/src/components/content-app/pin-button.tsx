import { PinIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { PINNED_PIN } from "@/components/content-app/pinned-mark"
import { Hint } from "@/components/video-assets/hint"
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

/**
 * The pin in a table's last column (Tyler, 19 Dec 2026: "Add pinned icon to
 * the action col for tables with pin function", then "its an action
 * icon,clicking it to pin or unpin"): grey, and orange once pinned. One click
 * pins the row to the top, the next takes it off again.
 *
 * For a table whose last column is the shell's own (`CrmTableRow`'s
 * `buttons`). A table drawing its own last column uses `PinButton`.
 */
export function pinRowButton(name: string, pinned: boolean, onPin: () => void) {
  return {
    label: `${pinned ? "Unpin" : "Pin"} ${name}`,
    icon: (
      <Hint label={pinned ? "Unpin" : "Pin to the top"}>
        {/* As big as the button, so the name shows wherever it is pointed at. */}
        <span className="grid size-7 place-items-center">
          <PinIcon className={cn("size-4", pinned ? PINNED_PIN : "text-muted-foreground")} />
        </span>
      </Hint>
    ),
    onPress: () => {
      dropRestOfDoubleClick()
      onPin()
    },
  }
}

export function PinButton({ name, pinned, onPin }: { name: string; pinned: boolean; onPin: () => void }) {
  const { label, icon, onPress } = pinRowButton(name, pinned, onPin)
  return (
    <Button type="button" variant="ghost" size="icon-sm" aria-label={label} onClick={onPress}>
      {icon}
    </Button>
  )
}
