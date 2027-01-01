import * as React from "react"

import { useAskToCopy } from "@/components/travel/copy-question"
import { useTrip } from "@/components/travel/trip-context"
import { useTripAction } from "@/components/travel/use-trip-action"
import { saveActivityPhotos, type CardPhoto } from "@/lib/api/travel/activity-photos"
import { fillActivityFromMapsLink } from "@/lib/api/travel/maps-link"
import { fillPlacePhoto } from "@/lib/api/travel/services"
import { saveActivity } from "@/lib/api/travel/trips"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import type { SavedCopy } from "@/lib/travel/place-copies"
import type { RepeatRule } from "@/lib/travel/repeat-rules"
import type { UpdateActivityInput } from "@/lib/travel/schemas"

export type ActivityPatch = Omit<UpdateActivityInput, "activityId">

/** Where the right panel's fields save to. */
export type CardSaving = {
  /** `inPlaces` is the same place in Places, when it now says otherwise (Travel features 11, part 29). A repeat has none. */
  save: (patch: ActivityPatch) => Promise<{ inPlaces?: SavedCopy | null } | void>
  /** Several of a repeat's times at once, asking about a clash first (Travel features 9, parts 113 and 114). */
  saveRule?: (rule: Partial<RepeatRule>) => Promise<unknown>
  /** Fills it in from a Google Maps link, and says what the link didn't have. */
  fillFromLink: (link: string) => Promise<{ missing: string[]; inPlaces?: SavedCopy | null }>
  /** The place's own Google photo, onto one with no picture. */
  fillPhoto: (photoName: string) => Promise<{ photo: boolean }>
  savePhotos: (photos: CardPhoto[]) => Promise<unknown>
  /** Counts the changes called off, so a field drawn again goes back to what is saved. */
  calledOff?: number
}

/** Set around an open repeat's fields, which save to the repeat and not to an activity (Travel features 9, part 11). */
export const RepeatSaving = React.createContext<CardSaving | null>(null)

export function useCardSaving(activityId: string): CardSaving {
  const repeat = React.useContext(RepeatSaving)
  return React.useMemo(
    () =>
      repeat ?? {
        save: (patch) => saveActivity({ activityId, ...patch }),
        fillFromLink: (link) => fillActivityFromMapsLink(activityId, link),
        fillPhoto: (photoName) => fillPlacePhoto(activityId, photoName),
        savePhotos: (photos) => saveActivityPhotos(activityId, photos),
      },
    [activityId, repeat]
  )
}

/** Saves one change to the open activity or repeat, then reloads the trip. False when it was refused. */
export function useSaveActivity(activityId: string) {
  const { refreshTrip } = useTrip()
  const { save: send } = useCardSaving(activityId)
  const ask = useAskToCopy()
  const [run, busy] = useTripAction(getTravelErrorMessage)
  const save = React.useCallback(
    (patch: ActivityPatch) =>
      run(async () => {
        const answer = await send(patch)
        ask(activityId, answer?.inPlaces)
        await refreshTrip()
      }),
    [activityId, ask, refreshTrip, run, send]
  )
  return [save, busy] as const
}

/** Renames from the panel's header. Throws once the reason is said, which keeps the name's box open. */
export function useRename(activityId: string) {
  const [save] = useSaveActivity(activityId)
  return async (title: string) => {
    if (!(await save({ title: title.replace(/\s+/g, " ") }))) throw new Error("The name was not saved.")
  }
}
