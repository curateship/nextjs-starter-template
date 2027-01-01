import { createFileRoute } from "@tanstack/react-router"

import { BackgroundsPage } from "@/components/pomodoro/backgrounds-page"
import { mediaViewSearch } from "@/lib/pomodoro/shared-media"

/** The eight background scenes; four free, four Pro. */
export const Route = createFileRoute("/_pomodoro/backgrounds")({
  // The open tab lives in the address, so a reload or Back keeps it.
  validateSearch: mediaViewSearch,
  head: () => ({ meta: [{ title: "Backgrounds - Flowfly" }] }),
  component: BackgroundsRoute,
})

function BackgroundsRoute() {
  const { show } = Route.useSearch()
  const navigate = Route.useNavigate()
  return (
    <BackgroundsPage
      view={show ?? "catalogue"}
      onViewChange={(next) =>
        void navigate({ search: next === "catalogue" ? {} : { show: next }, replace: true })
      }
    />
  )
}
