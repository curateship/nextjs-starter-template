import type { GoogleKeyTest } from "@/lib/api/directory/site-settings"
import type { GoogleMapsApi } from "@/lib/directory/google-maps"

type MapsWindow = Window & {
  google?: { maps?: GoogleMapsApi }
  gm_authFailure?: () => void
  mapKeyReady?: () => void
}

const WAIT_MS = 15_000

/**
 * Whether Google draws a map with this key on this address. A map key only
 * works from the web addresses it was locked to, so only a browser at one of
 * them can tell. It is tried in a small hidden page of its own, because a page
 * can load Google's script once, and the key is the one that first load used.
 */
export function testMapKey(key: string): Promise<GoogleKeyTest> {
  return new Promise((resolve) => {
    const frame = document.createElement("iframe")
    frame.hidden = true
    frame.ariaHidden = "true"
    // A page of this same address with nothing on it: Google checks the address the map is asked for from.
    frame.src = "/robots.txt"
    const timer = window.setTimeout(() => done({ works: false, reason: "Google took too long to answer. Try again in a minute." }), WAIT_MS)
    const done = (answer: GoogleKeyTest) => {
      window.clearTimeout(timer)
      frame.remove()
      resolve(answer)
    }
    frame.onerror = () => done({ works: false, reason: "The test could not start. Try again." })
    frame.onload = () => {
      const scope = frame.contentWindow as MapsWindow | null
      const page = frame.contentDocument
      if (!scope || !page?.body) return done({ works: false, reason: "The test could not start. Try again." })
      scope.gm_authFailure = () => done({ works: false, reason: refusedHere() })
      scope.mapKeyReady = () => {
        const maps = scope.google?.maps
        if (!maps) return done({ works: false, reason: "Google's map did not load. Try again." })
        const box = page.body.appendChild(page.createElement("div"))
        box.style.cssText = "width:200px;height:200px"
        const map = new maps.Map(box, { center: { lat: 43.65, lng: -79.38 }, zoom: 12 })
        // Google says no a moment after the map is drawn, so a drawn map is given that moment.
        maps.event.addListenerOnce(map, "idle", () => void window.setTimeout(() => done({ works: true }), 1_500))
      }
      const script = page.createElement("script")
      script.src = `https://maps.googleapis.com/maps/api/js?${new URLSearchParams({ key, v: "weekly", loading: "async", callback: "mapKeyReady" })}`
      script.onerror = () => done({ works: false, reason: "Google could not be reached. Try again in a minute." })
      page.head.appendChild(script)
    }
    document.body.appendChild(frame)
  })
}

const refusedHere = () =>
  /(^|\.)localhost$/.test(window.location.hostname)
    ? "Google refused it here. A key locked to your live web address does that on the local site, so try it again on live."
    : `Google refused it for ${window.location.hostname}. Check that the key was copied in full and that it is locked to this address.`
