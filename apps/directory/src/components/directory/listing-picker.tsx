import * as React from "react"
import { CheckIcon, Loader2Icon, PlusIcon, ReplaceIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { ScrollArea } from "@/components/ui/scroll-area"
import {
  findListingChoices,
  getPostErrorMessage,
  type ListingChoice,
} from "@/lib/api/posts/posts"
import { DIRECTORY_LISTING_STATUS_LABELS } from "@/lib/directory/listing-status"
import { focusRing } from "@/lib/layout/focus-ring"
import { SEARCH_SETTLE_MS } from "@/lib/nav/list-search"
import { cn } from "@/lib/utils"

/**
 * A button that opens a search-as-you-type list of this site's listings. The
 * post editor's "Listing card" and the event window's "Pick a listing" both
 * use it. A draft or closed listing is offered and marked, so the admin knows
 * a visitor will not see it in a list.
 */
export function ListingPicker({
  label,
  button,
  inputId,
  size,
  disabled,
  onPick,
  picked,
  changes = false,
  defaultOpen = false,
  find = findListingChoices,
}: {
  /** The button's words, like "Listing card". */
  label: string
  /** The button's own id and marks, for a form that points at it. */
  button?: Pick<React.ComponentProps<"button">, "id" | "aria-invalid" | "aria-describedby">
  /** The search box's id, unique on the page. */
  inputId: string
  size?: "sm" | "default"
  disabled?: boolean
  onPick: (listing: ListingChoice) => void
  /**
   * Picks many: the list stays open with what was typed, ticks what is
   * already in, and a click on a ticked one hands it back through `onPick`
   * too (Tyler, 14 Dec 2026, of the ballot: "selecting a venue should not make
   * evrything else disapear"). Left out, one pick closes the list.
   */
  picked?: { ids: string[]; /** Why no more can go in, or null. */ full: string | null }
  /** A pick replaces the listing already there, so the button's icon is not the plus that means "add". */
  changes?: boolean
  /** Opens the list at once, for a card just added that has no listing yet. */
  defaultOpen?: boolean
  /** Where the list comes from, for somebody who isn't an admin. Kept the same between draws. */
  find?: (search: string) => Promise<ListingChoice[]>
}) {
  const [open, setOpen] = React.useState(defaultOpen)
  const [query, setQuery] = React.useState("")
  const [results, setResults] = React.useState<ListingChoice[] | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  /** Try again: the same words, looked for once more. */
  const [tries, setTries] = React.useState(0)

  React.useEffect(() => {
    if (!open) return
    let cancelled = false
    const timer = setTimeout(
      () => {
        find(query).then(
          (found) => {
            if (cancelled) return
            setResults(found)
            setError(null)
          },
          (failure: unknown) => {
            if (!cancelled) setError(getPostErrorMessage(failure))
          }
        )
      },
      query ? SEARCH_SETTLE_MS : 0
    )
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [open, query, tries, find])

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button {...button} type="button" variant="outline" size={size} disabled={disabled}>
          {changes ? <ReplaceIcon className="size-4" /> : <PlusIcon className="size-4" />}
          {label}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-80 p-3" align="start" collisionPadding={8}>
        <div className="grid gap-2">
          <Label htmlFor={inputId}>Find a listing</Label>
          <Input
            id={inputId}
            value={query}
            placeholder="Search by name…"
            onChange={(event) => setQuery(event.target.value)}
          />
          {picked?.full ? <p role="status" className="text-sm">{picked.full}</p> : null}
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
              {query.trim()
                ? "No listing on this site matches that name."
                : "This site has no listings yet."}
            </p>
          ) : (
            // The height caps the frame and the viewport inherits it through
            // `size-full`, so the rows scroll. The wheel is handled by
            // `PopoverContent`, which scrolls its own lists while a window holds
            // the page's scrolling.
            <ScrollArea className="max-h-64">
              <ul className="grid gap-1">
                {results.map((listing) => (
                  <li key={listing.id}>
                    <button
                      type="button"
                      aria-pressed={picked ? picked.ids.includes(listing.id) : undefined}
                      disabled={Boolean(picked?.full) && !picked?.ids.includes(listing.id)}
                      className={cn(
                        "flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted disabled:pointer-events-none disabled:opacity-50",
                        focusRing
                      )}
                      onClick={() => {
                        onPick(listing)
                        if (picked) return
                        setOpen(false)
                        setQuery("")
                      }}
                    >
                      {picked ? (
                        <CheckIcon
                          className={cn("size-4 shrink-0", !picked.ids.includes(listing.id) && "invisible")}
                          aria-hidden
                        />
                      ) : null}
                      <span className="grid min-w-0 flex-1">
                        <span className="truncate">{listing.title}</span>
                        {listing.address ? (
                          <span className="truncate text-xs text-muted-foreground">{listing.address}</span>
                        ) : null}
                      </span>
                      {listing.status === "published" ? null : (
                        <span className="shrink-0 text-xs text-muted-foreground">
                          {DIRECTORY_LISTING_STATUS_LABELS[listing.status]}
                        </span>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            </ScrollArea>
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}
