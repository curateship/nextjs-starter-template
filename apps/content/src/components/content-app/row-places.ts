import * as React from "react"
import { useRouterState } from "@tanstack/react-router"

import { keptKey, useKept, useKeptOwner } from "@/lib/content-app/kept-in-browser"
import { keptProjectsHref, projectsPageKind } from "@/lib/content-app/last-projects-page"

/**
 * Each row of the Projects dashboard's left panel reopens where it was left
 * (`workspace/docs/coming-back.md`; Tyler, 7 Dec 2026, polish batches 1 and
 * 2): a Dashboards row with its tab, search, filters and open row, an Editors
 * row inside the project it showed, a Research row on the tally it had open,
 * a Commenting row on its list, and the Projects row inside the project whose
 * page showed last, on its tab (Tyler, 7 Dec 2026: "project doesnt get
 * rememeered. a level in (where content tab is)"). A row pressed again while
 * it shows still goes back to its first page, as before.
 *
 * Kept in this browser, one address per row per person. The route's own
 * search reader checks every value of a kept address, as it does a link's.
 */

type Search = Record<string, unknown>
type Places = Record<string, Search>

const isPlaces = (value: unknown): value is Places =>
  Boolean(value) &&
  typeof value === "object" &&
  !Array.isArray(value) &&
  Object.values(value as object).every((each) => Boolean(each) && typeof each === "object" && !Array.isArray(each))

/** The left panel row an address belongs to. */
export function rowKeyOf(search: Search): string {
  if (typeof search.tool === "string") return `tool:${search.tool}`
  if (typeof search.editor === "string") return `editor:${search.editor}`
  if (typeof search.commenting === "string") return `commenting:${search.commenting}`
  return `section:${typeof search.section === "string" ? search.section : "projects"}`
}

/** The address's own values: none empty, and never the account window, which is over any page. */
function placeOf(search: Search): Search {
  return Object.fromEntries(Object.entries(search).filter(([key, value]) => value !== undefined && key !== "account"))
}

function usePlaces() {
  const owner = useKeptOwner()
  return useKept<Places>(keptKey("projects-row-places", owner), {}, isPlaces)
}

/** Keeps the dashboard's address under the row it belongs to, as it changes. */
export function useKeepRowPlace(search: Search) {
  const [, setPlaces] = usePlaces()
  const json = JSON.stringify(placeOf(search))
  React.useEffect(() => {
    const place = JSON.parse(json) as Search
    setPlaces((previous) => ({ ...previous, [rowKeyOf(place)]: place }))
  }, [json, setPlaces])
}

/**
 * Where a row's press goes: the address it was left at, or its first page.
 * `keep` may drop a kept value that no longer applies, such as a row since
 * deleted.
 */
export function useRowPlace() {
  const [places] = usePlaces()
  return React.useCallback(
    (start: Search, keep: (place: Search) => Search = (place) => place): Search => {
      const kept = places[rowKeyOf(start)]
      return kept && rowKeyOf(kept) === rowKeyOf(start) ? keep(kept) : start
    },
    [places]
  )
}

/** Where the Projects row's kept project page is held in its place: never a key of the dashboard's own address. */
const PROJECT_PAGE = "projectPage"

/**
 * Keeps a project's page as the Projects row's place while it shows, so the
 * row reopens inside it. Leaving through the list of projects keeps the list
 * instead, since the dashboard keeps its own address over it.
 */
export function useKeepProjectPage(enabled: boolean) {
  const [, setPlaces] = usePlaces()
  const href = useRouterState({ select: (state) => state.location.href })
  const kept = enabled && projectsPageKind(href) === "project" ? keptProjectsHref(href) : null
  React.useEffect(() => {
    if (!kept) return
    setPlaces((previous) => ({ ...previous, [rowKeyOf({})]: { [PROJECT_PAGE]: kept } }))
  }, [kept, setPlaces])
}

/**
 * Forgets the Projects row's kept project page: leaving a project through its
 * own Projects row means the list, so the row opens the list next.
 */
export function useForgetProjectPage() {
  const [, setPlaces] = usePlaces()
  return React.useCallback(
    () =>
      setPlaces((previous) => {
        const { [rowKeyOf({})]: kept, ...rest } = previous
        return kept && PROJECT_PAGE in kept ? rest : previous
      }),
    [setPlaces]
  )
}

/** The project page a kept place opens, or null for a place on the dashboard. */
export function projectPageOf(place: Search): string | null {
  const href = place[PROJECT_PAGE]
  return typeof href === "string" && projectsPageKind(href) === "project" ? href : null
}

/** The project a kept project page is for. */
export function projectIdOfPage(href: string): string {
  return new URL(href, "http://content.local").pathname.split("/")[3] ?? ""
}

