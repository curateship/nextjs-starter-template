import { formatRelativeTime } from "@/lib/format/format-time"

/**
 * When a draft was last edited, in the words its card, its right panel and
 * Overview's Drafts in progress all use: "just now" or "9 hours ago" inside a
 * day, then the date with its month capitalised ("Nov 27, 2026"). Lowercase
 * so it reads after "Edited"; `upperFirst` starts a line with it.
 */
export function editedWhen(value: string | Date): string {
  const when = formatRelativeTime(value)
  return when === "Just now" ? "just now" : when
}

/** The same words starting a line, as Overview's chip shows them. */
export function upperFirst(words: string): string {
  return words.charAt(0).toUpperCase() + words.slice(1)
}
