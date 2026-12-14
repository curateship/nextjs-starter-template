import { appUrl, getAppLinkStatus } from "@/server/app-url"
import { workspaceBaseDomain } from "@/server/workspaces/host"

/**
 * The public origin for one site, including the assigned local app port.
 *
 * A site with its own domain links there, except while the app runs on this
 * computer: then its own domain is the live site, and a link from a local
 * page or a locally sent email (a "Vote for us" link, a deal email) has to
 * open the local copy being tested, not the live one (Tyler, 14 Dec 2026: the
 * voting link "goes to a live url"). A live server is never "this computer",
 * so live links are unchanged.
 */
export function directorySiteUrl(site: {
  subdomain: string
  customDomain: string | null
}) {
  // Read without throwing, so a live server missing its address still links
  // a site with its own domain there, as it always has.
  const app = getAppLinkStatus()
  const onThisComputer = !app.production && new URL(app.address).hostname === "localhost"
  if (site.customDomain && !onThisComputer) return `https://${site.customDomain}`

  const base = workspaceBaseDomain()
  if (!base) return appUrl()

  const deployment = new URL(appUrl())
  const port =
    onThisComputer && typeof __DEV_APP_PORT__ === "number"
      ? String(__DEV_APP_PORT__)
      : deployment.port

  return `${deployment.protocol}//${site.subdomain}.${base}${port ? `:${port}` : ""}`
}
