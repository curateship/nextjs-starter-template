import type { DrawnCard } from "@/lib/travel/repeat-cards"

/** What the Board's cards can leave out (Travel features 9, parts 98 and 99). The name, the time and the warnings always show. */
export const CARD_PARTS = ["picture", "place", "cost", "stars", "google"] as const
export type CardPart = (typeof CARD_PARTS)[number]
export const CARD_PART_LABEL: Record<CardPart, string> = {
  picture: "Picture",
  place: "Place",
  cost: "Cost",
  stars: "Stars",
  google: "Google's rating",
}

/** The parts left out, as this browser remembers them: "picture,cost". */
export const readHiddenParts = (saved: string | null): ReadonlySet<CardPart> =>
  new Set(CARD_PARTS.filter((part) => saved?.split(",").includes(part)))

/** Where a card is: its place's name, or the address when the card is called after the place. */
export function placeLine({ title, place }: Pick<DrawnCard, "title" | "place">) {
  const name = place?.name?.trim()
  return (name && name.toLowerCase() !== title.trim().toLowerCase() ? name : place?.address?.trim()) || null
}
