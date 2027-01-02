import { createFileRoute, redirect } from "@tanstack/react-router"

/** The address My applications had until 2 Jan 2027. Saved menu links and sent emails still open it. */
export const Route = createFileRoute("/my-applications")({
  beforeLoad: ({ location }) => {
    throw redirect({ to: "/my/applications", search: location.search as object, replace: true })
  },
})
