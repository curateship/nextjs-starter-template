import * as React from "react"
import { Loader2Icon } from "lucide-react"

import { ErrorRow } from "@/components/ui/error-row"
import { Input } from "@/components/ui/input"
import { ScrollArea } from "@/components/ui/scroll-area"
import { getNewsletterErrorMessage } from "@/lib/api/newsletters/errors"
import type { PlaceChoice } from "@/lib/api/newsletters/open-draft"
import { focusRing } from "@/lib/layout/focus-ring"
import { SEARCH_SETTLE_MS } from "@/lib/nav/list-search"
import { cn } from "@/lib/utils"

/** A search of the site's records, for Swap, Add a place and Link it (task newsletters/01, Parts 42 and 49). */
export function PlaceSearch({
  label,
  empty,
  busy = false,
  search,
  onPick,
}: {
  label: string
  /** Said when nothing typed finds nothing. */
  empty: string
  busy?: boolean
  search: (words: string) => Promise<PlaceChoice[]>
  onPick: (place: PlaceChoice) => void
}) {
  const [words, setWords] = React.useState("")
  const [found, setFound] = React.useState<{ words: string; places: PlaceChoice[] } | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [tries, setTries] = React.useState(0)
  const searchRef = React.useRef(search)
  React.useEffect(() => {
    searchRef.current = search
  })

  React.useEffect(() => {
    let cancelled = false
    const timer = setTimeout(
      () => {
        searchRef.current(words).then(
          (places) => {
            if (cancelled) return
            setFound({ words: words.trim(), places })
            setError(null)
          },
          (failure: unknown) => {
            if (!cancelled) setError(getNewsletterErrorMessage(failure))
          }
        )
      },
      words ? SEARCH_SETTLE_MS : 0
    )
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [words, tries])

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-2">
      <Input aria-label={label} placeholder="Search by name" value={words} autoComplete="off" onChange={(event) => setWords(event.target.value)} />
      {error ? (
        <ErrorRow
          message={error}
          className="py-3"
          onRetry={() => {
            setError(null)
            setTries((count) => count + 1)
          }}
        />
      ) : found === null ? (
        <div className="grid h-16 place-items-center">
          <Loader2Icon className="size-4 animate-spin text-muted-foreground" />
        </div>
      ) : found.places.length === 0 ? (
        <p className="py-2 text-sm text-muted-foreground">{found.words ? `Nothing on the site matches "${found.words}".` : empty}</p>
      ) : (
        <ScrollArea className="max-h-72">
          <ul className="grid gap-1">
            {found.places.map((place) => (
              <li key={place.key}>
                <button
                  type="button"
                  disabled={busy}
                  className={cn("flex w-full min-w-0 cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted disabled:opacity-50", focusRing)}
                  onClick={() => onPick(place)}
                >
                  {place.photo ? <img src={place.photo} alt="" loading="lazy" className="size-9 shrink-0 rounded-md object-cover" /> : null}
                  <span className="grid min-w-0 flex-1">
                    <span className="truncate">{place.name}</span>
                    <span className="truncate text-xs text-muted-foreground">{[place.when, ...place.facts].filter(Boolean).join(", ")}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </ScrollArea>
      )}
    </div>
  )
}
