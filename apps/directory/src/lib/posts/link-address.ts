import { looksLikeEmail } from "@/lib/directory/submission-fields"

/** What the Link box says about something it cannot make an address of. */
export const LINK_ADDRESS_PROBLEM = "That isn't a web address."

/** A web address with no https:// in front: "example.com", "www.example.com/menu". */
const BARE_ADDRESS = /^[\p{L}\p{N}-]+(\.[\p{L}\p{N}-]+)*\.\p{L}{2,}(:\d+)?([/?#].*)?$/u

/**
 * What the Link box saves for what was typed, or null when it is no address
 * (polish/21, Part 12). A post keeps only links that start with https://,
 * http://, mailto:, tel: or / (`written-page-body.ts`) and drops the rest
 * without a word, so the start that is missing is added here.
 */
export function linkAddress(typed: string): string | null {
  const text = typed.trim()
  if (/^(mailto:|tel:)\S/i.test(text) || text.startsWith("/")) return text
  if (/^https?:\/\//i.test(text)) return URL.canParse(text) ? text : null
  if (BARE_ADDRESS.test(text)) return `https://${text}`
  return looksLikeEmail(text) && !/[:/]/.test(text) ? `mailto:${text}` : null
}
