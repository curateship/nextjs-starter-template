import * as React from "react"

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { focusRingInset } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"

/**
 * A name written in place, in the heading it stands in: a program's or a
 * workout's. It is as wide as its words and is cut with
 * "…" where the heading runs out, and then says the whole of itself while
 * pointed at. Click it and type: Enter or leaving it saves, Escape puts it
 * back, and an emptied name goes back to the saved one. A refused save keeps
 * what was typed and the error toast says why.
 */
export function NameInPlace({
  value,
  maxLength,
  readOnly,
  autoFocus = false,
  className,
  onSave,
}: {
  value: string
  maxLength: number
  readOnly: boolean
  /** Ready to be typed over at once, as a workout just made is. */
  autoFocus?: boolean
  className?: string
  /** Resolves false when the save was refused, so the typed name stays. */
  onSave: (name: string) => Promise<boolean>
}) {
  const [draft, setDraft] = React.useState<string | null>(null)
  const [telling, setTelling] = React.useState(false)
  const box = React.useRef<HTMLInputElement>(null)
  const cut = () => box.current !== null && box.current !== document.activeElement && box.current.scrollWidth > box.current.clientWidth
  async function commit() {
    const name = (draft ?? "").replace(/\s+/g, " ").trim()
    if (draft === null || !name || name === value) {
      setDraft(null)
      return
    }
    if (await onSave(name)) setDraft(null)
  }
  return (
    <Tooltip open={telling} onOpenChange={(next) => setTelling(next && cut())}>
      <TooltipTrigger asChild>
        <input
          ref={box}
          aria-label="Name"
          value={draft ?? value}
          maxLength={maxLength}
          readOnly={readOnly}
          autoFocus={autoFocus}
          onFocus={(event) => (autoFocus ? event.currentTarget.select() : undefined)}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={() => void commit()}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault()
              event.currentTarget.blur()
            }
            if (event.key === "Escape" && draft !== null) {
              event.preventDefault()
              event.stopPropagation()
              setDraft(null)
            }
          }}
          // The heading's own words, not a box: grey while pointed at or typed in, as the details' lines are, with
          // the keyboard ring drawn inside so the header never cuts it off.
          className={cn(
            "h-8 max-w-full min-w-0 truncate rounded-md bg-transparent px-1.5 [font:inherit] [field-sizing:content] outline-none",
            !readOnly && "hover:bg-muted focus:bg-muted",
            focusRingInset,
            className
          )}
        />
      </TooltipTrigger>
      <TooltipContent className="block max-w-64">{value}</TooltipContent>
    </Tooltip>
  )
}
