import * as React from "react"
import { ListChecksIcon, SearchIcon } from "lucide-react"

import { DashboardToolbarButton, DashboardToolbarSearch } from "@/components/shared/dashboard-toolbar"
import { NARROW_SEARCH, NARROW_SQUARE, NARROW_WORD, type TaskHeaderNarrow } from "@/lib/project/task-header-look"
import { cn } from "@/lib/utils"

/**
 * The search box, always in the header (Tyler, 16 Nov 2026: "move the mass
 * select and search outside", out of the ⋮ they sat in since 6 Nov). Escape
 * empties it. In a header under 672px wide, as on a phone, the box would
 * squeeze the tabs to nothing, so it shows as a magnifying glass there and
 * opens into the box while it is used or holds words.
 */
export function TaskSearchBox({
  value,
  onChange,
  narrow = "normal",
  what = "tasks",
}: {
  value: string
  onChange: (value: string) => void
  narrow?: TaskHeaderNarrow
  /** What it searches, for its words: a project's Files tab has one too. */
  what?: "tasks" | "files"
}) {
  const [open, setOpen] = React.useState(false)
  const box = React.useRef<HTMLInputElement>(null)
  React.useEffect(() => {
    if (open) box.current?.focus()
  }, [open])
  const showBox = open || Boolean(value)
  return (
    <>
      <DashboardToolbarSearch
        ref={box}
        className={cn("min-w-0 shrink", !showBox && "@max-2xl:hidden")}
        // The clear button's room on the right is kept only once there are words to clear.
        inputClassName={cn(NARROW_SEARCH[narrow], !value && "pr-2")}
        name={`${what}-search`}
        aria-label={what === "tasks" ? "Search tasks by title and notes" : "Search files by name, task or person"}
        placeholder={`Search ${what}`}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onBlur={() => setOpen(false)}
        onKeyDown={(event) => {
          if (event.key !== "Escape") return
          if (value) onChange("")
          setOpen(false)
        }}
      />
      {showBox ? null : (
        <DashboardToolbarButton
          type="button"
          variant="ghost"
          className="hidden w-8 px-0 @max-2xl:inline-flex"
          aria-label={`Search ${what}`}
          onClick={() => setOpen(true)}
        >
          <SearchIcon className="size-4" />
        </DashboardToolbarButton>
      )}
    </>
  )
}

/**
 * Mass select, right after the search box: an icon and the word Select,
 * pressed while on ("Hide select" to a screen reader). In a narrow header
 * the word drops and the icon stays.
 */
export function TaskSelectButton({
  on,
  onToggle,
  narrow = "normal",
}: {
  on: boolean
  onToggle: () => void
  narrow?: TaskHeaderNarrow
}) {
  return (
    <DashboardToolbarButton
      type="button"
      variant="outline"
      aria-pressed={on}
      aria-label={on ? "Hide select" : "Mass select"}
      className={cn(NARROW_SQUARE[narrow], on && "bg-muted")}
      onClick={onToggle}
    >
      <ListChecksIcon className="size-4" />
      <span className={NARROW_WORD[narrow]}>Select</span>
    </DashboardToolbarButton>
  )
}
