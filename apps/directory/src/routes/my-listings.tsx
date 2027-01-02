import { createFileRoute, redirect } from "@tanstack/react-router"

import { BUSINESS_ENTRY_PATHS, entryForOldSearch, isProfilePart, readBusinessSearch } from "@/lib/my-dashboard/entries"

/** The address the business dashboard had until 2 Jan 2027. Emails already sent, and Stripe, still come back to it. */
export const Route = createFileRoute("/my-listings")({
  beforeLoad: ({ location }) => {
    const old = location.search as Record<string, unknown>
    if (isProfilePart(old.account)) throw redirect({ to: "/my/profile", search: { account: old.account }, replace: true })
    const search = readBusinessSearch(old)
    throw redirect({ to: BUSINESS_ENTRY_PATHS[entryForOldSearch(search)], search, replace: true })
  },
})
