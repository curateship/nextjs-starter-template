import { createFileRoute, redirect } from "@tanstack/react-router"

/**
 * An old address of the Listings pages. The featured plans are in
 * General of the Listings dashboard's left ⋮ since 21 Dec 2026, so this opens
 * the dashboard with that menu open.
 */
export const Route = createFileRoute("/_authenticated/admin/listing-featured")({
  beforeLoad: () => {
    throw redirect({ to: "/admin/listings", search: { menu: "plans" }, replace: true })
  },
})
