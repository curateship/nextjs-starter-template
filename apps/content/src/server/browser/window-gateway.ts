import { createServer, request as httpRequest, type IncomingHttpHeaders, type IncomingMessage, type Server } from "node:http"
import type { Duplex } from "node:stream"

import { and, eq, sql } from "drizzle-orm"

import { decryptSecret } from "@/server/auth/encryption"
import { findSessionContextByToken, isAdmin, SESSION_COOKIE_NAME } from "@/server/auth/security"
import { db as defaultDb, type CustomShellDb } from "@/server/db"

import { browserPlacement, containerName, WINDOW_PATH, type BrowserPlacement } from "./placement"
import { promoBrowserSessions } from "./schema"

/**
 * A profile browser's window on the live site, served under Content's own
 * address at `/browser-window/<session id>/`.
 *
 * Content Browser runs this beside the browser program (Tyler, 20 Dec 2026:
 * "Content Browser"). Content Web could not: the window's picture and its
 * keyboard travel over a websocket, and passing one on from Content Web would
 * mean changing the shell every app shares.
 *
 * **Who gets through.** Every request, the websocket included, has to carry
 * the Content sign-in cookie of an admin who owns the profile whose browser
 * the address names, and that browser has to be running. A person who is not
 * signed in is sent to Content's sign-in page; anybody else gets "Not found".
 * Nobody ever reaches Neko's own sign-in page.
 *
 * **The password never reaches the page.** The window's address carries a
 * stand-in password (`WINDOW_PASSWORD_STAND_IN`), because Neko's page only
 * signs in by itself when it has one. Neko's page sends it back as
 * `?password=` when it opens its websocket, and this swaps it for the real
 * one from the session row on the way to the browser. Copying the address
 * gives nobody anything: without the cookie every request is turned away.
 *
 * **Where the browser is** comes from the session row, never from the
 * address: the container's name on the Docker network on the live server, or
 * the stream's own port on a Mac.
 *
 * The Content sign-in cookie is never passed on to Neko.
 */

/** Headers never passed on to the browser: the sign-in cookie, and hop-by-hop ones. */
const DROPPED_HEADERS = new Set(["cookie", "authorization", "host", "connection", "keep-alive", "proxy-connection", "transfer-encoding", "upgrade"])

const SESSION_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

type WindowRequest =
  | { kind: "health" }
  /** The window's address with no slash after the session: sent to the one with it. */
  | { kind: "bare"; sessionId: string; search: string }
  /** `path` is what the browser is asked for: the rest of the address and its query. */
  | { kind: "window"; sessionId: string; path: string }

/**
 * Reads the address a request came in on. Coolify may or may not take
 * `/browser-window` off the front before it gets here, so both are read the
 * same way.
 */
export function parseWindowRequest(url: string): WindowRequest | null {
  const parsed = new URL(url, "http://window")
  let pathname = parsed.pathname
  if (pathname === WINDOW_PATH || pathname.startsWith(`${WINDOW_PATH}/`)) {
    pathname = pathname.slice(WINDOW_PATH.length)
  }
  if (pathname === "/health") return { kind: "health" }

  const match = /^\/([^/]+)(\/.*)?$/.exec(pathname)
  if (!match || !SESSION_ID.test(match[1])) return null
  const [, sessionId, rest] = match
  if (!rest) return { kind: "bare", sessionId, search: parsed.search }
  return { kind: "window", sessionId, path: `${rest}${parsed.search}` }
}

/** The value of the Content sign-in cookie, or null. */
export function sessionCookie(header: string | undefined): string | null {
  if (!header) return null
  for (const part of header.split(";")) {
    const [name, ...value] = part.trim().split("=")
    if (name === SESSION_COOKIE_NAME) {
      try {
        return decodeURIComponent(value.join("="))
      } catch {
        return null
      }
    }
  }
  return null
}

/**
 * Whether a websocket was opened by a page on this same address. Without
 * this, a page on another site could open the window's websocket with the
 * visitor's cookie.
 */
export function sameOrigin(headers: IncomingHttpHeaders): boolean {
  const origin = headers.origin
  if (!origin || !headers.host) return false
  try {
    return new URL(origin).host === headers.host
  } catch {
    return false
  }
}

type Upstream = { host: string; port: number; password: string }

type WindowAccess = { allowed: true; upstream: Upstream } | { allowed: false; why: "signed out" | "not found" }

/**
 * Who is asking, and whether that is the owner of a running browser. The
 * cookie is checked the same way Content Web checks it, sign-in policy
 * included, so a session Content would refuse is refused here too.
 */
async function windowAccess(
  cookieHeader: string | undefined,
  sessionId: string,
  db: CustomShellDb = defaultDb,
  placement: BrowserPlacement = browserPlacement()
): Promise<WindowAccess> {
  const token = sessionCookie(cookieHeader)
  const context = token ? await findSessionContextByToken(token, db) : null
  if (!context) return { allowed: false, why: "signed out" }
  if (!isAdmin(context.user)) return { allowed: false, why: "not found" }

  const [row] = await db
    .select({
      id: promoBrowserSessions.id,
      streamPort: promoBrowserSessions.streamPort,
      streamPasswordEncrypted: promoBrowserSessions.streamPasswordEncrypted,
    })
    .from(promoBrowserSessions)
    .where(
      and(
        eq(promoBrowserSessions.id, sessionId),
        eq(promoBrowserSessions.userId, context.user.id),
        eq(promoBrowserSessions.status, "running")
      )
    )
    .limit(1)
  if (!row?.streamPort || !row.streamPasswordEncrypted) return { allowed: false, why: "not found" }

  return {
    allowed: true,
    upstream: {
      ...(placement.where === "network"
        ? { host: containerName(row.id), port: 8080 }
        : { host: "127.0.0.1", port: row.streamPort }),
      password: decryptSecret(row.streamPasswordEncrypted),
    },
  }
}

/**
 * The websocket's address with the real password in place of the stand-in.
 * Neko's page puts the password and the name in the query; anything it sent
 * as the password is replaced, so the page never needs to know it.
 */
export function withRealPassword(path: string, password: string): string {
  const parsed = new URL(path, "http://window")
  parsed.searchParams.set("password", password)
  return `${parsed.pathname}${parsed.search}`
}

function forwardedHeaders(headers: IncomingHttpHeaders, upstream: Upstream): Record<string, string | string[]> {
  const kept: Record<string, string | string[]> = {}
  for (const [name, value] of Object.entries(headers)) {
    if (value === undefined || DROPPED_HEADERS.has(name)) continue
    kept[name] = value
  }
  kept.host = `${upstream.host}:${upstream.port}`
  return kept
}

export function createWindowGateway(db: CustomShellDb = defaultDb): Server {
  const server = createServer((request, response) => {
    void (async () => {
      const asked = parseWindowRequest(request.url ?? "/")
      if (asked?.kind === "health") {
        // Healthy means the database answers, which every window needs.
        await db.execute(sql`select 1`)
        response.writeHead(200, { "content-type": "text/plain" }).end("ok")
        return
      }
      if (!asked) {
        response.writeHead(404, { "content-type": "text/plain" }).end("Not found")
        return
      }

      const access = await windowAccess(request.headers.cookie, asked.sessionId, db)
      if (!access.allowed) {
        if (access.why === "signed out") {
          // Not brought back here after signing in: the window is opened from
          // the Anti Detect dashboard's Profiles, which is where a person goes next.
          response.writeHead(302, { location: "/login" }).end()
        } else {
          response.writeHead(404, { "content-type": "text/plain" }).end("Not found")
        }
        return
      }

      // Neko's page builds every other address from its own, so it has to
      // end in a slash.
      if (asked.kind === "bare") {
        response.writeHead(302, { location: `${WINDOW_PATH}/${asked.sessionId}/${asked.search}` }).end()
        return
      }

      const { upstream } = access
      const outgoing = httpRequest(
        {
          host: upstream.host,
          port: upstream.port,
          method: request.method,
          path: asked.path,
          headers: forwardedHeaders(request.headers, upstream),
        },
        (answer) => {
          const headers = { ...answer.headers }
          delete headers.connection
          delete headers["keep-alive"]
          delete headers["transfer-encoding"]
          // Neko's answers are for the owner only, so nothing in between keeps one.
          headers["cache-control"] = "no-store"
          response.writeHead(answer.statusCode ?? 502, headers)
          answer.pipe(response)
        }
      )
      outgoing.on("error", (error) => {
        console.error(`The window of browser session ${asked.sessionId} could not reach the browser`, error.message)
        if (!response.headersSent) {
          response.writeHead(502, { "content-type": "text/plain" }).end("The browser is not answering. Stop it in Content's Profiles, then open it again.")
        } else {
          response.destroy()
        }
      })
      request.pipe(outgoing)
    })().catch((error: unknown) => {
      console.error("The browser window's server failed a request", error)
      if (!response.headersSent) response.writeHead(500, { "content-type": "text/plain" }).end("Something went wrong.")
      else response.destroy()
    })
  })

  server.on("upgrade", (request: IncomingMessage, socket: Duplex, head: Buffer) => {
    const refuse = (status: string) => {
      socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`)
    }
    socket.on("error", () => socket.destroy())

    void (async () => {
      const asked = parseWindowRequest(request.url ?? "/")
      if (asked?.kind !== "window") return refuse("404 Not Found")
      if (!sameOrigin(request.headers)) return refuse("403 Forbidden")
      const access = await windowAccess(request.headers.cookie, asked.sessionId, db)
      if (!access.allowed) return refuse(access.why === "signed out" ? "401 Unauthorized" : "404 Not Found")

      const { upstream } = access
      const outgoing = httpRequest({
        host: upstream.host,
        port: upstream.port,
        method: "GET",
        path: withRealPassword(asked.path, upstream.password),
        headers: {
          ...forwardedHeaders(request.headers, upstream),
          connection: "Upgrade",
          upgrade: request.headers.upgrade ?? "websocket",
        },
      })
      outgoing.on("upgrade", (answer, upstreamSocket, upstreamHead) => {
        const lines = [`HTTP/1.1 ${answer.statusCode ?? 101} ${answer.statusMessage ?? "Switching Protocols"}`]
        for (let index = 0; index < answer.rawHeaders.length; index += 2) {
          lines.push(`${answer.rawHeaders[index]}: ${answer.rawHeaders[index + 1]}`)
        }
        socket.write(`${lines.join("\r\n")}\r\n\r\n`)
        if (upstreamHead.length) socket.write(upstreamHead)
        if (head.length) upstreamSocket.write(head)
        // Either side leaving ends both. Node keeps a server's sockets open
        // after the other end has finished, so waiting for "close" alone
        // left both connections open for good once a viewer went away.
        const hangUp = () => {
          socket.destroy()
          upstreamSocket.destroy()
        }
        upstreamSocket.on("error", hangUp)
        for (const side of [socket, upstreamSocket]) {
          side.on("end", hangUp)
          side.on("close", hangUp)
        }
        upstreamSocket.pipe(socket)
        socket.pipe(upstreamSocket)
      })
      outgoing.on("response", (answer) => {
        // Neko said no to the websocket itself: pass its status on, nothing else.
        refuse(`${answer.statusCode ?? 502} ${answer.statusMessage ?? "Bad Gateway"}`)
        answer.resume()
      })
      outgoing.on("error", (error) => {
        console.error(`The window of browser session ${asked.sessionId} could not open its websocket`, error.message)
        refuse("502 Bad Gateway")
      })
      outgoing.end()
    })().catch((error: unknown) => {
      console.error("The browser window's server failed a websocket", error)
      refuse("500 Internal Server Error")
    })
  })

  return server
}
