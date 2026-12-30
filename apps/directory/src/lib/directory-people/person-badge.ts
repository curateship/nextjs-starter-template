import { badgeSnippet, type ListingBadgeTheme } from "@/lib/directory/listing-badge"

/** The badge somebody with a claimed page puts on their own website (task people/01, Part 56). One size, light or dark. */

export function personBadgePath(personId: string, theme: ListingBadgeTheme): string {
  return `/embed/person/${encodeURIComponent(personId)}?theme=${theme}`
}

export function personBadgeSnippet(input: {
  origin: string
  personId: string
  name: string
  siteName: string
  theme: ListingBadgeTheme
}): string {
  return badgeSnippet({
    origin: input.origin,
    path: personBadgePath(input.personId, input.theme),
    title: `${input.name} on ${input.siteName}`,
    size: "badge",
  })
}
