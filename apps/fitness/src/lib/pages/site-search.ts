export type SiteSearchResult = {
  type: string
  title: string
  snippet: string
  path: string
}

const SNIPPET_LENGTH = 180

/** A literal contains-match pattern; typed SQL wildcard characters stay literal. */
export function siteSearchPattern(query: string): string {
  return `%${query.replace(/[\\%_]/g, "\\$&")}%`
}

/** A short plain-text excerpt centred near the matching words. */
export function searchSnippet(text: string, query: string): string {
  const words = text.replace(/\s+/g, " ").trim()
  if (words.length <= SNIPPET_LENGTH) return words

  const matchAt = words.toLocaleLowerCase().indexOf(query.toLocaleLowerCase())
  const start = Math.max(0, matchAt < 0 ? 0 : matchAt - 60)
  const end = Math.min(words.length, start + SNIPPET_LENGTH)
  return `${start > 0 ? "…" : ""}${words.slice(start, end).trim()}${end < words.length ? "…" : ""}`
}

/** The longest search word the browser tab shows before it is cut. */
const TAB_QUERY_MAX = 60

/**
 * The Search page's name in the browser tab: the word searched and then
 * "Search", so two search tabs can be told apart. A long word is cut, since a
 * tab has room for a few words at most.
 */
export function siteSearchTabTitle(query: string | undefined): string {
  const word = query?.trim()
  if (!word) return "Search"
  const shown = word.length > TAB_QUERY_MAX ? `${word.slice(0, TAB_QUERY_MAX).trimEnd()}…` : word
  return `${shown} · Search`
}
