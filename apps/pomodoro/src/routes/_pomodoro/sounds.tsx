import { createFileRoute } from "@tanstack/react-router"

import { SoundsPage } from "@/components/pomodoro/sounds-page"
import { mediaViewSearch } from "@/lib/pomodoro/shared-media"

/** The eight ambient loops; four free, four Pro. */
export const Route = createFileRoute("/_pomodoro/sounds")({
  // The open tab lives in the address, so a reload or Back keeps it.
  validateSearch: mediaViewSearch,
  head: () => ({ meta: [{ title: "Sounds - Flowfly" }] }),
  component: SoundsRoute,
})

function SoundsRoute() {
  const { show } = Route.useSearch()
  const navigate = Route.useNavigate()
  return (
    <SoundsPage
      view={show ?? "catalogue"}
      onViewChange={(next) =>
        void navigate({ search: next === "catalogue" ? {} : { show: next }, replace: true })
      }
    />
  )
}
