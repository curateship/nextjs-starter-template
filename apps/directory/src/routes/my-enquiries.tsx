import { createFileRoute, redirect } from "@tanstack/react-router"

/** The address My enquiries had until 2 Jan 2027. Saved menu links and sent emails still open it. */
export const Route = createFileRoute("/my-enquiries")({
  beforeLoad: ({ location }) => {
    throw redirect({ to: "/my/enquiries", search: location.search as object, replace: true })
  },
})
