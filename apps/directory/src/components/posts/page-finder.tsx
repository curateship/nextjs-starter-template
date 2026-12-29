import * as React from "react"

import { Input } from "@/components/ui/input"
import { ScrollArea } from "@/components/ui/scroll-area"
import { findLinkTargets, type LinkTarget } from "@/lib/api/posts/posts"
import { focusRing } from "@/lib/layout/focus-ring"
import { SEARCH_SETTLE_MS } from "@/lib/nav/list-search"
import { linkAddress } from "@/lib/posts/link-address"
import { cn } from "@/lib/utils"

/**
 * A link box that takes an address or the name of a page on this site (task
 * posts/01, Part 10). It offers only pages visitors can open, and picking one
 * gives its short address, which keeps working when the page is renamed.
 */
export function PageFinder({
  id,
  value,
  problem,
  autoFocus,
  onChange,
  onPick,
  onEnter,
}: {
  id: string
  value: string
  /** The id of the message saying the address is refused, while it is. */
  problem?: string
  autoFocus?: boolean
  onChange: (value: string) => void
  /** A page was picked from the list: its address on this site. */
  onPick: (path: string) => void
  onEnter?: () => void
}) {
  const [found, setFound] = React.useState<{ words: string; pages: LinkTarget[] } | null>(null)
  const words = value.trim()
  // An address needs no looking up, and a name is never one.
  const isName = words.length > 1 && linkAddress(words) === null

  React.useEffect(() => {
    if (!isName) return
    let cancelled = false
    const timer = setTimeout(
      () =>
        findLinkTargets(words).then(
          (pages) => {
            if (!cancelled) setFound({ words, pages })
          },
          // The box still takes an address, so a search that fails only offers nothing.
          () => undefined
        ),
      SEARCH_SETTLE_MS
    )
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [words, isName])

  const pages = isName && found?.words === words ? found.pages : null
  return (
    <div className="grid gap-2">
      <Input
        id={id}
        value={value}
        autoFocus={autoFocus}
        autoComplete="off"
        placeholder="An address, or a page's name"
        aria-invalid={problem ? true : undefined}
        aria-describedby={problem}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== "Enter") return
          event.preventDefault()
          onEnter?.()
        }}
      />
      {pages ? (
        pages.length ? (
          <ScrollArea viewportClassName="max-h-48">
            <ul className="grid gap-0.5" aria-label="Pages on this site">
              {pages.map((page) => (
                <li key={page.path}>
                  <button
                    type="button"
                    className={cn(
                      "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted",
                      focusRing
                    )}
                    onClick={() => onPick(page.path)}
                  >
                    <span className="min-w-0 flex-1 truncate">{page.title}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">{page.type}</span>
                  </button>
                </li>
              ))}
            </ul>
          </ScrollArea>
        ) : (
          <p className="text-xs text-muted-foreground">No page on this site has that name.</p>
        )
      ) : null}
    </div>
  )
}
