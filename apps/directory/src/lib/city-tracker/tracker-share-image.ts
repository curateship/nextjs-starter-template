/** The drawn card for sharing a place, at an address that changes with what it shows (task city-tracker/01, Part 44). */
export const trackerShareImagePath = (slug: string, version: string) =>
  `/city-tracker/share-image/${encodeURIComponent(slug)}?v=${encodeURIComponent(version)}`
