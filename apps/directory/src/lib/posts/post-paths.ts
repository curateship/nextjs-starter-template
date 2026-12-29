/** Where a post is read, and where an admin sees one as a page before readers do (task posts/01, Part 7). */
export function postPath(slug: string): string {
  return `/posts/${slug}`
}

export function postPreviewPath(id: string): string {
  return `/post-preview/${id}`
}

/** The drawn picture of a post with no photo, for a shared link. */
export function postShareImagePath(slug: string, version: string): string {
  return `/posts/share-image/${encodeURIComponent(slug)}?v=${encodeURIComponent(version)}`
}

/**
 * The mark an admin's link to a post carries (Part 48). The page keeps it in
 * that browser, takes it out of the address, and shows its Edit button there.
 */
export const EDIT_MARK = { name: "from", value: "admin" } as const

export function markedPostUrl(siteUrl: string, slug: string): string {
  return `${siteUrl}${postPath(slug)}?${EDIT_MARK.name}=${EDIT_MARK.value}`
}
