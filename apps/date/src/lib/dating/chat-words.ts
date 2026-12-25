/**
 * What a chat's words say about numbers, days and languages, worked out from
 * the text and never from what the AI says about it (task "features/12").
 */

import { CHAT_APP_WORDS, CHAT_APPS, UNDO_SECONDS } from "./options"

/** At most this many short messages in one answer, in a chat app only (part 33). */
const MOST_BURSTS = 3

/** A draft's messages: an empty line starts the next one, in a chat app. A dating app sends one. */
export function burstsOf(text: string, inChatApp: boolean): string[] {
  const words = text.trim()
  if (!inChatApp) return words ? [words] : []
  const parts = words.split(/\n\s*\n/).map((part) => part.trim()).filter(Boolean)
  return parts.length <= MOST_BURSTS ? parts : [...parts.slice(0, MOST_BURSTS - 1), parts.slice(MOST_BURSTS - 1).join("\n")]
}

/** Whether a message goes by itself in the ten seconds after Send, and not at a time the member picked. */
export function goesNow({ sendAt, createdAt }: { sendAt: Date | string | null; createdAt: Date | string }): boolean {
  return sendAt !== null && new Date(sendAt).getTime() - new Date(createdAt).getTime() <= UNDO_SECONDS * 1_000
}

/** Every number long enough to be somebody's, as its digits. */
function numbersIn(text: string): string[] {
  return (text.match(/\+?\d[\d\s().-]{5,}\d/g) ?? []).map((found) => found.replace(/\D/g, "")).filter((digits) => digits.length >= 7)
}

/** Every "@name" in the words. */
function handlesIn(text: string): string[] {
  return (text.match(/(?<![\w.])@[A-Za-z0-9._]{3,40}/g) ?? []).map((handle) => handle.slice(1).replace(/\.+$/, "").toLowerCase())
}

/**
 * A number or a username in the AI's words that it was not given to send, or
 * null (part 9; Tyler, 24 Dec 2026: "I choose"). `allowed` is the one address
 * the question offered.
 */
export function strayAddress(text: string, allowed: string): string | null {
  const given = allowed.replace(/\D/g, "")
  const number = numbersIn(text).find((digits) => !given || !(given.endsWith(digits.replace(/^0+/, "")) || digits.endsWith(given)))
  if (number) return number
  return handlesIn(text).find((handle) => handle !== allowed.toLowerCase()) ?? null
}

const APP_NAMED = new RegExp(`\\b(${CHAT_APPS.filter((app) => app !== "text").map((app) => CHAT_APP_WORDS[app].name).join("|")})\\b`, "i")
const MY_NUMBER = /\b(my (number|cell|phone)|text me|message me on|add me on)\b/i

/** Whether a message of ours suggests moving to a chat app: once one went, the AI never suggests it again by itself (part 11). */
export function suggestsMoving(text: string): boolean {
  return APP_NAMED.test(text) || MY_NUMBER.test(text) || numbersIn(text).length > 0
}

export function endsWithQuestion(text: string): boolean {
  return /[?？]["'”’)\s]*$/.test(text.trim())
}

/** A map link to a place, for the draft that confirms a date (part 51). */
export function mapLink(place: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place.trim())}`
}

/** A usual place as the member typed it, "Bar Lucca, wine, quiet": its name, and what to pick it by. */
export function placeParts(place: string): { name: string; about: string } {
  const [name, ...about] = place.split(",")
  return { name: name.trim(), about: about.join(",").trim() }
}
