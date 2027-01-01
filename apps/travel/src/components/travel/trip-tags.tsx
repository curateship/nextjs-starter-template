import * as React from "react"
import { PlusIcon } from "lucide-react"

import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ScrollArea } from "@/components/ui/scroll-area"
import { dropdownRow } from "@/lib/layout/dropdown-look"
import { focusRingInset } from "@/lib/layout/focus-ring"
import { MAX_TAG_LENGTH } from "@/lib/travel/rules"
import { hasTag, onePerTag } from "@/lib/travel/tags"
import { cn } from "@/lib/utils"

/**
 * A trip's tags: every tag in use, ticked where this trip has it, under a box
 * that finds one or adds a new one (Travel trips 4, part 15, in place of a box
 * with commas). Each tick saves by itself, in the order they were clicked, so
 * two quick ones never undo each other. A refused save ticks it back.
 */
export function TagTicks({
  tags,
  inUse,
  onSave,
}: {
  tags: readonly string[]
  /** Every tag on the person's trips. */
  inUse: readonly string[]
  /** Resolves false when the save was refused, having said why. */
  onSave: (tags: string[]) => Promise<boolean>
}) {
  const [typed, setTyped] = React.useState("")
  const [picked, setPicked] = React.useState<string[] | null>(null)
  // The trip's own first, in the order they stood as it opened, so a tick never moves a row.
  const [listed] = React.useState(() => onePerTag([...tags, ...inUse]))
  const queue = React.useRef<Promise<unknown>>(Promise.resolve())
  const latest = React.useRef(0)
  const now = picked ?? tags
  const rows = onePerTag([...listed, ...now])
  const words = typed.replace(/\s+/g, " ").trim()
  const shown = words ? rows.filter((tag) => tag.toLowerCase().includes(words.toLowerCase())) : rows
  const isNew = words !== "" && !hasTag(rows, words)

  function change(next: string[]) {
    setPicked(next)
    const mine = ++latest.current
    queue.current = queue.current.then(async () => {
      await onSave(next)
      // A transition, like the router's own, so the old ticks never flash before the reload is drawn.
      if (latest.current === mine) React.startTransition(() => setPicked(null))
    })
  }
  const toggle = (tag: string) => change(hasTag(now, tag) ? now.filter((each) => !hasTag([each], tag)) : [...now, tag])
  /** Enter adds what is typed, or ticks the tag it names. */
  function add() {
    if (!words) return
    const tag = rows.find((each) => hasTag([each], words)) ?? words
    if (!hasTag(now, tag)) change([...now, tag])
    setTyped("")
  }

  return (
    <>
      <div className="shrink-0 border-b p-2">
        <Label htmlFor="trip-tags" className="sr-only">
          Find or add a tag
        </Label>
        <Input
          id="trip-tags"
          value={typed}
          // A comma would read as two tags.
          onChange={(event) => setTyped(event.target.value.replaceAll(",", ""))}
          maxLength={MAX_TAG_LENGTH}
          placeholder="Find or add a tag"
          autoFocus
          onKeyDown={(event) => {
            if (event.key !== "Enter") return
            event.preventDefault()
            add()
          }}
        />
      </div>
      <ScrollArea className="min-h-0" viewportClassName="max-h-60">
        <div className="grid p-1.5" role="group" aria-label="Tags">
          {shown.map((tag) => (
            <label key={tag} className={cn(dropdownRow, "gap-2")}>
              <Checkbox checked={hasTag(now, tag)} onCheckedChange={() => toggle(tag)} />
              <span className="min-w-0 truncate">{tag}</span>
            </label>
          ))}
          {isNew ? (
            <button type="button" className={cn(dropdownRow, "gap-2", focusRingInset)} onClick={add}>
              <PlusIcon className="size-4 text-muted-foreground" />
              <span className="min-w-0 truncate">Add &ldquo;{words}&rdquo;</span>
            </button>
          ) : null}
          {shown.length || isNew ? null : <p className="px-1.5 py-1 text-sm text-muted-foreground">No tags yet.</p>}
        </div>
      </ScrollArea>
    </>
  )
}
