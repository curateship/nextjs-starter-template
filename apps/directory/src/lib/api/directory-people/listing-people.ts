import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { PERSON_LINK_MAX, PERSON_PHONE_MAX } from "@/lib/directory-people/person-fields"
import type { SamePersonInput } from "@/lib/directory-people/same-person"
import {
  linkPersonToListing,
  orderPeopleAtListing,
  peopleOfListing,
  pickedPeople,
  unlinkPersonFromListing,
  type PickedPerson,
} from "@/server/directory-people/listing-people"
import { peopleLike, type SamePerson } from "@/server/directory-people/same-person"
import { adminGet, adminPost } from "@/server/guards"
import { workspaceIdForRequest } from "@/server/workspaces/for-request"

export type { PickedPerson, SamePerson }

/** An open listing's People card, and the warning about somebody who is here already (task people/01, Parts 10, 11 and 13). */

const idInput = z.string().min(1).max(36)
const linkInput = z.object({ listingId: idInput, personId: idInput })

const readFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ listingId: idInput }))
  .handler(async ({ data, context }) => peopleOfListing(await workspaceIdForRequest(context.user.id), data.listingId))

/** Everybody linked to a listing, drafts included, in its own order. */
export function loadPeopleOfListing(listingId: string) {
  return readFn({ data: { listingId } })
}

const linkFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(linkInput)
  .handler(async ({ data, context }) => {
    const site = await workspaceIdForRequest(context.user.id)
    await linkPersonToListing(site, data.listingId, data.personId)
    return peopleOfListing(site, data.listingId)
  })

export function addPersonToListing(listingId: string, personId: string) {
  return linkFn({ data: { listingId, personId } })
}

const unlinkFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(linkInput)
  .handler(async ({ data, context }) => {
    const site = await workspaceIdForRequest(context.user.id)
    await unlinkPersonFromListing(site, data.listingId, data.personId)
    return peopleOfListing(site, data.listingId)
  })

export function takePersonOffListing(listingId: string, personId: string) {
  return unlinkFn({ data: { listingId, personId } })
}

const orderFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ listingId: idInput, personIds: z.array(idInput).max(200) }))
  .handler(async ({ data, context }) => {
    const site = await workspaceIdForRequest(context.user.id)
    await orderPeopleAtListing(site, data.listingId, data.personIds)
    return peopleOfListing(site, data.listingId)
  })

export function savePeopleOrder(listingId: string, personIds: string[]) {
  return orderFn({ data: { listingId, personIds } })
}

const pickedFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ personId: idInput }))
  .handler(async ({ data, context }): Promise<PickedPerson | null> => {
    const [person] = await pickedPeople(await workspaceIdForRequest(context.user.id), [data.personId])
    return person ?? null
  })

/** Somebody picked by hand for the home page's Spotlight, or null once they are deleted. */
export function loadPickedPerson(personId: string) {
  return pickedFn({ data: { personId } })
}

const likeFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(
    z.object({
      names: z.array(z.string().max(220)).max(12),
      phone: z.string().max(PERSON_PHONE_MAX).optional(),
      website: z.string().max(PERSON_LINK_MAX).optional(),
      exceptId: idInput.optional(),
    })
  )
  .handler(async ({ data, context }) =>
    peopleLike(await workspaceIdForRequest(context.user.id), data, data.exceptId ?? null)
  )

/** Up to three people of this site who look like the one being typed. */
export function findPeopleLike(typed: SamePersonInput, exceptId?: string) {
  return likeFn({ data: { ...typed, exceptId } })
}
