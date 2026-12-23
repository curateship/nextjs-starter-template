/**
 * A property without a photo is shared with a drawn card, the same card a
 * listing and an event get (task real-estate/01, Part 20). Where an event's
 * card has its date, a property's has its price, rooms and neighbourhood, and
 * an ended one says Sold, Rented or No longer available with no price. The
 * drawing itself is `lib/directory/listing-share-image.ts`.
 */

/** "$899,000 · 3 bd · 2 ba · Leslieville", with whatever there is to say. */
export function realEstateShareLine(parts: { price: string; specs: string; neighbourhood: string }): string {
  return [parts.price, parts.specs, parts.neighbourhood].filter(Boolean).join(" · ")
}

export function realEstateShareImagePath(slug: string, version: string): string {
  return `/real-estate/share-image/${encodeURIComponent(slug)}?v=${encodeURIComponent(version)}`
}

export function realEstateShareImageUrl(siteUrl: string, slug: string, version: string): string {
  return new URL(realEstateShareImagePath(slug, version), siteUrl).toString()
}
