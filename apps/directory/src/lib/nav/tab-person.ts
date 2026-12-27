/**
 * One person per page load.
 *
 * Signing in moves to the next page without loading the site again, so what
 * the last person left in this tab's memory was still there for the next one:
 * a dashboard's left page kept by `useLoad`'s `remember`, and words whose save
 * failed. The next person saw it as their own, and one typed letter could save
 * it over theirs. Emptying each of those on its own would leave the next one
 * somebody adds, so the signed-in frame loads the whole site again instead, as
 * signing out, viewing as a member and switching sites already do
 * (Tyler, 27 Dec 2026: "fix all").
 *
 * The same person signing back in, after their session ran out, keeps
 * everything.
 */
let drawnFor: string | null = null

/** The signed-in pages were drawn for this person. Only ever called in the browser: a server draws for everybody. */
export function keepTabPerson(userId: string) {
  drawnFor = userId
}

/** Whether this tab still holds what was drawn for somebody else. */
export function tabHoldsSomebodyElse(userId: string) {
  return drawnFor !== null && drawnFor !== userId
}
