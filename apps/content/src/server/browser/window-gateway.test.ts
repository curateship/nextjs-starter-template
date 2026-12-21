import { createServer, request as httpRequest, type IncomingMessage, type Server } from "node:http"
import type { AddressInfo } from "node:net"

import type { PGlite } from "@electric-sql/pglite"
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import { encryptSecret } from "@/server/auth/encryption"
import { hashSessionToken, SESSION_COOKIE_NAME, uuid } from "@/server/auth/security"
import { customShellSessions } from "@/server/schema"
import { createTestDatabase, insertUser, type TestDatabase } from "@/server/test-support"

import { createProfile } from "./profiles"
import { promoBrowserSessions } from "./schema"
import {
  createWindowGateway,
  parseWindowRequest,
  sameOrigin,
  sessionCookie,
  withRealPassword,
} from "./window-gateway"

const SESSION = "0b0c3b8e-1111-4222-8333-944455556666"

describe("reading the window's address", () => {
  it("reads it with and without /browser-window in front", () => {
    expect(parseWindowRequest(`/browser-window/${SESSION}/ws?password=content&username=promo`)).toEqual({
      kind: "window",
      sessionId: SESSION,
      path: "/ws?password=content&username=promo",
    })
    expect(parseWindowRequest(`/${SESSION}/css/app.css`)).toEqual({ kind: "window", sessionId: SESSION, path: "/css/app.css" })
  })

  it("sends an address with no slash after the session to the one with it", () => {
    expect(parseWindowRequest(`/browser-window/${SESSION}?usr=promo&pwd=content`)).toEqual({
      kind: "bare",
      sessionId: SESSION,
      search: "?usr=promo&pwd=content",
    })
  })

  it("answers the health check and nothing that is not a session", () => {
    expect(parseWindowRequest("/health")).toEqual({ kind: "health" })
    expect(parseWindowRequest("/browser-window/health")).toEqual({ kind: "health" })
    expect(parseWindowRequest("/browser-window/../etc/passwd")).toBeNull()
    expect(parseWindowRequest("/browser-window/not-a-session/")).toBeNull()
    expect(parseWindowRequest("/")).toBeNull()
  })

  it("puts the real password in the websocket's address, whatever the page sent", () => {
    expect(withRealPassword("/ws?password=content&username=promo", "s3cret&x")).toBe(
      "/ws?password=s3cret%26x&username=promo"
    )
    expect(withRealPassword("/ws?username=promo", "s3cret")).toBe("/ws?username=promo&password=s3cret")
  })

  it("finds the sign-in cookie among others", () => {
    expect(sessionCookie(`theme=dark; ${SESSION_COOKIE_NAME}=abc%3D; other=1`)).toBe("abc=")
    expect(sessionCookie("theme=dark")).toBeNull()
    expect(sessionCookie(undefined)).toBeNull()
  })

  it("only lets a page on the same address open the websocket", () => {
    expect(sameOrigin({ host: "content.barelycompany.com", origin: "https://content.barelycompany.com" })).toBe(true)
    expect(sameOrigin({ host: "content.barelycompany.com", origin: "https://evil.example" })).toBe(false)
    expect(sameOrigin({ host: "content.barelycompany.com" })).toBe(false)
  })
})

/**
 * The window's server end to end, on a Mac's placement: a fake Neko on a
 * port of this machine stands in for the browser, and a real database holds
 * the session rows and the sign-in.
 */
describe("the window's server", () => {
  beforeAll(() => {
    vi.stubEnv("CUSTOM_SHELL_SECRET_ENCRYPTION_KEY", "a key for these tests only")
  })
  afterAll(() => {
    vi.unstubAllEnvs()
  })

  let client: PGlite
  let db: TestDatabase
  let neko: Server
  let gateway: Server
  let gatewayPort: number
  /** What the fake Neko was asked, in order. */
  let asked: Array<{ url: string; cookie: string | undefined; upgrade: boolean }>
  /** The websockets the fake Neko accepted, and every connection the window's server took. */
  let nekoSockets: import("node:stream").Duplex[]
  let gatewaySockets: import("node:net").Socket[]

  async function signIn(role: "admin" | "member") {
    const user = await insertUser(db, { role })
    const token = uuid() + uuid()
    const at = new Date()
    await db.insert(customShellSessions).values({
      id: uuid(),
      userId: user.id,
      tokenHash: hashSessionToken(token),
      expiresAt: new Date(at.getTime() + 86_400_000),
      createdAt: at,
      lastSeenAt: at,
    })
    return { userId: user.id, cookie: `${SESSION_COOKIE_NAME}=${token}` }
  }

  async function runningBrowser(userId: string, status: "running" | "stopped" = "running") {
    const profileId = await createProfile(userId, { name: "Main" }, db)
    const id = uuid()
    await db.insert(promoBrowserSessions).values({
      id,
      userId,
      profileId,
      status,
      containerId: "container",
      commandPort: 7900,
      streamPort: (neko.address() as AddressInfo).port,
      streamPasswordEncrypted: encryptSecret("real-password"),
    })
    return id
  }

  function get(path: string, headers: Record<string, string> = {}) {
    return new Promise<{ status: number; body: string; location?: string }>((resolve, reject) => {
      const outgoing = httpRequest({ host: "127.0.0.1", port: gatewayPort, path, headers }, (answer) => {
        let body = ""
        answer.on("data", (chunk) => (body += chunk))
        answer.on("end", () => resolve({ status: answer.statusCode ?? 0, body, location: answer.headers.location }))
      })
      outgoing.on("error", reject)
      outgoing.end()
    })
  }

  function openSocket(path: string, headers: Record<string, string>) {
    return new Promise<{ status: number; firstMessage?: string }>((resolve, reject) => {
      const outgoing = httpRequest({
        host: "127.0.0.1",
        port: gatewayPort,
        path,
        headers: { connection: "Upgrade", upgrade: "websocket", host: `127.0.0.1:${gatewayPort}`, ...headers },
      })
      outgoing.on("upgrade", (answer, socket, head: Buffer) => {
        const done = (data: Buffer) => {
          resolve({ status: answer.statusCode ?? 0, firstMessage: data.toString() })
          socket.destroy()
        }
        // The first message may arrive with the switch itself.
        if (head.length) done(head)
        else socket.once("data", done)
      })
      outgoing.on("response", (answer: IncomingMessage) => {
        resolve({ status: answer.statusCode ?? 0 })
        answer.resume()
      })
      outgoing.on("error", reject)
      outgoing.end()
    })
  }

  beforeEach(async () => {
    asked = []
    const made = await createTestDatabase()
    client = made.client
    db = made.db

    neko = createServer((request, response) => {
      asked.push({ url: request.url ?? "", cookie: request.headers.cookie, upgrade: false })
      response.writeHead(200, { "content-type": "text/html" }).end("neko page")
    })
    nekoSockets = []
    neko.on("upgrade", (request, socket) => {
      nekoSockets.push(socket)
      asked.push({ url: request.url ?? "", cookie: request.headers.cookie, upgrade: true })
      socket.write("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n\r\n")
      socket.write(`hello ${request.url}`)
    })
    await new Promise<void>((resolve) => neko.listen(0, "127.0.0.1", resolve))

    gateway = createWindowGateway(db)
    gatewaySockets = []
    gateway.on("connection", (each) => gatewaySockets.push(each))
    await new Promise<void>((resolve) => gateway.listen(0, "127.0.0.1", resolve))
    gatewayPort = (gateway.address() as AddressInfo).port
  })

  afterEach(async () => {
    gateway.closeAllConnections()
    neko.closeAllConnections()
    // The fake Neko never hangs up by itself, unlike the real one.
    for (const each of nekoSockets) each.destroy()
    await new Promise((resolve) => gateway.close(resolve))
    await new Promise((resolve) => neko.close(resolve))
    await client.close()
  })

  it("shows the owner the browser's page, and never hands Neko the Content cookie", async () => {
    const owner = await signIn("admin")
    const session = await runningBrowser(owner.userId)
    const answer = await get(`/browser-window/${session}/?usr=promo&pwd=content`, { cookie: owner.cookie })
    expect(answer).toMatchObject({ status: 200, body: "neko page" })
    expect(asked).toEqual([{ url: "/?usr=promo&pwd=content", cookie: undefined, upgrade: false }])
  })

  it("opens the websocket with the real password in place of the stand-in", async () => {
    const owner = await signIn("admin")
    const session = await runningBrowser(owner.userId)
    const answer = await openSocket(`/browser-window/${session}/ws?password=content&username=promo`, {
      cookie: owner.cookie,
      origin: `http://127.0.0.1:${gatewayPort}`,
    })
    expect(answer.status).toBe(101)
    expect(answer.firstMessage).toBe("hello /ws?password=real-password&username=promo")
    expect(asked[0]).toMatchObject({ upgrade: true, cookie: undefined })
    // The viewer left, so the window's server lets go of both its connections.
    await vi.waitFor(() => expect(gatewaySockets.every((each) => each.destroyed)).toBe(true))
  })

  it("sends somebody who is not signed in to Content's sign-in page", async () => {
    const owner = await signIn("admin")
    const session = await runningBrowser(owner.userId)
    const answer = await get(`/browser-window/${session}/`)
    expect(answer).toMatchObject({ status: 302, location: "/login" })
    expect(asked).toEqual([])
  })

  it("says not found to another admin, a member, and a stopped browser", async () => {
    const owner = await signIn("admin")
    const session = await runningBrowser(owner.userId)
    const otherAdmin = await signIn("admin")
    const member = await signIn("member")
    expect((await get(`/browser-window/${session}/`, { cookie: otherAdmin.cookie })).status).toBe(404)
    expect((await get(`/browser-window/${session}/`, { cookie: member.cookie })).status).toBe(404)
    const stopped = await runningBrowser(owner.userId, "stopped")
    expect((await get(`/browser-window/${stopped}/`, { cookie: owner.cookie })).status).toBe(404)
    expect(asked).toEqual([])
  })

  it("refuses a websocket opened from another site, even with the owner's cookie", async () => {
    const owner = await signIn("admin")
    const session = await runningBrowser(owner.userId)
    const answer = await openSocket(`/browser-window/${session}/ws?password=content&username=promo`, {
      cookie: owner.cookie,
      origin: "https://evil.example",
    })
    expect(answer.status).toBe(403)
    expect(asked).toEqual([])
  })

  it("sends the address with no slash to the one with it, keeping the name and stand-in", async () => {
    const owner = await signIn("admin")
    const session = await runningBrowser(owner.userId)
    const answer = await get(`/browser-window/${session}?usr=promo&pwd=content`, { cookie: owner.cookie })
    expect(answer).toMatchObject({ status: 302, location: `/browser-window/${session}/?usr=promo&pwd=content` })
  })

  it("answers its health check from the database", async () => {
    expect(await get("/health")).toMatchObject({ status: 200, body: "ok" })
  })
})
