import * as React from "react"
import { getRouteApi } from "@tanstack/react-router"

import { nameMissingKeys } from "@/lib/travel/errors"

/** Whether the person signed in is an admin, who can add a missing key. */
export function useIsAdmin() {
  return getRouteApi("/_authenticated").useLoaderData().user.role === "admin"
}

/** For each of Travel's pages: an error about a missing key names it to an admin, and to nobody else. */
export function useMissingKeyNames() {
  const admin = useIsAdmin()
  React.useEffect(() => nameMissingKeys(admin), [admin])
}
