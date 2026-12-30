import * as React from "react"
import { XIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { ScrollArea } from "@/components/ui/scroll-area"
import { categoryTreeOrder } from "@/lib/directory/category-tree"

type Category = { id: string; name: string; parentId: string | null }

/** Up to this many are all shown. More get a search box and a short list that scrolls. */
const SHOWN_WHOLE = 12

/**
 * "Where it belongs" on Add your listing: the site's categories to tick, in
 * their groups. With many of them there is a search box over a short list, and
 * what is ticked stands above it, each with a × to take it off, so a search
 * never hides it.
 */
export function CategoryTicks({
  categories,
  chosen,
  disabled,
  noun = "category",
  onChange,
}: {
  categories: Category[]
  chosen: string[]
  disabled: boolean
  noun?: "category" | "area"
  onChange: (chosen: string[]) => void
}) {
  const many = noun === "area" ? "areas" : "categories"
  const [search, setSearch] = React.useState("")
  const rows = React.useMemo(() => categoryTreeOrder(categories), [categories])
  const needle = search.trim().toLowerCase()
  const matches = (category: Category) => category.name.toLowerCase().includes(needle)

  // A match keeps the names of the groups above it, so "Italian" says what it is under.
  const byId = new Map(categories.map((category) => [category.id, category]))
  const above = new Set<string>()
  if (needle) {
    for (const category of categories.filter(matches)) {
      let parent = category.parentId
      while (parent && !above.has(parent)) {
        above.add(parent)
        parent = byId.get(parent)?.parentId ?? null
      }
    }
  }
  const shown = needle ? rows.filter(({ category }) => matches(category) || above.has(category.id)) : rows

  const toggle = (id: string) => onChange(chosen.includes(id) ? chosen.filter((each) => each !== id) : [...chosen, id])

  const list = (
    <ul className="grid gap-2">
      {shown.map(({ category, depth }) => (
        // Under its group, a tick box's width further in.
        <li key={category.id} style={depth ? { paddingLeft: `${depth * 1.5}rem` } : undefined}>
          {needle && !matches(category) ? (
            <span className="text-sm text-muted-foreground">{category.name}</span>
          ) : (
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={chosen.includes(category.id)} disabled={disabled} onCheckedChange={() => toggle(category.id)} />
              {category.name}
            </label>
          )}
        </li>
      ))}
    </ul>
  )
  if (rows.length <= SHOWN_WHOLE) return list

  const ticked = rows.filter(({ category }) => chosen.includes(category.id))
  return (
    <div className="grid gap-3">
      {ticked.length ? (
        <ul aria-label={`Picked ${many}`} className="flex flex-wrap gap-2">
          {ticked.map(({ category }) => (
            <li key={category.id} className="max-w-full">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={disabled}
                className="max-w-full"
                aria-label={`Take off ${category.name}`}
                onClick={() => toggle(category.id)}
              >
                <span className="truncate">{category.name}</span>
                <XIcon />
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      <Input
        type="search"
        value={search}
        disabled={disabled}
        aria-label={`Search ${many}`}
        placeholder={`Search ${many}`}
        onChange={(event) => setSearch(event.target.value)}
        onKeyDown={(event) => {
          // Enter here is "find it", never "send the form".
          if (event.key === "Enter") event.preventDefault()
        }}
      />
      {shown.length ? (
        // The height goes on the scrolling box itself, never its root, or the list spills past the box.
        <ScrollArea className="rounded-lg border" viewportClassName="max-h-72">
          <div className="p-3">{list}</div>
        </ScrollArea>
      ) : (
        <p role="status" className="text-sm text-muted-foreground">
          No {noun} matches.
        </p>
      )}
    </div>
  )
}
