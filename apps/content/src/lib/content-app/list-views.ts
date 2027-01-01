import type { SavedViewValues } from "@/lib/saved-views"

/** The saved views' kind for a dashboard's own list. Saved, so never renamed. */
export const LIST_VIEW_KIND = "content-list"

/**
 * What a saved view of each list keeps: the words searched and its filters, as
 * the address names them. The list's name is saved with every view, so it is
 * never renamed.
 */
export const LIST_VIEW_KEYS = {
  profiles: ["q", "profileEmail", "folder", "label", "tag"],
  proxies: ["q", "test", "proxyKind", "grade", "proxySeller", "country"],
  emails: ["q", "emailState", "app", "folder", "label", "tag"],
  accounts: ["q", "platform", "show", "status", "importance", "tag", "missing", "reason"],
} as const

export type ListViewName = keyof typeof LIST_VIEW_KEYS

export function isListViewName(name: string): name is ListViewName {
  return Object.hasOwn(LIST_VIEW_KEYS, name)
}

/** Only the filters that are set, and nothing else the address or a request holds. Opening a view reads each value again. */
export function keptListView(name: ListViewName, values: Record<string, unknown>): SavedViewValues {
  return Object.fromEntries(
    LIST_VIEW_KEYS[name].flatMap((key) => {
      const value = values[key]
      return typeof value === "string" && value.trim() && value.length <= 200 ? [[key, value]] : []
    })
  )
}
