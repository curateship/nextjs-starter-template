import { createFileRoute } from "@tanstack/react-router"

import { SavedListings } from "@/components/directory/saved-listings"
import { routeErrorComponent } from "@/components/shell/route-error"
import { titleHere } from "@/lib/api/directory/page-title"
import { getSaveErrorMessage, loadDirectoryIsOn, loadMySaved } from "@/lib/api/directory/saves"
import { loadMyRealEstateMail } from "@/lib/api/real-estate/saves"

export const Route = createFileRoute("/_authenticated/saved-listings")({
  // The lists, and each site's real estate emails (task real-estate/01, Parts 40 and 41).
  loader: async () => {
    const [saved, mail] = await Promise.all([loadMySaved(), loadMyRealEstateMail()])
    // Only an empty page has a use for the way to the directory.
    const directoryOn = !saved.length && !mail.length && (await loadDirectoryIsOn())
    return { saved, mail, directoryOn }
  },
  head: async ({ matches }) => ({ meta: [await titleHere("Saved", matches)] }),
  component: SavedListingsRoute,
  errorComponent: routeErrorComponent(getSaveErrorMessage),
})

function SavedListingsRoute() {
  const { saved, mail, directoryOn } = Route.useLoaderData()
  return <SavedListings initial={saved} mail={mail} directoryOn={directoryOn} />
}
