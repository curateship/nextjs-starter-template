import { SaveMenu } from "@/components/directory/public/save-dropdown"
import { createPlaceSavedList, loadPlaceSaveState, savePlaceTo } from "@/lib/api/city-tracker/saves"

/**
 * Save on a place's card and page (task city-tracker/01, Part 46). It is the
 * listings' save button with a place's own three calls, so a place goes into
 * the visitor's own lists beside their listings. It promises no email, because
 * saving a place sends none.
 */
export function SavePlace({
  placeId,
  name,
  words = false,
  overlay = false,
  className,
}: {
  placeId: string
  name: string
  words?: boolean
  overlay?: boolean
  className?: string
}) {
  return (
    <SaveMenu
      id={placeId}
      title={name}
      words={words}
      overlay={overlay}
      className={className}
      load={() => loadPlaceSaveState(placeId).then((lists) => ({ lists }))}
      set={(collectionId, saved) => savePlaceTo({ trackerPlaceId: placeId, collectionId, saved }).then((lists) => ({ lists }))}
      create={(name) => createPlaceSavedList(placeId, name).then((lists) => ({ lists }))}
    />
  )
}
