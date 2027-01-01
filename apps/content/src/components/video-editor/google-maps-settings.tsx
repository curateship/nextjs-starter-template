import { ApiKeyField } from "@/components/content-app/app-settings/api-key"
import {
  getRouteErrorMessage,
  loadMapsBrowserKeyStatus,
  loadMapsKeyStatus,
  removeMapsBrowserKey,
  removeMapsKey,
  saveMapsBrowserKey,
  saveMapsKey,
  testMapsKey,
} from "@/lib/api/video/route"

/**
 * Google Maps in the ⋮ of Projects: the route map's two Google Maps keys (route-map.md), as
 * Directory keeps its two. The server's never leaves the server; the page's
 * is sent to the owner's browser, so it is limited to the site's address.
 */
export default function GoogleMapsSettings() {
  return (
    <>
      <ApiKeyField
        storageId="video-google-maps-key"
        label="Key for the server"
        help="Looks a walk's 📍 places up and makes the corner and opening map images. It needs the Geocoding and Maps Static APIs and no website limit; it never leaves the server. A place costs about half a cent to look up, a map image a fifth of a cent, and Test looks up one place."
        company="Google Maps"
        notSet="Find places and Put on the video need one."
        removeWarning="Find places and Put on the video stop until a key is pasted again. Places already found and map images already on a video stay."
        load={loadMapsKeyStatus}
        save={saveMapsKey}
        remove={removeMapsKey}
        test={testMapsKey}
        errorMessage={getRouteErrorMessage}
      />
      <ApiKeyField
        storageId="video-google-maps-browser-key"
        label="Key for the page"
        help="Draws Google's map in a walk's Route tab and on a project's Map. It needs the Maps JavaScript API. Your browser is sent it, so in Google's console limit it to this site's address. The Route tab's map shows whether Google takes it."
        company="Google Maps"
        notSet="The route's map needs one."
        removeWarning="The Route tab and the project's Map stop drawing Google's map until a key is pasted again. Places and map images stay."
        load={loadMapsBrowserKeyStatus}
        save={saveMapsBrowserKey}
        remove={removeMapsBrowserKey}
        errorMessage={getRouteErrorMessage}
      />
    </>
  )
}
