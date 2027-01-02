import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { alertSearchOf, type RealEstateAlertSearch } from "@/lib/real-estate/real-estate-alerts"
import { MAX_DOLLARS, readRealEstatePageSearch } from "@/lib/real-estate/real-estate-page"
import { findCurrentUser } from "@/server/auth/security"
import { visitorSite } from "@/server/directory/public"
import { userGet, userPost } from "@/server/guards"
import { onTheirSite } from "@/server/my-dashboard/who"
import {
  changeRealEstateAlert,
  createRealEstateAlert,
  deleteRealEstateAlert,
  realEstateMailChoices,
  realEstateMailForUser,
  type RealEstateMailChoices,
  type SiteRealEstateMail,
} from "@/server/real-estate/alerts"
import { siteShowingRealEstate } from "@/server/real-estate/posting-site"
import {
  createPropertySaveCollection,
  propertySaveState,
  setPropertySaved,
  type PropertySaveState,
} from "@/server/real-estate/saves"

export type { PropertySaveState, RealEstateMailChoices, SiteRealEstateMail }

/**
 * A signed-in visitor's doors to their saved properties and their real estate
 * emails (task real-estate/01, Parts 39 to 41). Every one needs an account
 * but `readAlertsHereFn`, which the public Real estate page asks on every
 * visit and which answers nothing to somebody signed out; it is written down
 * in `src/app/open-endpoints.ts`.
 */

const id = z.string().uuid()

const NO_SITE = "That site is not available."

async function openSite() {
  const site = await siteShowingRealEstate()
  if (!site) throw new Error(NO_SITE)
  return site
}

const loadPropertySaveStateFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .inputValidator(z.object({ propertyId: id }))
  .handler(async ({ data, context }): Promise<PropertySaveState> =>
    propertySaveState((await openSite()).id, context.user.id, data.propertyId)
  )

/** The visitor's saved lists, and which of them hold this property. */
export function loadPropertySaveState(propertyId: string) {
  return loadPropertySaveStateFn({ data: { propertyId } })
}

const setPropertySavedFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ propertyId: id, collectionId: id, saved: z.boolean() }))
  .handler(async ({ data, context }): Promise<PropertySaveState> =>
    setPropertySaved((await openSite()).id, context.user.id, data)
  )

/** Puts a property into one of the visitor's lists, or takes it out. */
export function savePropertyTo(input: { propertyId: string; collectionId: string; saved: boolean }) {
  return setPropertySavedFn({ data: input })
}

const createPropertySavedListFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ propertyId: id, name: z.string().max(80) }))
  .handler(async ({ data, context }): Promise<PropertySaveState> =>
    createPropertySaveCollection((await openSite()).id, context.user.id, data)
  )

/** Makes a new list with this property in it. */
export function createPropertySavedList(propertyId: string, name: string) {
  return createPropertySavedListFn({ data: { propertyId, name } })
}

const removePropertyFromSavedFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ workspaceId: id, collectionId: id, propertyId: id }))
  .handler(async ({ data, context }) => {
    // From the saved page, which lists every site's lists. The list has to be
    // this account's own on that site, and the property one of that site's.
    await setPropertySaved(data.workspaceId, context.user.id, { ...data, saved: false })
  })

/** Takes a property out of one list, from the saved page. It works on one that has ended too. */
export function removePropertyFromSaved(input: { workspaceId: string; collectionId: string; propertyId: string }) {
  return removePropertyFromSavedFn({ data: input })
}

// ---------------------------------------------------------------------------
// Alerts, and the emails about saved properties
// ---------------------------------------------------------------------------

/** The visited site's alerts for whoever is signed in, for the Real estate page's button. */
export type MyAlertsHere = { siteId: string; alerts: RealEstateMailChoices["alerts"] }

const readAlertsHereFn = createServerFn({ method: "GET" }).handler(async (): Promise<MyAlertsHere | null> => {
  const [user, site] = await Promise.all([findCurrentUser().catch(() => null), visitorSite()])
  if (!user || !site) return null
  return { siteId: site.id, alerts: (await realEstateMailChoices(site.id, user.id)).alerts }
})

/** This account's alerts on the visited site, or null with no account. */
export function loadMyAlertsHere() {
  return readAlertsHereFn()
}

const loadMyMailFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .handler(async ({ context }): Promise<SiteRealEstateMail[]> =>
    onTheirSite(context.user, await realEstateMailForUser(context.user.id))
  )

/** This account's alerts and saved-property switch on its site, for the saved page. */
export function loadMyRealEstateMail() {
  return loadMyMailFn()
}

/** Whatever the address held. The handler reads it again with the route's own rule. */
const searchInput = z.record(z.string().max(40), z.union([z.string().max(2_000), z.number()]))

const createAlertFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(searchInput)
  .handler(async ({ data, context }): Promise<RealEstateMailChoices["alerts"]> => {
    const site = await openSite()
    const choices = await createRealEstateAlert(site.id, context.user.id, alertSearchOf(readRealEstatePageSearch(data)))
    return choices.alerts
  })

/** "Email me new ones": keeps the tab and filters in view as an alert, and answers with the account's alerts here. */
export function emailMeNewRealEstate(search: RealEstateAlertSearch) {
  // Only what an alert keeps is sent, with nothing left undefined.
  return createAlertFn({ data: JSON.parse(JSON.stringify(search)) as Record<string, string | number> })
}

const deleteAlertFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  // The site is named because the saved page lists every site's alerts. The
  // alert has to be this account's own on it.
  .inputValidator(z.object({ workspaceId: id, alertId: id }))
  .handler(async ({ data, context }): Promise<RealEstateMailChoices["alerts"]> => {
    const choices = await deleteRealEstateAlert(data.workspaceId, context.user.id, data.alertId)
    return choices.alerts
  })

/** Deletes one of the account's own alerts, and answers with the ones left on that site. */
export function deleteMyRealEstateAlert(input: { workspaceId: string; alertId: string }) {
  return deleteAlertFn({ data: input })
}

const dollars = z.number().int().min(1).max(MAX_DOLLARS).optional()

const changeAlertFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(
    z.object({
      workspaceId: id,
      alertId: id,
      area: z.string().max(200).optional(),
      beds: z.number().int().min(0).max(4).optional(),
      min: dollars,
      max: dollars,
    })
  )
  .handler(async ({ data: { workspaceId, alertId, ...change }, context }): Promise<RealEstateMailChoices["alerts"]> => {
    const choices = await changeRealEstateAlert(workspaceId, context.user.id, alertId, change)
    return choices.alerts
  })

/** Changes the area, bedrooms and price of one of the account's own alerts. What is left out means any. */
export function changeMyRealEstateAlert(input: {
  workspaceId: string
  alertId: string
  area?: string
  beds?: number
  min?: number
  max?: number
}) {
  return changeAlertFn({ data: input })
}
