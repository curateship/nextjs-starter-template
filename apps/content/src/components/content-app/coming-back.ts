import * as React from "react"
import { isRedirect, redirect, useRouterState } from "@tanstack/react-router"

import { dropLastProjectsPage, keepLastProjectsPage, loadLastProjectsPage } from "@/lib/api/social/projects-dashboard"
import { editorAt, readCameFrom, restoreCameFrom } from "@/lib/content-app/editor-came-from"
import { forgetKept, keptKey, readKept, useKeptOwner, writeKept } from "@/lib/content-app/kept-in-browser"
import {
  isLastProjectsPage,
  keptProjectsHref,
  projectsPageKind,
  restoreHref,
  type LastProjectsPage,
} from "@/lib/content-app/last-projects-page"

/**
 * Projects in the left menu, and opening Content, go back to the exact page
 * last open in Projects (`workspace/docs/coming-back.md`; Tyler, 7 Dec 2026).
 *
 * - **Kept twice.** This window keeps its own page in session storage, so two
 *   windows each come back to their own. The server keeps the newest for a
 *   new window, on this computer or another.
 * - **Only from outside.** Pressing Projects while a page of Projects shows
 *   goes to the dashboard, as it always has (Tyler, 28 Nov 2026: "clicking on
 *   project should link back to projects page"), which also keeps the back
 *   arrows that lead to the bare dashboard from bouncing back.
 * - **A page that is gone** (a deleted project) forgets both records and
 *   lands on the dashboard instead of an error page.
 */

/** The address the app last finished showing, before the move now loading. */
let shownHref: string | null = null
/** The page being returned to while it loads, and whose it is. */
let returningTo: { href: string; owner: string } | null = null
/** Set once a return failed, so the dashboard it falls back to never returns again at once. */
let returnFailed = false
/** The record last sent to the server, so an unchanged page is not sent again. */
let savedJson: string | null = null
let saveTimer: ReturnType<typeof setTimeout> | null = null

const windowKey = (owner: string) => keptKey("projects-last-page", owner)

/**
 * Notes each page shown, and keeps it when it is a page of Projects. Drawn
 * once, on every signed-in page, by Content's top left.
 */
export function useRememberProjectsPage() {
  const owner = useKeptOwner()
  const href = useRouterState({ select: (state) => state.resolvedLocation?.href ?? null })
  React.useEffect(() => {
    if (!href) return
    shownHref = href
    returningTo = null
    if (owner === "guest") return
    const kept = keptProjectsHref(href)
    if (!kept) return
    const place = editorAt(new URL(kept, "http://content.local").pathname)
    const page: LastProjectsPage = { href: kept, cameFrom: place ? readCameFrom(place) : null }
    writeKept(windowKey(owner), page, "session")
    const json = JSON.stringify(page)
    if (json === savedJson) return
    if (saveTimer) clearTimeout(saveTimer)
    // A moment after the page settles, so a run of quick moves is one save.
    saveTimer = setTimeout(() => {
      savedJson = json
      keepLastProjectsPage(page).catch((error) => console.error("Keeping the last Projects page failed", error))
    }, 1500)
  }, [href, owner])
}

type RouteArgs = {
  search: Record<string, unknown>
  cause: "enter" | "stay" | "preload"
  matches: ReadonlyArray<{ routeId: string; loaderData?: unknown }>
}

/**
 * The Projects route's `beforeLoad`: a bare address arriving from outside
 * Projects goes to the page kept for it before anything draws.
 */
export async function returnToLastProjectsPage({ search, cause, matches }: RouteArgs) {
  if (typeof window === "undefined" || cause === "preload") return
  if (returnFailed) {
    returnFailed = false
    return
  }
  if (Object.keys(search).some((key) => key !== "account" && search[key] !== undefined)) return
  if (shownHref && projectsPageKind(shownHref)) return
  const owner = (matches.find((match) => match.routeId === "/_authenticated")?.loaderData as { user?: { id?: string } } | undefined)
    ?.user?.id
  if (!owner) return
  const page = readKept(windowKey(owner), isLastProjectsPage, "session") ?? (await loadLastProjectsPage().catch(() => null))
  const href = restoreHref(page)
  if (!page || !href) return
  restoreCameFrom(href, page.cameFrom)
  returningTo = { href, owner }
  throw redirect({ href, replace: true })
}

/**
 * A loader's failure on a page being returned to: the page is gone, so both
 * records are forgotten and the dashboard opens instead. Any other failure is
 * the page's own to show.
 */
export async function leaveIfReturnFailed(error: unknown, href: string): Promise<never> {
  const returning = returningTo
  if (isRedirect(error) || !returning || keptProjectsHref(href) !== returning.href) throw error
  returningTo = null
  returnFailed = true
  forgetKept(windowKey(returning.owner), "session")
  savedJson = null
  await dropLastProjectsPage().catch(() => undefined)
  throw redirect({ to: "/admin/projects", replace: true })
}
