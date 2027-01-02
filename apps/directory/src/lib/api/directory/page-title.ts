import { loadBranding } from "@/lib/api/shell"
import { resolveAppName } from "@/lib/branding"
import { directoryTitle } from "@/lib/directory/public-seo"

/**
 * The browser tab of a page with no record of its own to name the site: "Your
 * viewing · Eat Drink Toronto", or "the business dashboard · CMS" inside the app. The
 * name after the dot is the one the root route reads for this address, so it
 * is there on a dead link too.
 *
 * On a first load the router asks for the title with a list of routes made
 * before any was read, so the root's name is missing from it, and this reads
 * the name itself. Every page opened after that finds it there.
 */
export async function titleHere(page: string, matches: readonly { routeId: string; loaderData?: unknown }[]) {
  const root = matches.find((match) => match.routeId === "__root__")?.loaderData as { appName: string } | undefined
  const { appName } = root ?? (await loadBranding())
  return { title: directoryTitle(page, resolveAppName(appName)) }
}

/** The browser tab of a dashboard: "Submissions · Listings · CMS", or "Listings · CMS" on its main list. */
export function dashboardTitle(dashboard: string, list: string, matches: Parameters<typeof titleHere>[1]) {
  return titleHere(list === dashboard ? dashboard : `${list} · ${dashboard}`, matches)
}
