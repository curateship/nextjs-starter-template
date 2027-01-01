import * as React from "react"
import { Link } from "@tanstack/react-router"
import { HistoryIcon } from "lucide-react"

import { RecordFrame } from "@/components/crm/record-frame"
import { PanelCard } from "@/components/shared/panel-card"
import { PROPERTY_LINK } from "@/components/shared/property-rows"
import { RecordFooter, type RecordAction } from "@/components/shared/record-footer"
import { withTips } from "@/components/travel/activity-actions"
import { AskedFieldsProvider, NameSpot, OnTripsQuestion } from "@/components/travel/copy-question"
import { PlaceReadDetails, RecordNotes, SavedPlaceDetails } from "@/components/travel/place-details"
import { mapsAction } from "@/components/travel/place-reach"
import { RatingValue } from "@/components/travel/stars"
import { ActivityTypeIcon } from "@/components/travel/type-icon"
import { useTravelOffline } from "@/components/travel/use-travel-offline"
import { ErrorRow } from "@/components/ui/error-row"
import { addSavedTips } from "@/lib/api/travel/place-tips"
import type { SavedPlace } from "@/lib/api/travel/saved-places"
import type { TripPlace } from "@/lib/api/travel/trips-dashboard"
import type { ActivityType } from "@/lib/api/travel/types"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { showErrorToast } from "@/lib/toast/error-toast"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import type { TripCopies } from "@/lib/travel/place-copies"
import { BEFORE_TRAVEL, placeFacts, visitCount, visitLine, type PlaceRow } from "@/lib/travel/trips-lists"
import { sectionSearch } from "@/lib/travel/trips-search"

/**
 * The place picked in the Places section, in the right panel (Tyler,
 * 12 Nov 2026), and one of his on a trip's own list.
 *
 * - **Cards:** Details with its photo last, Contact, and Visits when he has
 *   been more than once (Travel trips 4, part 5), all in `place-details.tsx`.
 *   On a saved place the lines change it and its notes come last, and a click
 *   on its name in the header renames it (Travel polish 7, part 22); in the Bin
 *   or with no signal they only read. A place from a trip has its rating and
 *   Would go again as lines too, saved on the trip's card, and its trip. One
 *   visited more than once lists every visit, each opening its card (Travel
 *   features 6, part 15), with Before Travel last when it is also ticked Been
 *   here (Travel features 7, part 4).
 * - **Foot:** the shell's, with Google Maps, Add tips on a saved place, and
 *   what the list hands it: Add to a trip and Delete, or Put back and Delete for good. Only a place ticked
 *   Would go again can be added to a trip from Been, as on the trip page.
 *
 * The panel is kept from one place to the next. Everything a person can change
 * starts fresh for each place, by its key.
 */
export function PlaceRecord({
  row,
  types,
  actions,
  reading,
  onSavedChange,
  onRename,
  onCardChange,
  onTripsChanged,
}: {
  row: PlaceRow
  types: readonly ActivityType[]
  /** What can be done to it, the same as on its row's right-click. */
  actions: RecordAction[]
  /** All of a saved place isn't read yet, or can't be: only the first line of its notes is known, so it is only to read. */
  reading?: { line: string | null; error: string | null; retry: () => void }
  onSavedChange: (placeId: string, change: Partial<SavedPlace>) => void
  /** A saved place's name, written in the header, with what the save answered. Throws once the error is said, which keeps the box open. */
  onRename: (place: SavedPlace, title: string) => Promise<TripCopies | null>
  /** A trip card's rating or Would go again, as saved. */
  onCardChange: (card: TripPlace) => void
  /** Change it too was clicked, so the trips' activities have changed. */
  onTripsChanged: () => void
}) {
  const readOnly = useTravelOffline()
  const facts = placeFacts(row)
  const type = facts.typeId ? (types.find((each) => each.id === facts.typeId) ?? null) : null
  const binned = row.kind === "saved" && row.saved.deletedAt !== null
  const editable = row.kind === "saved" && !binned && !readOnly && !reading
  const tips = useSavedTips(onSavedChange)
  const writing = tips.writing.includes(row.id)
  const reach = [...(facts.place ? [mapsAction(facts.place)] : []), ...actions]
  const foot = editable ? withTips(reach, writing, () => void tips.add(row.id)) : reach
  // The question goes as another place opens, and a second change asks its own.
  const [asked, setAsked] = React.useState<{ of: string; found: TripCopies } | null>(null)
  const ask = React.useCallback((of: string, found: TripCopies | null) => (found ? setAsked({ of, found }) : undefined), [])
  const [run, changing] = useAsyncAction(getTravelErrorMessage)
  if (asked && asked.of !== row.id) setAsked(null)
  // The panel is one for every place, so each place starts at its top.
  const bodyRef = React.useRef<HTMLDivElement>(null)
  React.useEffect(() => {
    bodyRef.current?.closest('[data-slot="scroll-area-viewport"]')?.scrollTo({ top: 0 })
  }, [row.id])

  return (
    <AskedFieldsProvider value={asked?.found.fields ?? null}>
      <RecordFrame
        avatar={<ActivityTypeIcon type={type} />}
        title={facts.title}
        titleEnd={<NameSpot />}
        hideLabel="Hide the place"
        onRename={editable ? async (title) => ask(row.id, await onRename(row.saved, title)) : undefined}
        body={
          <div ref={bodyRef} className="grid grid-cols-[minmax(0,1fr)]">
            {editable ? (
              <SavedPlaceDetails key={row.id} place={row.saved} types={types} onChange={onSavedChange} onAsk={ask} writing={writing} />
            ) : (
              <>
                <PlaceReadDetails
                  key={row.id}
                  row={row}
                  type={type}
                  readOnly={readOnly}
                  addHint={!readOnly && !actions.some((action) => action.tick === "add")}
                  onCardChange={onCardChange}
                />
                {row.kind === "trip" && visitCount(row) > 1 ? <Visits row={row} /> : null}
                {reading?.error || reading?.line ? (
                  <RecordNotes>
                    {reading.error ? (
                      <ErrorRow message={reading.error} onRetry={reading.retry} className="py-0" />
                    ) : reading.line ? (
                      <p className="text-sm">{reading.line}</p>
                    ) : null}
                    {reading.line && readOnly ? <p className="text-xs text-muted-foreground">The rest of its notes needs a signal.</p> : null}
                  </RecordNotes>
                ) : null}
              </>
            )}
          </div>
        }
        footer={
          foot.length ? <RecordFooter kind="travel-place" defaults={["maps", "add", "tips", "restore", "purge"]} label="More for this place" actions={foot} /> : undefined
        }
      />
      {editable && asked ? (
        <OnTripsQuestion
          savedPlaceId={row.id}
          found={asked.found}
          run={run}
          busy={changing}
          onDone={(changed) => {
            setAsked(null)
            if (changed) onTripsChanged()
          }}
        />
      ) : null}
    </AskedFieldsProvider>
  )
}

/** Tips by AI, after a saved place's notes. `writing` is every place it is at work on, since another can be opened meanwhile. */
function useSavedTips(onChange: (placeId: string, change: Partial<SavedPlace>) => void) {
  const [writing, setWriting] = React.useState<readonly string[]>([])
  async function add(placeId: string) {
    setWriting((was) => [...was, placeId])
    try {
      onChange(placeId, await addSavedTips(placeId))
    } catch (error) {
      showErrorToast(getTravelErrorMessage(error))
    }
    setWriting((was) => was.filter((each) => each !== placeId))
  }
  return { writing, add }
}

/** Every visit to a place, the latest first, each opening its card on its trip; Before Travel is last and opens the saved place. */
function Visits({ row }: { row: Extract<PlaceRow, { kind: "trip" }> }) {
  return (
    <PanelCard icon={<HistoryIcon />} storageId="travel-place-visits" title="Visits" meta={visitCount(row)}>
      <ul className="-mx-2 grid">
        {row.visits.map((visit) => (
          <li key={visit.id}>
            <Link to="/trips/$tripId" params={{ tripId: visit.tripId }} search={{ open: visit.id }} className={PROPERTY_LINK}>
              <span className="min-w-0 flex-1 truncate">{visitLine(visit)}</span>
              <RatingValue rating={visit.rating} className="shrink-0 text-xs" />
            </Link>
          </li>
        ))}
        {row.before ? (
          <li>
            <Link to="/trips" search={sectionSearch("places", { open: row.before.id })} className={PROPERTY_LINK}>
              <span className="min-w-0 flex-1 truncate">{BEFORE_TRAVEL}</span>
            </Link>
          </li>
        ) : null}
      </ul>
    </PanelCard>
  )
}
