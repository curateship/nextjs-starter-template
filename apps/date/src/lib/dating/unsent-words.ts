import type { PhotoToSend } from "./photo-to-send"

/**
 * What was typed or picked for somebody but not sent, kept in this browser tab
 * by chat, so opening another lead never loses it. A lead with a chat in two
 * apps has words for each. A browser that blocks its storage loses only that:
 * the box still works. A photo is too big for that storage, so it stays in the
 * page's memory and goes with a reload.
 */

/** What a reply box holds. */
export type Unsent = { text: string; photo: PhotoToSend | null }

const photos = new Map<string, PhotoToSend>()

const keyOf = (matchId: string, chatId: string | null) => `date-unsent:${matchId}${chatId ? `:${chatId}` : ""}`

export function readUnsent(matchId: string, chatId: string | null): string {
  try {
    return window.sessionStorage.getItem(keyOf(matchId, chatId)) ?? ""
  } catch {
    return ""
  }
}

export function keepUnsent(matchId: string, chatId: string | null, text: string): void {
  try {
    if (text) window.sessionStorage.setItem(keyOf(matchId, chatId), text)
    else window.sessionStorage.removeItem(keyOf(matchId, chatId))
  } catch {
    // Storage is blocked or full.
  }
}

export function readUnsentPhoto(matchId: string, chatId: string | null): PhotoToSend | null {
  return photos.get(keyOf(matchId, chatId)) ?? null
}

export function keepUnsentPhoto(matchId: string, chatId: string | null, photo: PhotoToSend | null): void {
  if (photo) photos.set(keyOf(matchId, chatId), photo)
  else photos.delete(keyOf(matchId, chatId))
}

/** Once a message went, it goes from here, unless something else was typed or picked there meanwhile. */
export function forgetSent(matchId: string, chatId: string | null, sent: Unsent): void {
  if (readUnsent(matchId, chatId) === sent.text) keepUnsent(matchId, chatId, "")
  if (readUnsentPhoto(matchId, chatId) === sent.photo) keepUnsentPhoto(matchId, chatId, null)
}

/** A message that came back to a chat not on screen. It joins what was typed there since. */
export function bringBack(matchId: string, chatId: string | null, { text, photo }: Unsent): void {
  const typed = readUnsent(matchId, chatId)
  keepUnsent(matchId, chatId, [text, typed === text ? "" : typed].filter((words) => words.trim()).join("\n\n"))
  if (photo) keepUnsentPhoto(matchId, chatId, photo)
}
