import * as React from "react"
import { CheckIcon, Loader2Icon, PlusIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { ScrollArea } from "@/components/ui/scroll-area"
import { focusRing } from "@/lib/layout/focus-ring"
import { SEARCH_SETTLE_MS } from "@/lib/nav/list-search"
import { cn } from "@/lib/utils"

/** A button that searches the site's own records by name, for adding one to a list: "Add a post", "Add a person". */
export function FindRecord<Found extends { id: string }>({
  id,
  open,
  onOpenChange,
  busy,
  picked,
  find,
  onPick,
  nameOf,
  note,
  nothing,
  noMatch,
  words,
  message,
  footer,
}: {
  id: string
  open: boolean
  onOpenChange: (open: boolean) => void
  busy: boolean
  /** The ones already in the list, ticked and not offered again. */
  picked: string[]
  find: (query: string) => Promise<Found[]>
  onPick: (found: Found) => void
  nameOf: (found: Found) => string
  /** The small line under a name. */
  note: (found: Found, picked: boolean) => string
  /** With nothing typed and nothing to offer. */
  nothing: string
  /** With words typed that match nobody. */
  noMatch: string
  /** The button, the box's label and its example. */
  words: { add: string; label: string; placeholder: string }
  message: (error: unknown) => string
  /** Under the list: what to do when it isn't there, given the words typed. */
  footer?: (query: string) => React.ReactNode
}) {
  const [query, setQuery] = React.useState("")
  const [results, setResults] = React.useState<Found[] | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [tries, setTries] = React.useState(0)
  const latest = React.useRef({ find, message })
  React.useLayoutEffect(() => {
    latest.current = { find, message }
  })

  React.useEffect(() => {
    if (!open) return
    let cancelled = false
    const timer = setTimeout(
      () =>
        latest.current.find(query).then(
          (found) => {
            if (cancelled) return
            setResults(found)
            setError(null)
          },
          (failure: unknown) => {
            if (!cancelled) setError(latest.current.message(failure))
          }
        ),
      query ? SEARCH_SETTLE_MS : 0
    )
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [open, query, tries])

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" size="sm" className="w-fit" disabled={busy}>
          <PlusIcon className="size-4" />
          {words.add}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-80 p-3" align="start" collisionPadding={8}>
        <div className="grid gap-2">
          <Label htmlFor={id}>{words.label}</Label>
          <Input id={id} value={query} placeholder={words.placeholder} onChange={(event) => setQuery(event.target.value)} />
          {error ? (
            <ErrorRow
              message={error}
              className="py-3"
              onRetry={() => {
                setError(null)
                setResults(null)
                setTries((count) => count + 1)
              }}
            />
          ) : results === null ? (
            <div className="flex h-16 items-center justify-center">
              <Loader2Icon className="size-4 animate-spin text-muted-foreground" />
            </div>
          ) : results.length === 0 ? (
            <p className="py-2 text-sm text-muted-foreground">
              {query.trim() ? noMatch : nothing}
            </p>
          ) : (
            <ScrollArea viewportClassName="max-h-64">
              <ul className="grid gap-1">
                {results.map((record) => {
                  const inIt = picked.includes(record.id)
                  return (
                    <li key={record.id}>
                      <button
                        type="button"
                        disabled={inIt || busy}
                        className={cn(
                          "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted disabled:pointer-events-none disabled:opacity-60",
                          focusRing
                        )}
                        onClick={() => onPick(record)}
                      >
                        <CheckIcon className={cn("size-4 shrink-0", !inIt && "invisible")} aria-hidden />
                        <span className="grid min-w-0 flex-1">
                          <span className="truncate">{nameOf(record)}</span>
                          <span className="truncate text-xs text-muted-foreground">{note(record, inIt)}</span>
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </ScrollArea>
          )}
          {footer?.(query)}
        </div>
      </PopoverContent>
    </Popover>
  )
}
