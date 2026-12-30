import { SaveMenu } from "@/components/directory/public/save-dropdown"
import { createPersonSavedList, loadPersonSaveState, savePersonTo } from "@/lib/api/directory-people/saves"

/**
 * Save on a person's card and page (task people/01, Part 37). It is the
 * listings' save button with a person's own three calls, so a person goes
 * into the visitor's own lists beside their places. It promises no email,
 * because saving somebody sends none.
 */
export function SavePerson({
  personId,
  name,
  words = false,
  overlay = false,
  className,
}: {
  personId: string
  name: string
  words?: boolean
  overlay?: boolean
  className?: string
}) {
  return (
    <SaveMenu
      id={personId}
      title={name}
      words={words}
      overlay={overlay}
      className={className}
      load={() => loadPersonSaveState(personId).then((lists) => ({ lists }))}
      set={(collectionId, saved) => savePersonTo({ personId, collectionId, saved }).then((lists) => ({ lists }))}
      create={(name) => createPersonSavedList(personId, name).then((lists) => ({ lists }))}
    />
  )
}
