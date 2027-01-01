import type { ListFilter } from "@/components/shared/list-filters"
import { ALL_TAB } from "@/lib/directory/all-tab"

/** Filter's "Filled in": only the records with something under one of the site's sections of fields. Nothing while the site has none. */
export function filledFilter(
  sections: readonly { slug: string; name: string }[],
  value: string | undefined,
  onPick: (slug: string | undefined) => void
): ListFilter[] {
  if (!sections.length) return []
  return [
    {
      id: "filled",
      label: "Filled in",
      all: "Any",
      value,
      options: sections.map((section) => ({ value: section.slug, label: section.name })),
      onPick,
    },
  ]
}

/** The tab a count opened, last in the header, and only while it shows. */
export const allTab = (showing: string | undefined, count?: number) => (showing === ALL_TAB ? [{ key: ALL_TAB, label: "All", count }] : [])
