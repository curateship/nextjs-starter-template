import { readOneOf, readPage, readSearchText } from "@/lib/nav/list-search"
import { PUBLIC_POST_SORTS, type PublicPostSort } from "@/lib/posts/post-sort"

/** What the Posts page's address holds. A kind's own page has the same without `kind`. */
export type PublicPostsSearch = {
  page?: number
  q?: string
  /** A category's address. */
  category?: string
  kind?: string
  sort?: PublicPostSort
}

const SLUG = /^[a-z0-9-]{1,160}$/
const readSlug = (value: unknown) => (typeof value === "string" && SLUG.test(value) ? value : undefined)

/** Anything unexpected is left out. Newest is the order it opens on, so the address never says it. */
export function readPublicPostsSearch(search: Record<string, unknown>): PublicPostsSearch {
  const sort = readOneOf(search.sort, PUBLIC_POST_SORTS)
  return {
    page: readPage(search.page),
    q: readSearchText(search.q)?.slice(0, 120) || undefined,
    category: readSlug(search.category),
    kind: readSlug(search.kind),
    sort: sort === "newest" ? undefined : sort,
  }
}

/** A page of the list, with what narrows it kept. */
export function publicPostsHref(path: string, search: PublicPostsSearch): string {
  const parameters = new URLSearchParams()
  if (search.q) parameters.set("q", search.q)
  if (search.category) parameters.set("category", search.category)
  if (search.kind) parameters.set("kind", search.kind)
  if (search.sort) parameters.set("sort", search.sort)
  if (search.page && search.page > 1) parameters.set("page", String(search.page))
  const query = parameters.toString()
  return query ? `${path}?${query}` : path
}
