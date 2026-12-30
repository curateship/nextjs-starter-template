import { findCurrentUser } from "@/server/auth/security"
import { trackerViewFor, type TrackerView } from "@/server/city-tracker/access"
import { readPageVisibility } from "@/server/content/pages"
import { visitorSite, type VisitorSite } from "@/server/directory/public"

const signedIn = async () => Boolean(await findCurrentUser().catch(() => null))

/**
 * The visited site and what this visitor may see of its places, or null while
 * the City tracker page is closed to them. Every public door about places
 * starts here (task city-tracker/01, Part 8).
 */
export async function siteWithTracker(): Promise<{ site: VisitorSite; view: TrackerView } | null> {
  const site = await visitorSite()
  if (!site) return null
  const view = await trackerViewFor(site.id, signedIn)
  return view ? { site, view } : null
}

/**
 * Whether Send a tip is open to this visitor (Part 12). Asked with the City
 * tracker page open already, because a tip for a page nobody can see leads
 * nowhere.
 */
export async function takesTips(siteId: string): Promise<boolean> {
  const form = await readPageVisibility(siteId, "/send-a-tip")
  return form === "everyone" || (form === "members" && (await signedIn()))
}

/** The visited site while it takes tips from this visitor, or null. */
export async function siteTakingTips(): Promise<VisitorSite | null> {
  const open = await siteWithTracker()
  return open && (await takesTips(open.site.id)) ? open.site : null
}
