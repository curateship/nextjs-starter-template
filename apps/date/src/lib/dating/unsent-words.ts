/**
 * The words typed to somebody but not sent, kept in this browser tab by chat,
 * so opening another lead never loses them. A lead with a chat in two apps has
 * words for each. A browser that blocks its storage loses only that: the box
 * still works.
 */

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

/** Once a message went: its words go, unless something else was typed there meanwhile. */
export function forgetSent(matchId: string, chatId: string | null, sent: string): void {
  if (readUnsent(matchId, chatId) === sent) keepUnsent(matchId, chatId, "")
}
