import { useMatch } from "@tanstack/react-router"

import { PROJECTS_LAST_PICKED_KEY } from "@/lib/social/panel-keys"

/**
 * The project the Projects table shows on the right when you come back to it
 * (Tyler, 5 Dec 2026: "make the project table dashboard remember its last
 * selected"): the row last picked there, or the project whose page was last
 * open, whichever came later. The dashboard's own memory of where it was
 * (`dashboard-place.ts`) can't hold it, because opening a project from its row
 * leaves the dashboard before that memory is written. Kept in this browser,
 * one per person; a browser that blocks storage simply starts on the first row.
 */
export function readLastPickedProject(userId: string | null): string | null {
  if (!userId) return null
  try {
    return window.localStorage.getItem(storageKey(userId))
  } catch {
    return null
  }
}

export function rememberPickedProject(userId: string | null, projectId: string) {
  if (!userId) return
  try {
    window.localStorage.setItem(storageKey(userId), projectId)
  } catch {
    // Not kept: the table opens on its first row next time, as before.
  }
}

/**
 * One step of coming back to the table: which project to ask the address for,
 * if any, and whether the remembered one is still being waited for. It is asked
 * for until it shows, since the dashboard's memory of where it was and its
 * first row may each land a moment after it; once it shows, or when it is gone
 * from the list, only an open project missing from the list is replaced, by
 * the first row, so the right panel is never empty.
 */
export function comeBackStep(
  comingBack: string | null,
  openId: string | undefined,
  ids: readonly string[]
): { ask: string | null; comingBack: string | null } {
  if (comingBack && ids.includes(comingBack) && openId !== comingBack) return { ask: comingBack, comingBack }
  const showing = Boolean(openId && ids.includes(openId))
  return { ask: showing ? null : (ids[0] ?? null), comingBack: null }
}

/**
 * The signed-in person, whose pick is kept apart from anyone else's in this
 * browser. Null on a guest's address, which an admin can open too: it sits
 * outside the signed-in pages, and nothing is remembered there.
 */
export function useSignedInUserId(): string | null {
  return useMatch({ from: "/_authenticated", shouldThrow: false })?.loaderData?.user.id ?? null
}

function storageKey(userId: string) {
  return `${PROJECTS_LAST_PICKED_KEY}-${userId}`
}
