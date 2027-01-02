import { createFileRoute, redirect } from "@tanstack/react-router"

import { BusinessOverview } from "@/components/my-dashboard/business-pages"

export const Route = createFileRoute("/my/business/")({
  loader: async ({ parentMatchPromise }) => {
    const data = (await parentMatchPromise).loaderData
    // Somebody with a page about themselves and no listing has People alone.
    if (data && !data.listings.length && data.people.pages.length) {
      throw redirect({ to: "/my/business/people", search: {}, replace: true })
    }
  },
  component: BusinessOverview,
})
