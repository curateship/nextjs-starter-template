import { createFileRoute } from "@tanstack/react-router"

import { SavedListings } from "@/components/directory/saved-listings"
import { routeErrorComponent } from "@/components/shell/route-error"
import { titleHere } from "@/lib/api/directory/page-title"
import { getSaveErrorMessage, loadDirectoryIsOn, loadMySaved } from "@/lib/api/directory/saves"
import { loadMyFollows, loadMySavedMapKey } from "@/lib/api/my-dashboard/member"
import { loadMyRealEstateMail } from "@/lib/api/real-estate/saves"

export const Route = createFileRoute("/my/_member/saved")({
  // The lists, and the site's real estate emails (task real-estate/01, Parts 40 and 41).
  loader: async () => {
    const [saved, mail, follows, mapKey] = await Promise.all([
      loadMySaved(),
      loadMyRealEstateMail(),
      loadMyFollows(),
      loadMySavedMapKey(),
    ])
    // Only an empty page has a use for the way to the directory.
    const directoryOn = !saved.length && !mail.length && !follows.length && (await loadDirectoryIsOn())
    return { saved, mail, follows, mapKey, directoryOn }
  },
  head: async ({ matches }) => ({ meta: [await titleHere("Saved", matches)] }),
  component: SavedRoute,
  errorComponent: routeErrorComponent(getSaveErrorMessage),
})

function SavedRoute() {
  const { saved, ...rest } = Route.useLoaderData()
  return <SavedListings initial={saved} {...rest} />
}
