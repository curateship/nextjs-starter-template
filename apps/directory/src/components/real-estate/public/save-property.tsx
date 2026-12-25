import { SaveMenu, type SaveMenuState } from "@/components/directory/public/save-dropdown"
import {
  createPropertySavedList,
  loadPropertySaveState,
  savePropertyTo,
  type PropertySaveState,
} from "@/lib/api/real-estate/saves"

/** What somebody who saved a property is told once, under their lists (Part 41). */
const WILL_EMAIL = "We'll email you if its price drops or it sells. Every email has a stop link."

function menuState(state: PropertySaveState): SaveMenuState {
  return {
    lists: state.lists,
    note: state.emails && state.lists.some((list) => list.saved) ? WILL_EMAIL : undefined,
  }
}

/**
 * Save on a property's card and its page (task real-estate/01, Part 39). It
 * is the listings' save button with a property's own three calls, so a
 * property goes into the visitor's own lists beside their saved listings.
 * `words` is the page's button, which says Save and then Saved.
 */
export function SaveProperty({
  propertyId,
  title,
  words = false,
  overlay = false,
  className,
}: {
  propertyId: string
  title: string
  words?: boolean
  overlay?: boolean
  className?: string
}) {
  return (
    <SaveMenu
      id={propertyId}
      title={title}
      words={words}
      overlay={overlay}
      className={className}
      load={() => loadPropertySaveState(propertyId).then(menuState)}
      set={(collectionId, saved) => savePropertyTo({ propertyId, collectionId, saved }).then(menuState)}
      create={(name) => createPropertySavedList(propertyId, name).then(menuState)}
    />
  )
}
