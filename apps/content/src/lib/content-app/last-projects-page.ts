import { editorAt } from "@/lib/content-app/editor-came-from"

/**
 * The page Projects in the left menu goes back to (Tyler, 7 Dec 2026: "Make
 * project remember the last project page I was in instead of the projects
 * listing", then "make sure it repopen the exact page it was closed at";
 * `workspace/docs/coming-back.md`).
 *
 * Every page of Projects counts: the dashboard itself, a project's page, and
 * the video, carousel and Thumbnail editors. Its whole address is kept, less
 * the keys that do something once (below), so a page several steps deep
 * comes back as it was left.
 */

type ProjectsPageKind = "dashboard" | "project" | "video" | "carousel" | "thumbnail"

/** A kept page: its address and, for an editor, the page its back arrow returns to. */
export type LastProjectsPage = { href: string; cameFrom: string | null }

export const LAST_PAGE_HREF_MAX = 2000

/**
 * Keys that do something once rather than say where the page is: a new
 * thumbnail made from a frame (`frame`, `shape`), a window or rail panel the
 * editor opens on arrival (`panel`), New post with a failed post's words
 * (`newPost`), the account window over any page (`account`) and the setting the
 * left ⋮ opens on (`settings`, with Google's answer, `youtube_error`). Coming back
 * must never make a second thumbnail or open a window nobody asked for.
 */
const ONCE_KEYS = ["frame", "shape", "panel", "newPost", "account", "settings", "youtube_error"]

const PROJECT_PAGE = /^\/admin\/projects\/([A-Za-z0-9-]{1,36})\/?$/

function urlOf(href: string): URL | null {
  if (!href.startsWith("/") || href.startsWith("//")) return null
  try {
    return new URL(href, "http://content.local")
  } catch {
    return null
  }
}

/** Which page of Projects an address is, or null for any other page. */
export function projectsPageKind(href: string): ProjectsPageKind | null {
  const url = urlOf(href)
  if (!url) return null
  const path = url.pathname
  if (path === "/admin/projects" || path === "/admin/projects/") return "dashboard"
  if (PROJECT_PAGE.test(path)) return "project"
  return editorAt(path)?.editor ?? null
}

/** The address as kept: a page of Projects without its one-time keys, or null. */
export function keptProjectsHref(href: string): string | null {
  if (!projectsPageKind(href)) return null
  const url = urlOf(href)
  if (!url) return null
  for (const key of ONCE_KEYS) url.searchParams.delete(key)
  const kept = `${url.pathname}${url.search}`
  return kept.length <= LAST_PAGE_HREF_MAX ? kept : null
}

/**
 * Where a bare Projects address goes instead: the kept page, unless it is the
 * dashboard itself, whose own memory of where it was takes over
 * (`dashboard-place.ts`).
 */
export function restoreHref(page: LastProjectsPage | null): string | null {
  if (!page) return null
  const href = keptProjectsHref(page.href)
  if (!href || projectsPageKind(href) === "dashboard") return null
  return href
}

export function isLastProjectsPage(value: unknown): value is LastProjectsPage {
  if (!value || typeof value !== "object") return false
  const { href, cameFrom } = value as Record<string, unknown>
  return typeof href === "string" && (cameFrom === null || typeof cameFrom === "string")
}
