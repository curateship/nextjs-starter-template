import * as React from "react"
import { CheckIcon, PlusIcon, SearchIcon } from "lucide-react"

import { ScrollArea } from "@/components/ui/scroll-area"
import { focusRingInset } from "@/lib/layout/focus-ring"
import { LIMITS } from "@/lib/project/rules"
import { cn } from "@/lib/utils"

type Row = { value: string | null; label: string; isNew?: boolean }

/** What the picker names: a project's client, or its category (Misc 5, 2 Nov 2026). */
const WORDS = {
  client: { none: "No client", find: "Find or type a client", list: "Clients", max: LIMITS.clientName },
  category: { none: "No category", find: "Find or type a category", list: "Categories", max: LIMITS.categoryName },
} as const

/**
 * A project's client or category, as what drops from its row in Project
 * settings and its cell in the Projects table: picked from the names already
 * used, or typed new. Typing a name the list doesn't have offers "Use "Hart
 * Dental"" first, and Enter takes the first row. Picking a name that differs
 * only in capitals takes the one already used, so one name never splits into
 * two groups.
 */
export function ClientChoices({
  kind,
  value,
  names,
  onPick,
}: {
  kind: keyof typeof WORDS
  value: string | null
  /** The names to pick from. */
  names: string[]
  onPick: (name: string | null) => void
}) {
  const [search, setSearch] = React.useState("")
  const words = WORDS[kind]

  const typed = search.trim().slice(0, words.max)
  const needle = typed.toLowerCase()
  const known = names.find((name) => name.toLowerCase() === needle)
  const rows: Row[] = [
    ...(typed && !known ? [{ value: typed, label: `Use "${typed}"`, isNew: true }] : []),
    ...(needle ? [] : [{ value: null, label: words.none }]),
    ...names.filter((name) => !needle || name.toLowerCase().includes(needle)).map((name) => ({ value: name, label: name })),
  ]

  return (
    <div className="w-72 max-w-full">
      <div className="flex items-center gap-2 border-b px-3">
        <SearchIcon className="size-4 shrink-0 text-muted-foreground" />
        <input
          value={search}
          maxLength={words.max}
          onChange={(event) => setSearch(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && rows[0]) {
              event.preventDefault()
              onPick(rows[0].value)
            }
          }}
          placeholder={words.find}
          aria-label={words.find}
          className="h-9 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
        />
      </div>
      <ScrollArea className="max-h-60">
        <div role="listbox" aria-label={words.list} className="grid gap-0.5 p-1">
          {rows.map((row) => {
            const selected = !row.isNew && row.value === value
            return (
              <button
                key={`${row.isNew ? "new:" : ""}${row.value ?? ""}`}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => onPick(row.value)}
                className={cn(
                  "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm outline-none hover:bg-accent hover:text-accent-foreground",
                  focusRingInset
                )}
              >
                {row.isNew ? (
                  <PlusIcon className="size-4 shrink-0 text-muted-foreground" />
                ) : (
                  <CheckIcon className={cn("size-4 shrink-0", selected ? "opacity-100" : "opacity-0")} />
                )}
                <span className={cn("truncate", row.value === null && "text-muted-foreground")}>{row.label}</span>
              </button>
            )
          })}
        </div>
      </ScrollArea>
    </div>
  )
}
