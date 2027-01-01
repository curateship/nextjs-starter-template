import { createFileRoute, redirect } from "@tanstack/react-router"

/**
 * An old address of the Listings pages. The featured plans are in the
 * Listings dashboard's left ⋮, so this opens the dashboard with that menu
 * open.
 */
export const Route = createFileRoute("/_authenticated/admin/listing-featured")({
  beforeLoad: () => {
    throw redirect({ to: "/admin/listings", search: { menu: "plans" }, replace: true })
  },
})
