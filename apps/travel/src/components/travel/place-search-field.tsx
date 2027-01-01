import * as React from "react"
import { Loader2Icon, MapPinIcon } from "lucide-react"
import { Popover as PopoverPrimitive } from "radix-ui"

import { Input } from "@/components/ui/input"
import { Popover, PopoverContent } from "@/components/ui/popover"
import { ScrollArea } from "@/components/ui/scroll-area"
import { useTravelServices } from "@/components/travel/use-travel-services"
import {
  loadPlaceDetails,
  searchPlaces,
  type PlaceDetails,
  type PlaceSuggestion,
} from "@/lib/api/travel/services"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

const DEBOUNCE_MS = 250

const newSessionToken = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`

/** What a typed place is when Google isn't there to look it up. */
function typedPlace(text: string): PlaceDetails {
  const value = text.trim()
  return {
    place: { name: value.slice(0, 200), address: value.slice(0, 400), lat: null, lng: null, placeId: null },
    openingHours: null,
    website: null,
    phone: null,
    photoName: null,
  }
}

/**
 * The field for an activity's place. With Google Maps set up, typing shows
 * matching places underneath; picking one loads its address, position, hours,
 * website and phone and hands them to `onPick`. Without Google, or when
 * nothing is picked, the typed words are the place, handed over when the
 * field is left or Enter is pressed.
 *
 * A spinner turns while Google is asked, and "No places match "kyoto"." says it had no
 * match (Travel polish 6, part 3). Escape puts back the place last saved, so a
 * stray letter never replaces it (part 13).
 *
 * With `onLink`, a Google Maps link in the field is offered to the caller: a
 * pasted one at once, a typed one when the field is left. Taken, the field
 * empties (Travel features 7, part 1).
 *
 * The visible label is the caller's, linked through `id`.
 */
export function PlaceSearchField({
  id,
  defaultValue = "",
  placeholder = "Search for a place",
  disabled,
  invalid,
  className,
  onPick,
  onLink,
}: {
  id?: string
  /** The text shown at first, usually the saved place's name. */
  defaultValue?: string
  placeholder?: string
  disabled?: boolean
  invalid?: boolean
  className?: string
  onPick: (details: PlaceDetails) => void
  /** Hears the field's whole text; true when it held a Maps link and the caller took it. */
  onLink?: (text: string) => boolean
}) {
  const { google } = useTravelServices()
  const listId = React.useId()
  const fieldRef = React.useRef<HTMLDivElement>(null)
  const [text, setText] = React.useState(defaultValue)
  const [rows, setRows] = React.useState<PlaceSuggestion[]>([])
  const [open, setOpen] = React.useState(false)
  const [active, setActive] = React.useState(0)
  const [loading, setLoading] = React.useState(false)
  const [searching, setSearching] = React.useState(false)

  // The text last handed to onPick, so Enter then blur doesn't hand it over twice.
  const committed = React.useRef(defaultValue)
  // Google bills the typing and the pick together under one token; a pick starts a new one.
  const session = React.useRef<string | null>(null)
  // Only the newest search's answer is shown, whatever order they come back in.
  const latest = React.useRef(0)
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null)
  // One toast per run of failures, not one per keystroke.
  const searchFailed = React.useRef(false)

  React.useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current)
  }, [])

  function token() {
    session.current ??= newSessionToken()
    return session.current
  }

  function closeList() {
    latest.current += 1
    if (timer.current) clearTimeout(timer.current)
    setOpen(false)
    setRows([])
    setSearching(false)
  }

  function search(query: string) {
    if (timer.current) clearTimeout(timer.current)
    const ask = ++latest.current
    if (!query.trim()) {
      closeList()
      return
    }
    setSearching(true)
    timer.current = setTimeout(() => {
      searchPlaces(query, token()).then(
        (found) => {
          if (ask !== latest.current) return
          searchFailed.current = false
          setRows(found)
          setActive(0)
          setOpen(true)
          setSearching(false)
        },
        (error: unknown) => {
          if (ask !== latest.current) return
          setRows([])
          setOpen(false)
          setSearching(false)
          if (searchFailed.current) return
          searchFailed.current = true
          showErrorToast(getTravelErrorMessage(error))
        }
      )
    }, DEBOUNCE_MS)
  }

  function handLink(whole: string) {
    if (!onLink?.(whole)) return false
    closeList()
    setText("")
    committed.current = ""
    return true
  }

  function commitTyped() {
    if (text.trim() === committed.current.trim() || handLink(text)) return
    committed.current = text
    onPick(typedPlace(text))
  }

  async function pick(row: PlaceSuggestion) {
    const sessionToken = token()
    session.current = null
    closeList()
    setText(row.name)
    committed.current = row.name
    setLoading(true)
    try {
      onPick(await loadPlaceDetails(row.placeId, sessionToken))
    } catch (error) {
      showErrorToast(getTravelErrorMessage(error))
    } finally {
      setLoading(false)
    }
  }

  /** Escape: true when it had words or a list to put away, so nothing behind the field hears it. */
  function putBack() {
    if (!open && text.trim() === committed.current.trim()) return false
    closeList()
    setText(committed.current)
    return true
  }

  // Heard on the window, before anything else: a window or dropdown behind the field listens on the document, and
  // would close on the same key and save the stray words as the field went.
  const putBackRef = React.useRef(putBack)
  React.useEffect(() => {
    putBackRef.current = putBack
  })
  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.isComposing) return
      if (!(event.target instanceof HTMLInputElement) || !fieldRef.current?.contains(event.target)) return
      if (!putBackRef.current()) return
      event.preventDefault()
      event.stopPropagation()
    }
    window.addEventListener("keydown", onKeyDown, true)
    return () => window.removeEventListener("keydown", onKeyDown, true)
  }, [])

  const showing = google && open
  const showList = showing && rows.length > 0
  const busy = loading || searching
  const optionId = (index: number) => `${listId}-${index}`

  return (
    <Popover open={showing} onOpenChange={(next) => (next ? null : closeList())}>
      <PopoverPrimitive.Anchor asChild>
        <div ref={fieldRef} className={cn("relative", className)}>
          <Input
            id={id}
            value={text}
            disabled={disabled}
            placeholder={google ? placeholder : "Name or address"}
            autoComplete="off"
            role={google ? "combobox" : undefined}
            aria-autocomplete={google ? "list" : undefined}
            aria-expanded={google ? showList : undefined}
            aria-controls={showList ? listId : undefined}
            aria-activedescendant={showList ? optionId(active) : undefined}
            aria-invalid={invalid || undefined}
            aria-busy={busy || undefined}
            className={cn(busy && "pr-8")}
            onChange={(event) => {
              setText(event.target.value)
              if (google) search(event.target.value)
            }}
            // Read off the clipboard, before a long link is cut to a name's length.
            onPaste={(event) => {
              const { value, selectionStart, selectionEnd } = event.currentTarget
              const pasted = event.clipboardData.getData("text")
              const whole = value.slice(0, selectionStart ?? value.length) + pasted + value.slice(selectionEnd ?? value.length)
              if (handLink(whole)) event.preventDefault()
            }}
            onBlur={() => {
              closeList()
              commitTyped()
            }}
            onKeyDown={(event) => {
              if (showList && event.key === "ArrowDown") {
                event.preventDefault()
                setActive((index) => (index + 1) % rows.length)
              } else if (showList && event.key === "ArrowUp") {
                event.preventDefault()
                setActive((index) => (index - 1 + rows.length) % rows.length)
              } else if (event.key === "Enter") {
                event.preventDefault()
                const row = showList ? rows[active] : undefined
                if (row) void pick(row)
                else {
                  closeList()
                  commitTyped()
                }
              }
            }}
          />
          {busy ? (
            <Loader2Icon
              aria-hidden
              className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 animate-spin text-muted-foreground"
            />
          ) : null}
        </div>
      </PopoverPrimitive.Anchor>
      <PopoverContent
        align="start"
        className="w-(--radix-popover-trigger-width) min-w-64 p-0"
        onOpenAutoFocus={(event) => event.preventDefault()}
        onCloseAutoFocus={(event) => event.preventDefault()}
        onInteractOutside={(event) => {
          // A click back in the field keeps the list; the field handles itself.
          const target = event.target
          if (target instanceof Node && fieldRef.current?.contains(target)) {
            event.preventDefault()
          }
        }}
      >
        {rows.length === 0 ? (
          <p role="status" className="px-3 py-2 text-sm break-words text-muted-foreground">
            No places match "{text.trim()}".
          </p>
        ) : null}
        {/* The height goes on the scrolling box itself, or a long list spills past the dropdown. */}
        <ScrollArea viewportClassName="max-h-72">
          <div id={listId} role="listbox" aria-label="Places" className="grid gap-0.5 p-1">
            {rows.map((row, index) => (
              <div
                key={row.placeId}
                id={optionId(index)}
                role="option"
                aria-selected={index === active}
                // Keeps focus in the field, so leaving it doesn't save the typed words first.
                onMouseDown={(event) => event.preventDefault()}
                onMouseEnter={() => setActive(index)}
                onClick={() => void pick(row)}
                className={cn(
                  "flex cursor-pointer items-start gap-2 rounded-md px-2 py-1.5 text-sm",
                  index === active && "bg-accent text-accent-foreground"
                )}
              >
                <MapPinIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                <span className="min-w-0">
                  <span className="block truncate">{row.name}</span>
                  {row.detail ? (
                    <span className="block truncate text-xs text-muted-foreground">{row.detail}</span>
                  ) : null}
                </span>
              </div>
            ))}
          </div>
        </ScrollArea>
      </PopoverContent>
    </Popover>
  )
}
