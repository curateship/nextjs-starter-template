import * as React from "react"
import { SearchIcon } from "lucide-react"

import { DashboardToolbarButton, DashboardToolbarSearch } from "@/components/shared/dashboard-toolbar"
import { cn } from "@/lib/utils"

const SEARCH_WAIT_MS = 300

/**
 * A middle panel's search box, always in the header (Tyler, 16 Nov 2026:
 * "move the mass select and search outside", out of the ⋮ it sat in from
 * 6 Nov). Escape empties it. In a header under 1024px wide the box would
 * squeeze the tabs, so it shows as a magnifying glass there and opens into the
 * box, with the cursor in it, while it is used or holds words. It searches 300ms after the last letter, as the
 * shell's does (Travel trips 4, part 13). It was under
 * 672px until the arrows for a week came (Travel features 9, part 94).
 */
export function HeaderSearch({
  name,
  label,
  placeholder,
  value,
  onChange,
}: {
  name: string
  label: string
  placeholder: string
  value: string
  onChange: (value: string) => void
}) {
  const [open, setOpen] = React.useState(false)
  const box = React.useRef<HTMLInputElement>(null)
  React.useEffect(() => {
    if (open) box.current?.focus()
  }, [open])
  const [typed, setTyped] = React.useState(value)
  // The words changed elsewhere, as Clear filters and a saved view do, show in the box.
  const [searched, setSearched] = React.useState(value)
  if (value !== searched) {
    setSearched(value)
    setTyped(value)
  }
  const waiting = React.useRef<ReturnType<typeof setTimeout>>(undefined)
  const search = (next: string, after: number) => {
    setTyped(next)
    clearTimeout(waiting.current)
    waiting.current = setTimeout(() => {
      setSearched(next)
      onChange(next)
    }, after)
  }
  React.useEffect(() => () => clearTimeout(waiting.current), [])
  const showBox = open || Boolean(typed)
  return (
    <>
      <DashboardToolbarSearch
        ref={box}
        className={cn("min-w-0 shrink", !showBox && "@max-5xl:hidden")}
        inputClassName="sm:w-40 lg:w-48"
        name={name}
        aria-label={label}
        placeholder={placeholder}
        value={typed}
        onChange={(event) => search(event.target.value, SEARCH_WAIT_MS)}
        onBlur={() => setOpen(false)}
        onKeyDown={(event) => {
          if (event.key !== "Escape") return
          if (typed) search("", 0)
          setOpen(false)
        }}
      />
      {showBox ? null : (
        <DashboardToolbarButton
          type="button"
          variant="ghost"
          className="hidden w-8 px-0 @max-5xl:inline-flex"
          aria-label={label}
          onClick={() => setOpen(true)}
        >
          <SearchIcon className="size-4" />
        </DashboardToolbarButton>
      )}
    </>
  )
}
