import * as React from "react"
import { ArrowLeftIcon } from "lucide-react"

import { LinkField, MapsLinkField, PhoneField } from "@/components/travel/place-link-fields"
import { PlaceSearchField } from "@/components/travel/place-search-field"
import { SavingDocument } from "@/components/travel/saving-document"
import { ActivityTypeSelect } from "@/components/travel/type-icon"
import { PhotoCreditLine, UnsplashPicker } from "@/components/travel/unsplash-picker"
import { useShownValue } from "@/components/travel/use-shown-value"
import { ImageUpload } from "@/components/shared/image-upload"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { fillSavedPlace } from "@/lib/api/travel/maps-link"
import { editSavedPlace, type SavedPlace } from "@/lib/api/travel/saved-places"
import { fillSavedPhoto, type PlaceDetails } from "@/lib/api/travel/services"
import type { ActivityType } from "@/lib/api/travel/types"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import { googleRatingLine } from "@/lib/travel/google-rating"
import { showErrorToast } from "@/lib/toast/error-toast"

/** A pause in typing this long saves (UI standard, "Settings"). */
const TYPING_SAVE_MS = 700

type Patch = Omit<Parameters<typeof editSavedPlace>[0], "savedPlaceId">

/**
 * One saved place, open inside the Saved places window (Travel features 4,
 * part 11; Tyler, 6 Nov 2026: "Opens in the window") and in the Trips
 * dashboard's right panel: its name, place, type, links, phone, picture and
 * notes, each saving itself. The name saves 700ms after the last letter or
 * when it's left; a type or picture the moment it's picked. A refused save
 * says why and keeps what was typed, but a place refused because it is
 * already saved goes back to the one kept. Back to saved places returns to
 * the list.
 *
 * A Google Maps link fills all of it but the notes, and the picture only when
 * there is none (Travel features 7, part 3). A place picked from Google brings
 * its photo on the same terms. Been here counts the place as
 * visited before Travel (part 4).
 */
export function SavedPlaceEditor({
  place,
  types,
  nameInHeader = false,
  onChange,
  onBack,
}: {
  place: SavedPlace
  types: readonly ActivityType[]
  /** The name is written in the panel's header, so there is no Name box here (Travel polish 7, part 22). */
  nameInHeader?: boolean
  /**
   * What the server just saved. Only what changed, because a photo can land after the place is closed, and the rest
   * of what this holds is old by then.
   */
  onChange: (placeId: string, change: Partial<SavedPlace>) => void
  /** Back to the list, inside the Saved places window; left out on the Trips dashboard's right panel. */
  onBack?: () => void
}) {
  const [title, setTitle] = React.useState(place.title)
  const [invalid, setInvalid] = React.useState(false)
  const timer = React.useRef(0)
  // A name typed and not yet saved, so closing the window inside the pause still saves it.
  const pending = React.useRef<string | null>(null)
  const latest = React.useRef(place)
  React.useEffect(() => {
    latest.current = place
  })
  const idBase = `saved-${place.id}`
  // The place field keeps its own text, so it is drawn afresh when the place changes under it.
  const [placeRound, setPlaceRound] = React.useState(0)

  const save = React.useCallback(
    async (patch: Patch) => {
      try {
        await editSavedPlace({ savedPlaceId: place.id, ...patch })
        latest.current = { ...latest.current, ...patch }
        onChange(place.id, patch)
        return true
      } catch (error) {
        showErrorToast(getTravelErrorMessage(error))
        return false
      }
    },
    [onChange, place.id]
  )

  const saveTitle = React.useCallback(
    (next: string) => {
      window.clearTimeout(timer.current)
      pending.current = null
      const trimmed = next.trim()
      if (!trimmed) {
        setInvalid(true)
        showErrorToast("Give the place a name.")
        return
      }
      if (trimmed !== latest.current.title) void save({ title: trimmed })
    },
    [save]
  )

  // Leaving the place, by Back, Done or Escape, saves a name still waiting on its pause.
  const saveTitleRef = React.useRef(saveTitle)
  React.useEffect(() => {
    saveTitleRef.current = saveTitle
  })
  React.useEffect(
    () => () => {
      if (pending.current !== null && pending.current.trim()) saveTitleRef.current(pending.current)
    },
    []
  )

  const been = useShownValue(place.been, (next) => save({ been: next }))

  async function fill(link: string) {
    const filled = await fillSavedPlace(place.id, link)
    // The link's name replaces one still waiting on its pause.
    window.clearTimeout(timer.current)
    pending.current = null
    setTitle(filled.place.title)
    setInvalid(false)
    setPlaceRound((count) => count + 1)
    latest.current = filled.place
    onChange(place.id, filled.place)
    return filled.missing
  }

  async function pickPlace({ place: next, website, phone, photoName }: PlaceDetails) {
    const was = place.place
    if (was && next.name === was.name && next.address === was.address && next.placeId === was.placeId) return
    const ok = await save({
      place: next.name || next.address ? next : null,
      // Only a Google pick brings a website and phone; a typed place keeps what was there.
      ...(website ? { website } : {}),
      ...(phone ? { phone } : {}),
    })
    if (!ok) {
      setPlaceRound((count) => count + 1)
      return
    }
    // It lands a moment after the place. One that won't come leaves the picture empty.
    if (!photoName || latest.current.photoUrl) return
    const filled = await fillSavedPhoto(place.id, photoName).catch(() => null)
    // A picture added since is the newer one.
    if (!filled?.photoUrl || latest.current.photoUrl) return
    const picture = { photoUrl: filled.photoUrl, photoCredit: null }
    latest.current = { ...latest.current, ...picture }
    onChange(place.id, picture)
  }

  return (
    <div className="grid gap-4">
      {onBack ? (
        <div>
          <Button type="button" variant="link" size="sm" className="px-1" onClick={onBack}>
            <ArrowLeftIcon className="size-4" />
            Back to saved places
          </Button>
        </div>
      ) : null}
      <MapsLinkField id={`${idBase}-maps-link`} fill={fill} />
      {nameInHeader ? null : (
        <div className="grid gap-2">
          <Label htmlFor={`${idBase}-name`}>Name</Label>
          <Input
            id={`${idBase}-name`}
            value={title}
            maxLength={200}
            aria-invalid={invalid || undefined}
            onChange={(event) => {
              const next = event.target.value
              setTitle(next)
              setInvalid(false)
              window.clearTimeout(timer.current)
              pending.current = next
              if (next.trim()) timer.current = window.setTimeout(() => saveTitle(next), TYPING_SAVE_MS)
            }}
            onBlur={() => saveTitle(title)}
            onKeyDown={(event) => {
              if (event.key === "Enter") saveTitle(title)
            }}
          />
        </div>
      )}
      <div className="grid gap-2">
        <Label htmlFor={`${idBase}-place`}>Place</Label>
        <PlaceSearchField
          key={placeRound}
          id={`${idBase}-place`}
          defaultValue={place.place?.name || place.place?.address || ""}
          onPick={(details) => void pickPlace(details)}
        />
        {place.place?.address && place.place.address !== place.place.name ? (
          <p className="text-xs break-words text-muted-foreground">{place.place.address}</p>
        ) : null}
        {googleRatingLine(place.place) ? (
          <p className="text-xs text-muted-foreground tabular-nums">{googleRatingLine(place.place)}</p>
        ) : null}
      </div>
      <div className="grid gap-2">
        <Label htmlFor={`${idBase}-type`}>Type</Label>
        <ActivityTypeSelect
          id={`${idBase}-type`}
          types={types}
          value={place.typeId}
          className="sm:w-auto"
          onChange={(typeId) => void save({ typeId })}
        />
      </div>
      <div className="flex items-center gap-2">
        <Checkbox id={`${idBase}-been`} checked={been.value} onCheckedChange={(checked) => been.set(checked === true)} />
        <Label htmlFor={`${idBase}-been`}>Been here</Label>
      </div>
      <LinkField id={`${idBase}-website`} label="Website" value={place.website} onSave={(website) => save({ website })} />
      <LinkField id={`${idBase}-menu`} label="Menu" value={place.menuUrl} onSave={(menuUrl) => save({ menuUrl })} />
      <PhoneField id={`${idBase}-phone`} value={place.phone} onSave={(phone) => save({ phone })} />
      <div className="grid gap-2">
        <Label>Picture</Label>
        <ImageUpload
          label="Picture"
          showLabel={false}
          value={place.photoUrl ?? ""}
          aspect="video"
          fit="cover"
          emptyLabel="Upload a picture"
          onChange={(url) => void save({ photoUrl: url || null, photoCredit: null })}
        />
        {place.photoCredit ? <PhotoCreditLine credit={place.photoCredit} /> : null}
        <div>
          <UnsplashPicker
            startQuery={place.place?.name || place.title}
            onPick={(photo) => void save({ photoUrl: photo.url, photoCredit: photo.credit })}
          />
        </div>
      </div>
      <div className="grid gap-2">
        <Label>Notes</Label>
        <SavingDocument
          key={place.id}
          name={place.id}
          // It sits under its own label here, not under a panel's header.
          className="[&_.page-rte_.tiptap]:!pt-1"
          value={place.notes}
          cards={false}
          photoWords={place.place?.name || place.title}
          placeholder="Write something about this place"
          onSave={(notes) => save({ notes })}
        />
      </div>
    </div>
  )
}
