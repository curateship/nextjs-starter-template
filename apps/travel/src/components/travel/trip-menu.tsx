import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import { LockIcon, LockOpenIcon, StarIcon, Trash2Icon } from "lucide-react"

import { RateTripDialog } from "@/components/travel/rate-trip-dialog"
import { RemoveDaysDialog, type LostCards } from "@/components/travel/remove-days-dialog"
import { RepeatsList } from "@/components/travel/repeats-list"
import { useTripBin } from "@/components/travel/use-trip-bin"
import { SavingInput } from "@/components/travel/saving-fields"
import { useZoneRows, ZoneChoices } from "@/components/travel/time-zone-select"
import { useSaveTrip } from "@/components/travel/trip-budget-card"
import { useTrip } from "@/components/travel/trip-context"
import { UnsplashPicker } from "@/components/travel/unsplash-picker"
import { PickChoicesRow, PickDayRow, PickGroup, PickMenuRow, PickRow } from "@/components/travel/pick-rows"
import { TabbedMenu } from "@/components/travel/tabbed-menu"
import { TripHoursRows } from "@/components/travel/trip-hours-rows"
import { useTripAction } from "@/components/travel/use-trip-action"
import { CoverRow } from "@/components/shared/notes/page-rows"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { MAX_COVER_IMAGES } from "@/lib/notes/page-cover"
import { daysBetween, formatLongDate, lastDate } from "@/lib/travel/dates"
import { eachRepeat } from "@/lib/travel/repeat-cards"
import { tripCoverTiles } from "@/lib/travel/trip-cover"
import {
  CURRENCIES,
  currencyLabel,
  MAX_TRIP_DAYS,
  TRAVEL_MODES,
  TRAVEL_MODE_LABEL,
  TRIP_NAME_MAX,
  TRIP_STATUSES,
  TRIP_STATUS_LABEL,
  type Currency,
  type TravelMode,
  type TripStatus,
} from "@/lib/travel/rules"
import { saveTripEnd } from "@/lib/api/travel/days"
import { saveTrip } from "@/lib/api/travel/trips"
import { useLastValue } from "@/lib/hooks/use-last-value"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import { hasTag, onePerTag } from "@/lib/travel/tags"
import { showErrorToast } from "@/lib/toast/error-toast"

const WHERE_I_AM = ""
const PINNED_ZONES = [{ value: WHERE_I_AM, label: "Where I am" }]
const ROW = "w-full justify-start font-normal"

/**
 * The trip's ⋮ menu, Trip settings, at the top of its left panel. Since 6 Nov 2026 it is the tabbed ⋮ of the
 * Admin 3 panel design (Tyler: "Look at the serttings dropdown, its not ui
 * standard for example. fix them all"), as Project's project ⋮ is: General
 * is grouped rows (Trip, Dates, Details), each picking in one press where
 * there is a choice and opening a small box for a typed value, then Rate the
 * trip, Lock blocks, and Delete trip in red under a line. It was a folding menu before, and
 * a cog with a window before that (Tyler, 3 Nov 2026).
 *
 * The description isn't in it: it is written in place under the panel's
 * header. The number of days changes on the board, a day at a time, or with
 * End date here, many at once (Travel features 6, part 13). Every
 * field saves itself, so the one being typed in is left before the menu
 * shuts.
 */
export function TripMenu({ actions = [] }: {
  /** More rows above Rate the trip, from the Trips dashboard's right panel: Copy and Archive. */
  actions?: readonly { label: string; icon: React.ReactNode; onSelect: () => void }[]
} = {}) {
  const { page, refreshTrip, openActivity } = useTrip()
  const { trip } = page
  const repeats = eachRepeat(page)
  const hasAmounts = trip.budgetCents !== null || [...page.activities, ...repeats].some(({ costCents }) => costCents !== null)
  const navigate = useNavigate()
  const save = useSaveTrip()
  const coverTiles = tripCoverTiles(trip)
  const [coverSaving, setCoverSaving] = React.useState(false)
  async function saveCover(patch: Parameters<typeof save>[0]) {
    setCoverSaving(true)
    await save(patch)
    setCoverSaving(false)
  }
  const [open, setOpen] = React.useState(false)
  // Rate the trip (Travel features 3, part 11), opened from this menu only.
  const [rating, setRating] = React.useState(false)
  const { binTrips, busy: deleting } = useTripBin()
  const zones = useZoneRows(trip.timeZone ?? WHERE_I_AM, PINNED_ZONES)

  // Into the Trips table's bin, so it doesn't ask first (Travel features part 8). It lands on the Bin tab
  // with the trip open on the right, so the page itself shows where it went (Travel polish part 15).
  async function deleteTrip() {
    setOpen(false)
    if (await binTrips([trip], { reload: false })) await navigate({ to: "/trips", search: { show: "bin", open: trip.id } })
  }

  // An earlier End date waits for an answer when the days it takes off hold cards.
  const [ending, setEnding] = React.useState<{ endDate: string; from: number; count: number } | null>(null)
  const asked = useLastValue(ending)
  const [runEnd] = useTripAction(getTravelErrorMessage)
  const saveEnd = (endDate: string, cards: LostCards) =>
    runEnd(async () => {
      await saveTripEnd(trip.id, endDate, cards)
      await refreshTrip()
    })
  function pickEnd(endDate: string) {
    const days = daysBetween(trip.startDate!, endDate) + 1
    const count = page.activities.filter((activity) => activity.day !== null && activity.day > days).length
    if (count === 0) return void saveEnd(endDate, "ideas")
    setOpen(false)
    setEnding({ endDate, from: days + 1, count })
  }

  const general = (
    <div className="grid">
      <div className="grid gap-5 px-4 py-3">
        <PickGroup title="Trip">
          <PickRow label="Name" value={trip.name}>
            <Label htmlFor="trip-name" className="sr-only">
              Name
            </Label>
            <SavingInput
              id="trip-name"
              value={trip.name}
              maxLength={TRIP_NAME_MAX}
              autoFocus
              onSave={(name) => {
                if (!name.trim()) {
                  showErrorToast("Give the trip a name.")
                  return Promise.resolve(false)
                }
                return save({ name })
              }}
            />
          </PickRow>
          <PickRow label="Destination" empty={!trip.destination} value={trip.destination || "None"}>
            <Label htmlFor="trip-destination" className="sr-only">
              Destination
            </Label>
            <SavingInput
              id="trip-destination"
              value={trip.destination ?? ""}
              maxLength={120}
              autoFocus
              onSave={(destination) => save({ destination: destination.trim() || null })}
            />
          </PickRow>
          <PickRow label="Tags" empty={trip.tags.length === 0} value={trip.tags.join(", ") || "None"}>
            <TagsField tags={trip.tags} inUse={page.tagsInUse ?? []} onSave={(tags) => save({ tags })} />
          </PickRow>
          {/* The shell's own row, as the Trips page has: None, Sky, the trip's pictures, then + (Tyler, 19 Dec
              2026: "the cover photo for trip is not using the default cover photos pattern"). */}
          <CoverRow
            cover={{
              url: trip.coverUrl,
              images: coverTiles,
              busy: coverSaving,
              set: ({ url, images }) => void saveCover({ coverUrl: url, coverImages: images }),
            }}
          />
        </PickGroup>
        {/* + opens the media library alone, so Unsplash keeps a button of its own. Nothing shows with no key. */}
        {coverTiles.length < MAX_COVER_IMAGES ? (
          <div className="-mt-2 empty:hidden">
            <UnsplashPicker
              label="Cover from Unsplash"
              startQuery={trip.destination || trip.name}
              disabled={coverSaving}
              onPick={(photo) =>
                void saveCover({
                  coverUrl: photo.url,
                  coverCredit: photo.credit,
                  coverImages: coverTiles.includes(photo.url) ? coverTiles : [...coverTiles, photo.url],
                })
              }
            />
          </div>
        ) : null}
        <PickGroup title="Dates">
          <PickDayRow
            label="Start date"
            empty={!trip.startDate}
            value={trip.startDate ? formatLongDate(trip.startDate) : "No dates yet"}
            day={trip.startDate}
            clearLabel="No dates yet"
            onPick={(startDate) => void save({ startDate })}
          />
          {/* Days have no dates before the trip does, so there is no end to set (Travel features 6, part 13). */}
          {trip.startDate ? (
            <PickDayRow
              label="End date"
              value={formatLongDate(lastDate(trip.startDate, trip.days)!)}
              day={lastDate(trip.startDate, trip.days)}
              from={trip.startDate}
              to={lastDate(trip.startDate, MAX_TRIP_DAYS)!}
              onPick={(endDate) => (endDate ? pickEnd(endDate) : undefined)}
            />
          ) : null}
          <PickChoicesRow label="Time zone" value={trip.timeZone?.replaceAll("_", " ") ?? "Where I am"} contentClassName="w-72">
            {(close) => (
              <ZoneChoices
                rows={zones}
                value={trip.timeZone ?? WHERE_I_AM}
                onPick={(next) => {
                  close()
                  if (next !== (trip.timeZone ?? WHERE_I_AM)) void save({ timeZone: next || null })
                }}
              />
            )}
          </PickChoicesRow>
          <TripHoursRows />
        </PickGroup>
        <PickGroup title="Details">
          <PickMenuRow
            label="Status"
            value={TRIP_STATUS_LABEL[trip.status]}
            selected={trip.status}
            options={TRIP_STATUSES.map((status) => ({ value: status, label: TRIP_STATUS_LABEL[status] }))}
            onPick={(status) => void save({ status: status as TripStatus })}
          />
          <PickMenuRow
            label="Currency"
            value={trip.currency}
            selected={trip.currency}
            options={CURRENCIES.map((code) => ({ value: code, label: currencyLabel(code) }))}
            onPick={(currency) => void save({ currency: currency as Currency })}
            foot={hasAmounts ? "Amounts stay the same. Only the currency sign changes." : undefined}
          />
          <PickMenuRow
            label="Getting around"
            value={TRAVEL_MODE_LABEL[trip.travelMode]}
            selected={trip.travelMode}
            options={TRAVEL_MODES.map((mode) => ({ value: mode, label: TRAVEL_MODE_LABEL[mode] }))}
            onPick={(mode) => void save({ travelMode: mode as TravelMode })}
          />
          {repeats.length ? (
            <PickChoicesRow label="Repeats" value={String(repeats.length)} contentClassName="w-72">
              {(close) => (
                <RepeatsList
                  repeats={repeats}
                  onOpen={(id) => {
                    close()
                    setOpen(false)
                    void openActivity(id)
                  }}
                />
              )}
            </PickChoicesRow>
          ) : null}
        </PickGroup>
      </div>
      {/* Under the groups, the actions as ghost rows, then Delete in red under a line of its own. */}
      <div className="grid gap-1 px-2 pb-2">
        {actions.map((action) => (
          <Button
            key={action.label}
            type="button"
            variant="ghost"
            className={ROW}
            onClick={() => {
              setOpen(false)
              action.onSelect()
            }}
          >
            {action.icon}
            {action.label}
          </Button>
        ))}
        <Button
          type="button"
          variant="ghost"
          className={ROW}
          onClick={() => {
            setOpen(false)
            setRating(true)
          }}
        >
          <StarIcon className="size-4" />
          Rate the trip
        </Button>
        <LockBlocksButton />
      </div>
      <div className="grid border-t p-2">
        <Button
          type="button"
          variant="ghost"
          className={`${ROW} text-destructive hover:text-destructive`}
          disabled={deleting}
          onClick={() => void deleteTrip()}
        >
          <Trash2Icon className="size-4" />
          Delete trip
        </Button>
      </div>
    </div>
  )

  return (
    <>
      <TabbedMenu
        label="Trip settings"
        align="start"
        width="20.4rem"
        open={open}
        onOpenChange={setOpen}
        tabs={[{ value: "general", label: "General", content: general }]}
      />
      <RateTripDialog open={rating} onClose={() => setRating(false)} />
      {asked ? (
        <RemoveDaysDialog
          open={ending !== null}
          title={`End the trip on ${formatLongDate(asked.endDate)}?`}
          count={asked.count}
          description={`${asked.from === trip.days ? `Day ${asked.from} comes` : `Days ${asked.from} to ${trip.days} come`} off the end, with ${asked.count === 1 ? "1 activity" : `${asked.count} activities`} on ${asked.from === trip.days ? "it" : "them"}.`}
          onRemove={(cards) => saveEnd(asked.endDate, cards)}
          onClose={() => setEnding(null)}
        />
      ) : null}
    </>
  )
}

/**
 * Lock blocks (Tyler, 7 Nov 2026: "add lock blocks button"): the trip's
 * description in the left panel, its words and blocks, reads only until it's
 * unlocked, as Project's Lock the notes does for a page. The Budget block's
 * tabs and fold still work, since they change nothing on the trip. The words
 * change once the save is back; a refused save says why.
 */
function LockBlocksButton() {
  const { page, refreshTrip } = useTrip()
  const { trip } = page
  const locked = trip.descriptionLocked
  const [run, busy] = useTripAction(getTravelErrorMessage)
  return (
    <Button
      type="button"
      variant="ghost"
      className={ROW}
      disabled={busy}
      onClick={() =>
        void run(
          async () => {
            await saveTrip({ tripId: trip.id, descriptionLocked: !locked })
            await refreshTrip()
          }
        )
      }
    >
      {locked ? <LockOpenIcon className="size-4" /> : <LockIcon className="size-4" />}
      {locked ? "Unlock blocks" : "Lock blocks"}
    </Button>
  )
}

/**
 * The Tags box, with the tags on the person's other trips as buttons under it (Travel polish 4, part 16),
 * so a tag is picked instead of typed again with a slip in it. A click adds the tag after what is in the
 * box. A save the box started by being left goes first, so neither undoes the other.
 */
export function TagsField({
  tags,
  inUse,
  onSave,
}: {
  tags: string[]
  inUse: string[]
  onSave: (tags: string[]) => Promise<boolean>
}) {
  const box = React.useRef<HTMLInputElement>(null)
  const typed = React.useRef<Promise<unknown>>(Promise.resolve())
  const offered = inUse.filter((tag) => !hasTag(tags, tag))
  return (
    <>
      <Label htmlFor="trip-tags" className="sr-only">
        Tags
      </Label>
      <SavingInput
        ref={box}
        id="trip-tags"
        value={tags.join(", ")}
        maxLength={340}
        autoFocus
        placeholder="Family, Beach (a comma between)"
        onSave={(text) => {
          const saving = onSave(readTags(text))
          typed.current = saving
          return saving
        }}
      />
      {offered.length ? (
        <div className="grid gap-2">
          <p className="text-xs text-muted-foreground">On your other trips</p>
          <div className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto">
            {offered.map((tag) => (
              <Button
                key={tag}
                type="button"
                variant="outline"
                size="xs"
                className="max-w-full"
                onClick={() => {
                  const text = box.current?.value ?? tags.join(", ")
                  void typed.current.then(() => onSave(readTags(`${text}, ${tag}`)))
                }}
              >
                <span className="truncate">{tag}</span>
              </Button>
            ))}
          </div>
        </div>
      ) : null}
    </>
  )
}

/** "Work, family , Work" as ["Work", "family"]: trimmed, empty ones dropped, each once. */
function readTags(text: string) {
  return onePerTag(text.split(",").map((tag) => tag.trim()).filter(Boolean))
}
