import * as React from "react"
import { getRouteApi } from "@tanstack/react-router"

import { openHeldNotes } from "@/lib/travel/held-notes"

/** For each of Travel's pages: writing whose save was refused is only ever sent again for the person who wrote it. */
export function useHeldNotes() {
  const userId = getRouteApi("/_authenticated").useLoaderData().user.id
  React.useEffect(() => openHeldNotes(userId), [userId])
  return userId
}
