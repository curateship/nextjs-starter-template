/**
 * The carousel editor's address names the carousel it has open,
 * `?carousel=<id>`. Without it the project opens on the carousel this person
 * last had open, or its first. `?from=drafts` says it was opened from
 * Content's Status Draft, which the back button returns to
 * (`workspace/docs/content-app.md`, "The carousel editor").
 */
export type CarouselSearch = { carousel?: string; from?: "drafts" }

export function readCarouselSearch(search: Record<string, unknown>): CarouselSearch {
  const carousel = search.carousel
  return {
    ...(typeof carousel === "string" && /^[A-Za-z0-9-]{1,36}$/.test(carousel) ? { carousel } : {}),
    ...(search.from === "drafts" ? { from: "drafts" as const } : {}),
  }
}
