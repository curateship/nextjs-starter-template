/**
 * The words typed to somebody but not sent, kept in this browser tab by chat,
 * so opening another lead never loses them. A browser that blocks its storage
 * loses only that: the box still works.
 */

const keyOf = (matchId: string) => `date-unsent:${matchId}`

export function readUnsent(matchId: string): string {
  try {
    return window.sessionStorage.getItem(keyOf(matchId)) ?? ""
  } catch {
    return ""
  }
}

export function keepUnsent(matchId: string, text: string): void {
  try {
    if (text) window.sessionStorage.setItem(keyOf(matchId), text)
    else window.sessionStorage.removeItem(keyOf(matchId))
  } catch {
    // Storage is blocked or full.
  }
}

/** Once a message went: its words go, unless something else was typed there meanwhile. */
export function forgetSent(matchId: string, sent: string): void {
  if (readUnsent(matchId) === sent) keepUnsent(matchId, "")
}
