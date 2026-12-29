import { postDocumentListingIds, type PostDocument } from "@/lib/posts/post-blocks"

/** "Places at a glance" needs this many, or a list of them says nothing the post doesn't. */
export const PLACES_AT_A_GLANCE_MIN = 3

/** The id a place's first card carries, which its line in the list jumps to. */
export function placeAnchor(slug: string): string {
  return `place-${slug}`
}

/** The places a post shows, in the order it shows them, once each. Hidden cards are not in `cards`, so not here. */
export function placesInPost<Card extends { id: string }>(body: PostDocument, cards: Card[]): Card[] {
  const byId = new Map(cards.map((card) => [card.id, card]))
  return postDocumentListingIds(body).flatMap((id) => byId.get(id) ?? [])
}
