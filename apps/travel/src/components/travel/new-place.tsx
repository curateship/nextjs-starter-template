import * as React from "react"
import { Loader2Icon, PlusIcon } from "lucide-react"

import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { NewRecordDropdown } from "@/components/shared/new-record-dropdown"
import { PlaceSearchField } from "@/components/travel/place-search-field"
import { ActivityTypeSelect } from "@/components/travel/type-icon"
import { Button } from "@/components/ui/button"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { makeSavedPlaceFromLink } from "@/lib/api/travel/maps-link"
import { makeSavedPlace } from "@/lib/api/travel/saved-places"
import { fillSavedPhoto, type PlaceDetails } from "@/lib/api/travel/services"
import type { ActivityType } from "@/lib/api/travel/types"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { cityInWords, sameCity, type City } from "@/lib/travel/city"
import { alreadySavedName, getTravelErrorMessage, TRAVEL_ERRORS } from "@/lib/travel/errors"
import { missingLine } from "@/lib/travel/maps-fill"
import { findMapsLinks, MAPS_LINKS_MAX } from "@/lib/travel/maps-links"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

/** Every link after one of these would fail the same way, so the rest are left. */
const STOPS = new Set<string>([TRAVEL_ERRORS.tooManySearches, TRAVEL_ERRORS.googleLimit, TRAVEL_ERRORS.tooManySavedPlaces])

/** How a paste of several links ended, when some made no place. */
type Ending = {
  firstId: string | null
  added: number
  total: number
  /** Names of the places already in Places. */
  already: string[]
  failed: { link: string; reason: string }[]
  /** Never tried, because the paste stopped. */
  left: number
  stoppedFor: string | null
}

/**
 * New place: the usual New dropdown hanging from the button, with the place
 * found on Google (or typed), a Google Maps link, then its type. Create place
 * makes it and opens it on the right, where the rest is added. Create and add
 * another keeps the form open and empty in its place.
 *
 * The link box takes one link, or up to 20 pasted together (Travel features
 * 7, part 1; Tyler, 23 Dec 2026: "Same box takes many"). One link's place
 * keeps a name typed and a type picked; several take the type and leave the
 * name. They are read one at a time, counted as "6 of 15". Closing New place
 * stops the rest and keeps what was made. The first one made opens on the
 * right; when some made nothing, New place says which first.
 *
 * A place picked from Google opens at once, and its first photo lands a
 * moment later (Travel polish 7, part 24). A photo that won't come says
 * nothing.
 */
export function NewPlace({
  types,
  startType = null,
  inCities,
  left = false,
  onAdded,
  onMade,
}: {
  types: readonly ActivityType[]
  /** The type it starts on: a trip's own list has one (Travel features 11, part 15). */
  startType?: string | null
  /** Inside a trip: its cities, and the one the City box starts on. Left out, there is no City box. */
  inCities?: { cities: readonly City[]; start: City | null }
  /** The + in the left panel's header. */
  left?: boolean
  /** One of several was made, or the new place's photo is in, and the list can show it. */
  onAdded: () => void
  /** Everything asked for is made; the place to open. Settles once it is open. */
  onMade: (id: string) => Promise<void>
}) {
  const [open, setOpen] = React.useState(false)
  const [details, setDetails] = React.useState<PlaceDetails | null>(null)
  const [typed, setTyped] = React.useState("")
  const [typeId, setTypeId] = React.useState<string | null>(startType)
  // Null follows the list's own city, which its Filter can change while this is shut.
  const [cityTyped, setCityTyped] = React.useState<string | null>(null)
  const cityWords = cityTyped ?? inCities?.start?.name ?? ""
  const [links, setLinks] = React.useState("")
  const [invalid, setInvalid] = React.useState<"place" | "links" | "city" | null>(null)
  const [run, busy] = useAsyncAction(getTravelErrorMessage)
  const [round, setRound] = React.useState(0)
  const [progress, setProgress] = React.useState<{ at: number; total: number } | null>(null)
  const [ending, setEnding] = React.useState<Ending | null>(null)
  // The paste going on. Closing takes it away, so its loop ends after the link it is on and opens nothing.
  const paste = React.useRef<{ firstId: string | null; untried: string[] } | null>(null)
  React.useEffect(
    () => () => {
      paste.current = null
    },
    []
  )

  const box = (key: string) => `new-place${left ? "-left" : ""}-${key}`

  /** Empties the form. `another` leaves it open for the next place, and opens nothing on the right. */
  async function finish(id: string | null, another = false) {
    if (!another) setOpen(false)
    setDetails(null)
    setTyped("")
    setTypeId(startType)
    setCityTyped(null)
    setEnding(null)
    setRound((count) => count + 1)
    if (another) {
      onAdded()
      // The name box is drawn afresh, so the keyboard goes to the new one.
      requestAnimationFrame(() => document.getElementById(box("name"))?.focus())
    } else if (id) await onMade(id)
  }

  /** Closing keeps what was typed. A paste going on stops, and only its links not tried yet stay. */
  function close() {
    const going = paste.current
    paste.current = null
    setProgress(null)
    if (going) {
      setLinks(going.untried.join("\n"))
      // Its name went with the link being read.
      setTyped("")
      setDetails(null)
      setRound((count) => count + 1)
    }
    if (ending) void finish(ending.firstId)
    else if (going?.firstId) void finish(going.firstId)
    else setOpen(false)
  }

  async function create(another = false) {
    if (ending) {
      await finish(ending.firstId)
      return
    }
    const found = findMapsLinks(links)
    if (links.trim() && found.length === 0) {
      setInvalid("links")
      showErrorToast(TRAVEL_ERRORS.notMapsLink)
      return
    }
    if (found.length > MAPS_LINKS_MAX) {
      setInvalid("links")
      showErrorToast(`New place takes at most ${MAPS_LINKS_MAX} links at once. This has ${found.length}.`)
      return
    }
    const title = (details?.place.name || typed).trim()
    if (found.length > 1) {
      await createMany(found, another)
      return
    }
    if (!title && !found.length) {
      setInvalid("place")
      showErrorToast("Give the place a name, or paste a Google Maps link.")
      return
    }
    // A place from Google or a Maps link brings its own.
    const asksCity = inCities && !details && !found.length
    if (asksCity && inCities.cities.length > 1 && !cityWords.trim()) {
      setInvalid("city")
      showErrorToast(`Say which city it is in, such as ${inCities.cities[0].name}.`)
      return
    }
    const city = asksCity ? cityNamed(cityWords, inCities.cities) : null
    let made: { id: string; missing: string[] } | null = null
    // Closed while its link was read: the place is kept and listed, and nothing opens over what came next.
    const mine = { firstId: null, untried: [] }
    paste.current = found.length ? mine : null
    await run(async () => {
      made = found.length
        ? await makeSavedPlaceFromLink({ link: found[0], title, typeId })
        : {
            ...(await makeSavedPlace({
              title,
              typeId,
              place: details?.place ?? null,
              foundCity: details?.city ?? city,
              website: details?.website ?? null,
              phone: details?.phone ?? null,
            })),
            missing: [],
          }
    })
    const closed = found.length > 0 && paste.current !== mine
    if (!closed) paste.current = null
    const result = made as { id: string; missing: string[] } | null
    if (!result) return
    if (closed) {
      onAdded()
      return
    }
    if (!found.length && details?.photoName) {
      void fillSavedPhoto(result.id, details.photoName)
        .then((filled) => (filled.photoUrl ? onAdded() : undefined))
        .catch(() => undefined)
    }
    setLinks("")
    // Said once the place is open: a change of address clears an error toast.
    await finish(result.id, another)
    const line = missingLine(result.missing, title !== "")
    if (line) showErrorToast(line)
  }

  async function createMany(found: string[], another: boolean) {
    const mine: { firstId: string | null; untried: string[] } = { firstId: null, untried: found }
    paste.current = mine
    let added = 0
    const already: string[] = []
    const failed: Ending["failed"] = []
    let stoppedFor: string | null = null
    for (const [index, link] of found.entries()) {
      setProgress({ at: index + 1, total: found.length })
      mine.untried = found.slice(index + 1)
      try {
        const { id } = await makeSavedPlaceFromLink({ link, title: "", typeId })
        added += 1
        onAdded()
        if (paste.current !== mine) return
        mine.firstId ??= id
      } catch (error) {
        const reason = getTravelErrorMessage(error)
        if (paste.current !== mine) {
          // Closed while it was read, so there is no end list to name it in.
          showErrorToast(reason)
          return
        }
        const name = alreadySavedName(reason)
        // The server's own sentence is checked, since the one shown for Google's lookups names a time.
        if (error instanceof Error && STOPS.has(error.message)) {
          mine.untried = found.slice(index)
          stoppedFor = reason
          break
        }
        if (name) already.push(name)
        else failed.push({ link, reason })
      }
    }
    paste.current = null
    setProgress(null)
    // The ones with no place stay in the box for another go.
    setLinks([...failed.map((each) => each.link), ...mine.untried].join("\n"))
    if (added === found.length) await finish(mine.firstId, another)
    else setEnding({ firstId: mine.firstId, added, total: found.length, already, failed, left: mine.untried.length, stoppedFor })
  }

  return (
    <NewRecordDropdown
      label="New place"
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          close()
          return
        }
        setInvalid(null)
        setOpen(true)
      }}
      submitLabel={ending ? "Done" : "Create place"}
      busy={busy || progress !== null}
      onSubmit={() => void create()}
      align={left ? "start" : "end"}
      trigger={
        left ? (
          <Button type="button" variant="ghost" size="icon" aria-label="New place" className="shrink-0">
            <PlusIcon className="size-4" />
          </Button>
        ) : (
          <DashboardToolbarButton type="button">
            <PlusIcon className="size-4" />
            <span className="@max-3xl:sr-only">New place</span>
          </DashboardToolbarButton>
        )
      }
    >
      {ending ? (
        <PasteEnding ending={ending} />
      ) : (
        <>
          <div className="grid gap-2">
            <FieldLabel htmlFor={box("name")}>Place</FieldLabel>
            <PlaceSearchField
              key={round}
              id={box("name")}
              // Clicking away keeps the place, so opening it again shows which one (Travel polish 5, part 3).
              defaultValue={details?.place.name || typed}
              invalid={invalid === "place"}
              placeholder="Search for a place, or type its name"
              onPick={(picked) => {
                setInvalid(null)
                setTyped(picked.place.name)
                // A name typed with no Google place comes back with no position, and is kept as a name only.
                setDetails(picked.place.placeId || picked.place.lat !== null ? picked : null)
              }}
              onLink={(text) => {
                if (findMapsLinks(text).length === 0) return false
                setLinks((was) => [was.trim(), text.trim()].filter(Boolean).join("\n"))
                setInvalid(null)
                setTyped("")
                setDetails(null)
                return true
              }}
            />
          </div>
          <div className="grid gap-2">
            <FieldLabel htmlFor={box("links")} hint={`One link, or up to ${MAPS_LINKS_MAX} together. Each becomes a saved place.`}>
              Google Maps link
            </FieldLabel>
            <Textarea
              id={box("links")}
              rows={1}
              value={links}
              disabled={busy || progress !== null}
              className="max-h-32 min-h-8 resize-none py-1.5 break-all"
              placeholder="Paste to fill everything in"
              aria-invalid={invalid === "links" || undefined}
              onChange={(event) => {
                setLinks(event.target.value)
                setInvalid(null)
              }}
            />
            {progress ? (
              <p role="status" className="flex items-center gap-1.5 text-xs text-muted-foreground tabular-nums">
                <Loader2Icon className="size-3 animate-spin" aria-hidden />
                Reading the Maps links: {progress.at} of {progress.total}
              </p>
            ) : busy && links.trim() ? (
              <p role="status" className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Loader2Icon className="size-3 shrink-0 animate-spin" aria-hidden />
                Reading the Maps link. This takes a few seconds.
              </p>
            ) : null}
          </div>
          <div className="grid gap-2">
            <FieldLabel htmlFor={box("type")}>Type</FieldLabel>
            <ActivityTypeSelect id={box("type")} types={types} value={typeId} onChange={setTypeId} />
          </div>
          {inCities ? (
            <div className="grid gap-2">
              <FieldLabel htmlFor={box("city")} hint="A place picked from Google, or from a Maps link, brings its own.">
                City
              </FieldLabel>
              <Input
                id={box("city")}
                value={details?.city?.name ?? cityWords}
                maxLength={120}
                autoComplete="off"
                placeholder="Kyoto"
                aria-invalid={invalid === "city" || undefined}
                onChange={(event) => {
                  setCityTyped(event.target.value)
                  setInvalid(null)
                }}
              />
            </div>
          ) : null}
          {/* A line with no height: the frame draws its own Create place on the next one, 1rem down, and this is beside it. */}
          <div className="relative z-10 -mt-4 h-0">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className={cn("absolute top-4 -left-2 h-8 px-2", (busy || progress !== null) && "invisible")}
              onClick={() => void create(true)}
            >
              Create and add another
            </Button>
          </div>
        </>
      )}
    </NewRecordDropdown>
  )
}

/** A city as typed: the trip's own when it is one of them, with its country, else what the words name. */
function cityNamed(words: string, cities: readonly City[]): City | null {
  if (!words.trim()) return null
  const typed = cityInWords(words, null) ?? { name: words.trim(), country: null }
  return cities.find((each) => sameCity(each, typed)) ?? typed
}

/** Which of several links made no place, and why. */
function PasteEnding({ ending }: { ending: Ending }) {
  const { added, total, already, failed, left, stoppedFor } = ending
  return (
    <div className="grid gap-2 text-sm" role="status">
      <p className="font-medium">
        Added {added} of {total}
      </p>
      {already.length ? <p className="text-muted-foreground">Already in Places: {already.join(", ")}.</p> : null}
      {failed.length ? (
        <ul className="grid gap-1.5">
          {failed.map(({ link, reason }) => (
            <li key={link} className="grid min-w-0">
              <span className="truncate text-muted-foreground">{link}</span>
              <span className="text-destructive">{reason}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {stoppedFor ? (
        <p className="text-destructive">
          {stoppedFor} {left === 1 ? "1 link is" : `${left} links are`} left.
        </p>
      ) : null}
    </div>
  )
}
