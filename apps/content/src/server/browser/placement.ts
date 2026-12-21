/**
 * Where the profile browsers run: on this Mac, or on the live server.
 *
 * **On a Mac** nothing is set. Each browser publishes its three ports on
 * 127.0.0.1 and everything reaches it there, the window included. That is how
 * it worked before the live server ran browsers, and it has not changed.
 *
 * **On server1** `PROMO_BROWSER_NETWORK` names the Docker network the browsers
 * join (Coolify's `coolify`), and both Content apps get it. Then:
 *
 * - A browser publishes nothing on the server's address except its video
 *   port. The browser program reaches its command port by its container's
 *   name on that network.
 * - The window is served by Content Browser at `/browser-window/<session>/`
 *   on Content's own address, behind Content's sign-in
 *   (`window-gateway.ts`), never on a port of its own.
 * - The video goes straight from the browser to the viewer, so Neko is told
 *   the server's public address (`PROMO_BROWSER_PUBLIC_IP`).
 * - The Docker housekeeping (idle browsers, dead ones, leftovers) is the
 *   browser program's, because Content Web has no Docker to ask.
 *
 * The network is shared with every app on the server, so a browser's command
 * key and Neko's password are what keep other containers out, not the
 * network. See `workspace/docs/browser/isolated-sessions.md`.
 */

type PlacementEnv = Record<string, string | undefined>

export type BrowserPlacement =
  | { where: "this machine" }
  | { where: "network"; network: string; publicIp: string }

/** Where the window is served on the live site, under Content's own address. */
export const WINDOW_PATH = "/browser-window"

/**
 * What the window's address carries as the stream password on the live site.
 *
 * Neko's own page only signs in by itself when its address has both a name
 * and a password, so it gets this word. The window's server swaps it for the
 * real password on the way to the browser, and the real one never reaches the
 * page.
 */
export const WINDOW_PASSWORD_STAND_IN = "content"

export function browserPlacement(env: PlacementEnv = process.env): BrowserPlacement {
  const network = env.PROMO_BROWSER_NETWORK?.trim() ?? ""
  if (!network) return { where: "this machine" }
  return { where: "network", network, publicIp: env.PROMO_BROWSER_PUBLIC_IP?.trim() ?? "" }
}

/**
 * The browser program's own check before it opens anything on the server. A
 * missing public address would give every window a black picture, which is
 * much harder to trace than this sentence in the log.
 */
export function assertPlacementComplete(placement: BrowserPlacement): void {
  if (placement.where === "network" && !placement.publicIp) {
    throw new Error(
      "PROMO_BROWSER_NETWORK is set but PROMO_BROWSER_PUBLIC_IP is not. Set it to the server's public address, or the window's picture cannot reach anybody."
    )
  }
}

/** A browser's container name, made from its session id. */
export function containerName(sessionId: string): string {
  return `promo-browser-${sessionId.slice(0, 8)}`
}

/** Where the browser program reaches a browser's command port. */
export function commandHost(sessionId: string, placement: BrowserPlacement = browserPlacement()): string {
  return placement.where === "network" ? containerName(sessionId) : "127.0.0.1"
}
