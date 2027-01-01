import { listTimeText } from "@/lib/content-app/list-time"

/**
 * When something happened, in the middle of a sentence: `listTimeText` with a
 * small letter at the front of its words, "just now", "yesterday", so it reads
 * after "Edited" or "Read". A month keeps its capital, "Dec 10".
 */
export function editedWhen(value: string | Date): string {
  const when = listTimeText(value)
  return /^(Just now|Yesterday|None)$/.test(when) ? when.toLowerCase() : when
}
