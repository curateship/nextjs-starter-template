import { findCurrentUser } from "@/server/auth/security"
import { readPageVisibility } from "@/server/content/pages"
import { visitorSite, type VisitorSite } from "@/server/directory/public"
import { peopleViewFor } from "@/server/directory-people/access"
import type { PeopleView } from "@/server/directory-people/public-filters"
import { readPeopleSettings } from "@/server/directory-people/settings"

const signedIn = async () => Boolean(await findCurrentUser().catch(() => null))

/**
 * The visited site and what this visitor may see of its people, or null while
 * the People page is closed to them. Every public door about people starts
 * here (task people/01, Part 8).
 */
export async function siteWithPeople(): Promise<{ site: VisitorSite; view: PeopleView } | null> {
  const site = await visitorSite()
  if (!site) return null
  const view = await peopleViewFor(site.id, signedIn)
  return view ? { site, view } : null
}

/**
 * Whether Suggest a person is open to this visitor: its switch in Settings,
 * Directory, People, and its own page (Part 52). Asked with the People page
 * open already, because a form for a page nobody can see leads nowhere.
 */
export async function takesSuggestedPeople(siteId: string): Promise<boolean> {
  const [settings, form] = await Promise.all([readPeopleSettings(siteId), readPageVisibility(siteId, "/add-person")])
  return settings.suggestions && (form === "everyone" || (form === "members" && (await signedIn())))
}

/** The visited site while it takes suggestions from this visitor, or null. */
export async function siteTakingSuggestions(): Promise<{ site: VisitorSite; view: PeopleView } | null> {
  const open = await siteWithPeople()
  return open && (await takesSuggestedPeople(open.site.id)) ? open : null
}
