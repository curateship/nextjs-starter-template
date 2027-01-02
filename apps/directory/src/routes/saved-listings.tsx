import { createFileRoute, redirect } from "@tanstack/react-router"

/** The address Saved had until 2 Jan 2027. Saved menu links and sent emails still open it. */
export const Route = createFileRoute("/saved-listings")({
  beforeLoad: ({ location }) => {
    throw redirect({ to: "/my/saved", search: location.search as object, replace: true })
  },
})
