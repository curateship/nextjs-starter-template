import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { createErrorMessage } from "../error-message"
import { routeSchema, type RouteRecord } from "@/lib/video/route"
import { enforceRateLimit } from "@/server/auth/rate-limit"
import { adminGet, adminPost } from "@/server/guards"
import type { ProjectRoute, RoutePictures } from "@/server/video/route"
import type { SavedKeyStatus } from "@/server/video/settings"

export type { ProjectRoute, RoutePictures }

/**
 * The route map's calls (`workspace/docs/route-map.md`). Two Google Maps keys:
 * the server's looks places up and makes map pictures and never leaves the
 * server; the page's, limited to the site's address, is sent to the owner's
 * browser with a route of theirs, because Google's map is drawn by Google's
 * own script in the page.
 */

const describeKeyError = createErrorMessage(
  {
    EMPTY_KEY: "Paste a key first.",
    ENCRYPTION_NOT_CONFIGURED:
      "The server has no encryption key set, so secrets cannot be saved. Set CUSTOM_SHELL_SECRET_ENCRYPTION_KEY first.",
    SECRET_UNREADABLE: "The saved key can no longer be read. Paste it again.",
    RATE_LIMITED: "That has been clicked a lot this hour. Try again later.",
  },
  "Something went wrong with the route or the Google Maps key. Check your connection and try again."
)

/** The server's own sentences, written for the reader, that pass straight through. */
const READER_SENTENCES = [/^Google Maps /, /^Paste a Google Maps key/, /^The route needs/, /^Type the city first/]

/** Google's own reason when it refuses, as the server worded it; the key's codes in words; otherwise one honest line. */
export function getRouteErrorMessage(error: unknown) {
  const message = error instanceof Error ? error.message : typeof error === "string" ? error : ""
  return READER_SENTENCES.some((sentence) => sentence.test(message)) ? message : describeKeyError(error)
}

const videoIdSchema = z.object({ videoId: z.string().min(1).max(36) })

type LoadedRoute = {
  route: RouteRecord
  /** The page key, for Google's map. Null when none is pasted. */
  mapsKey: string | null
  /** Whether the server key is pasted, for Find places and Put on the video. */
  canLookUp: boolean
}

const loadFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(videoIdSchema)
  .handler(async ({ data, context }): Promise<LoadedRoute> => {
    const [{ getOwnedRoute }, settings] = await Promise.all([import("@/server/video/route"), import("@/server/video/settings")])
    // The video is checked as the caller's before either key is read.
    const route = await getOwnedRoute(context.user.id, data.videoId)
    const [mapsKey, serverKey] = await Promise.all([
      settings.getGoogleMapsBrowserKey().catch(() => null),
      settings.getGoogleMapsKey().catch(() => null),
    ])
    return { route, mapsKey, canLookUp: Boolean(serverKey) }
  })

export function loadRoute(videoId: string): Promise<LoadedRoute> {
  return loadFn({ data: { videoId } })
}

const saveFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(videoIdSchema.extend({ route: routeSchema }))
  .handler(({ data, context }) => import("@/server/video/route").then((m) => m.saveOwnedRoute(context.user.id, data.videoId, data.route)))

/** The city, a place moved by hand, or a switch. */
export function saveRoute(videoId: string, route: RouteRecord): Promise<RouteRecord> {
  return saveFn({ data: { videoId, route } })
}

const findFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(videoIdSchema.extend({ city: z.string().max(120), names: z.array(z.string().min(1).max(200)).max(200) }))
  .handler(async ({ data, context }) => {
    // Each press is paid for: a stuck button can't run up Google's bill.
    await enforceRateLimit(`route-find:${context.user.id}`, { maxAttempts: 30, windowSeconds: 3600 })
    const { findOwnedPlaces } = await import("@/server/video/route")
    return findOwnedPlaces(context.user.id, data.videoId, data.city, data.names)
  })

/** Find places: Google looks up each name not found before, at the price the card showed. */
export function findRoutePlaces(videoId: string, city: string, names: string[]): Promise<RouteRecord> {
  return findFn({ data: { videoId, city, names } })
}

const picturesFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(videoIdSchema)
  .handler(async ({ data, context }) => {
    await enforceRateLimit(`route-pictures:${context.user.id}`, { maxAttempts: 30, windowSeconds: 3600 })
    const { makeOwnedRoutePictures } = await import("@/server/video/route")
    return makeOwnedRoutePictures(context.user.id, data.videoId)
  })

/** The corner and opening map pictures, made by Google and kept in the project's media. */
export function makeRoutePictures(videoId: string): Promise<RoutePictures> {
  return picturesFn({ data: { videoId } })
}

const projectRoutesFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ projectId: z.string().min(1).max(36) }))
  .handler(async ({ data, context }) => {
    const [{ listProjectRoutes }, settings] = await Promise.all([import("@/server/video/route"), import("@/server/video/settings")])
    const routes = await listProjectRoutes(context.user.id, data.projectId)
    // The page key goes out only with walks of the caller's to draw.
    return { routes, mapsKey: routes.length ? await settings.getGoogleMapsBrowserKey().catch(() => null) : null }
  })

/** Every walk of the project with a route, for the Content tab's Map. */
export function loadProjectRoutes(projectId: string): Promise<{ routes: ProjectRoute[]; mapsKey: string | null }> {
  return projectRoutesFn({ data: { projectId } })
}

// --- The key ---------------------------------------------------------------------

const loadKeyFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(() => import("@/server/video/settings").then((m) => m.getGoogleMapsKeyStatus()))

const saveKeyFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ apiKey: z.string().min(1).max(300) }))
  .handler(async ({ data }) => {
    const settings = await import("@/server/video/settings")
    await settings.saveGoogleMapsKey(data.apiKey)
    return settings.getGoogleMapsKeyStatus()
  })

const removeKeyFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .handler(async () => {
    const settings = await import("@/server/video/settings")
    await settings.removeGoogleMapsKey()
    return settings.getGoogleMapsKeyStatus()
  })

/** Looks up one place, which Google charges as one lookup: half a cent. */
const testKeyFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ apiKey: z.string().max(300).optional() }))
  .handler(async ({ data }) => {
    const settings = await import("@/server/video/settings")
    const key = data.apiKey?.trim() || (await settings.getGoogleMapsKey())
    if (!key) return { ok: false as const, message: "There is no key to test. Paste one first." }
    try {
      const params = new URLSearchParams({ address: "Union Station, Toronto", key })
      const response = await fetch(`https://maps.googleapis.com/maps/api/geocode/json?${params}`, {
        signal: AbortSignal.timeout(15_000),
        redirect: "error",
      })
      const body = (await response.json()) as { status?: string; error_message?: string }
      return body.status === "OK"
        ? { ok: true as const, message: "Google found a test place with this key." }
        : { ok: false as const, message: `Google refused it: ${body.error_message ?? body.status ?? "no reason given"}.` }
    } catch {
      return { ok: false as const, message: "Google Maps could not be reached. Try again in a moment." }
    }
  })

export function loadMapsKeyStatus(): Promise<SavedKeyStatus> {
  return loadKeyFn()
}
export function saveMapsKey(apiKey: string): Promise<SavedKeyStatus> {
  return saveKeyFn({ data: { apiKey } })
}
export function removeMapsKey(): Promise<SavedKeyStatus> {
  return removeKeyFn()
}
export function testMapsKey(apiKey?: string) {
  return testKeyFn({ data: { apiKey } })
}

// --- The page's key: never tried by the server, since Google refuses it there -----

const loadBrowserKeyFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(() => import("@/server/video/settings").then((m) => m.getGoogleMapsBrowserKeyStatus()))

const saveBrowserKeyFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ apiKey: z.string().min(1).max(300) }))
  .handler(async ({ data }) => {
    const settings = await import("@/server/video/settings")
    await settings.saveGoogleMapsBrowserKey(data.apiKey)
    return settings.getGoogleMapsBrowserKeyStatus()
  })

const removeBrowserKeyFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .handler(async () => {
    const settings = await import("@/server/video/settings")
    await settings.removeGoogleMapsBrowserKey()
    return settings.getGoogleMapsBrowserKeyStatus()
  })

export function loadMapsBrowserKeyStatus(): Promise<SavedKeyStatus> {
  return loadBrowserKeyFn()
}
export function saveMapsBrowserKey(apiKey: string): Promise<SavedKeyStatus> {
  return saveBrowserKeyFn({ data: { apiKey } })
}
export function removeMapsBrowserKey(): Promise<SavedKeyStatus> {
  return removeBrowserKeyFn()
}
