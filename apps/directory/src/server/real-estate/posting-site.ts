import { DEALS, type Deal } from "@/lib/real-estate/real-estate-fields"
import { findCurrentUser } from "@/server/auth/security"
import { readPageVisibility } from "@/server/content/pages"
import { visitorSite, type VisitorSite } from "@/server/directory/public"
import { postingTermsFor } from "@/server/real-estate/posting-fee"
import { realEstateAccessFor } from "@/server/real-estate/public"
import { tellAdminsAboutRealEstate } from "@/server/real-estate/real-estate-mail"

/**
 * Whether a site takes properties through Post a property (task
 * real-estate/01, Part 13), asked by the form's own doors, by the Real estate
 * page for its button, and by the link that confirms a poster's email.
 *
 * It lives here and not beside the doors in `src/lib/api`, because a helper
 * exported from a file of doors is sent to the browser with everything it
 * imports, and the browser cannot run the database's code.
 */

const signedIn = async () => Boolean(await findCurrentUser().catch(() => null))

/** The visited site, while its Real estate page is open to this visitor. Null answers the same as no such page. */
export async function siteShowingRealEstate(): Promise<VisitorSite | null> {
  const site = await visitorSite()
  return site && (await realEstateAccessFor(site.id, signedIn)) ? site : null
}

/**
 * The visited site, when the form's own page and the Real estate page are
 * both open to this visitor. A form for a Real estate page nobody can see
 * would lead nowhere.
 */
export async function siteTakingProperties(): Promise<VisitorSite | null> {
  const site = await visitorSite()
  if (!site) return null
  const [form, page] = await Promise.all([
    readPageVisibility(site.id, "/post-a-property"),
    realEstateAccessFor(site.id, signedIn),
  ])
  const formOpen = form === "everyone" || (form === "members" && (await signedIn()))
  return formOpen && page ? site : null
}

/**
 * Whether the Real estate page shows its Post a property button: the form is
 * open to this visitor and there is a price it can charge.
 */
export async function takesPostedProperties(siteId: string): Promise<boolean> {
  const form = await readPageVisibility(siteId, "/post-a-property")
  if (form === "off" || (form === "members" && !(await signedIn()))) return false
  const terms = await Promise.all(DEALS.map((deal) => postingTermsFor(siteId, "form", deal)))
  return terms.some((each) => each.kind === "pays")
}

/** The admins hear about a property only once its sender's email is proved. Called by the confirm link. */
export async function tellAdminsAboutPostedProperty(confirmed: {
  workspaceId: string
  id: string
  title: string
  deal: Deal
  posterName: string
}) {
  await tellAdminsAboutRealEstate(
    {
      id: confirmed.id,
      workspaceId: confirmed.workspaceId,
      title: confirmed.title,
      deal: confirmed.deal,
      from: confirmed.posterName || "somebody with no listing",
    },
    "new"
  )
}
