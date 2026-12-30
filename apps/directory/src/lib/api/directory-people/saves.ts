import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { createPersonSaveCollection, personSaveState, setPersonSaved } from "@/server/directory-people/saves"
import { siteWithPeople } from "@/server/directory-people/visitor-site"
import { userGet, userPost } from "@/server/guards"

/** A signed-in visitor's doors to the people they saved (task people/01, Part 37). */

const id = z.string().uuid()

async function openSiteId() {
  const open = await siteWithPeople()
  if (!open) throw new Error("That person is not available to save.")
  return open.site.id
}

const loadPersonSaveStateFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .inputValidator(z.object({ personId: id }))
  .handler(async ({ data, context }) => personSaveState(await openSiteId(), context.user.id, data.personId))

/** The visitor's saved lists, and which of them hold this person. */
export function loadPersonSaveState(personId: string) {
  return loadPersonSaveStateFn({ data: { personId } })
}

const setPersonSavedFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ personId: id, collectionId: id, saved: z.boolean() }))
  .handler(async ({ data, context }) => setPersonSaved(await openSiteId(), context.user.id, data))

/** Puts a person into one of the visitor's lists, or takes them out. */
export function savePersonTo(input: { personId: string; collectionId: string; saved: boolean }) {
  return setPersonSavedFn({ data: input })
}

const createPersonSavedListFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ personId: id, name: z.string().max(80) }))
  .handler(async ({ data, context }) => createPersonSaveCollection(await openSiteId(), context.user.id, data))

/** Makes a new list with this person in it. */
export function createPersonSavedList(personId: string, name: string) {
  return createPersonSavedListFn({ data: { personId, name } })
}

const removePersonFromSavedFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ workspaceId: id, collectionId: id, personId: id }))
  .handler(async ({ data, context }) => {
    // From the saved page, which holds every site's lists. The list has to be
    // this account's own on that site, and the person one of that site's.
    await setPersonSaved(data.workspaceId, context.user.id, { ...data, saved: false })
  })

/** Takes a person out of one list, from the saved page. It works on somebody off the lists too. */
export function removePersonFromSaved(input: { workspaceId: string; collectionId: string; personId: string }) {
  return removePersonFromSavedFn({ data: input })
}
