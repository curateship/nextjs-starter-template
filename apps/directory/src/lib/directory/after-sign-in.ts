/**
 * What a signed-out visitor clicked before they were sent to sign in, so the
 * page they come back to finishes it (task polish/39, Part 11).
 *
 * It is kept in their own browser tab and never in the address: a link is
 * shared, and a shared link must not make somebody else follow or save. It is
 * used once, on the page and for the thing it was clicked on, and forgotten
 * after half an hour. Somebody who signs in from an emailed link lands in
 * another tab, which knows nothing of it, so nothing is done for them.
 */
type Unfinished = { kind: "save" | "follow"; id: string; page: string; at: number }

const KEY = "directory-after-sign-in"
const KEPT_MS = 30 * 60 * 1000

const thisPage = () => `${window.location.pathname}${window.location.search}`

/** Sends the visitor to sign in and back to this page, remembering what they clicked. */
export function signInToFinish(kind: Unfinished["kind"], id: string) {
  const page = thisPage()
  const unfinished: Unfinished = { kind, id, page, at: Date.now() }
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify(unfinished))
  } catch {
    // Storage is switched off. Signing in still works, and they click again.
  }
  window.location.assign(`/login?redirect=${encodeURIComponent(page)}`)
}

/** Whether this is what the visitor clicked before signing in. A yes is given once. */
export function takeUnfinished(kind: Unfinished["kind"], id: string): boolean {
  try {
    const kept = JSON.parse(window.sessionStorage.getItem(KEY) ?? "null") as Unfinished | null
    if (!kept || kept.kind !== kind || kept.id !== id || kept.page !== thisPage()) return false
    window.sessionStorage.removeItem(KEY)
    return Date.now() - kept.at < KEPT_MS
  } catch {
    return false
  }
}
