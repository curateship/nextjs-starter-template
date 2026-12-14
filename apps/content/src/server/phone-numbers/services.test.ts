import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { forgetNumberServiceCachesForTests, pickTextVerifiedService, smsPoolClient, textVerifiedClient, usDigits } from "./services"

/**
 * The two services' clients against answers shaped like their specs say
 * (workspace/docs/phone-numbers.md). `fetch` is faked, so nothing is bought
 * and no key is needed. No real service has answered these yet: the first
 * real purchase is the proof.
 */

type Call = { url: string; method: string; headers: Record<string, string>; body: string }

function fakeFetch(answer: (call: Call) => Response) {
  const calls: Call[] = []
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit = {}) => {
      const call = { url, method: init.method ?? "GET", headers: (init.headers ?? {}) as Record<string, string>, body: typeof init.body === "string" ? init.body : "" }
      calls.push(call)
      return answer(call)
    })
  )
  return calls
}

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...headers } })

beforeEach(() => forgetNumberServiceCachesForTests())
afterEach(() => vi.unstubAllGlobals())

describe("TextVerified", () => {
  const creds = { username: "me@example.org", key: "tv-key" }

  it("picks the app's own service name and never guesses", () => {
    expect(pickTextVerifiedService(["instagramthreads", "instagram", "reddit"], "instagram")).toBe("instagram")
    expect(pickTextVerifiedService(["gmail", "googlevoice"], "google")).toBe("gmail")
    expect(pickTextVerifiedService(["yahoo"], "reddit")).toBeNull()
    expect(usDigits("4155550123")).toBe("14155550123")
  })

  it("signs in once, buys capped at the shown price with an idempotency key, and follows the answer's own link", async () => {
    const calls = fakeFetch((call) => {
      if (call.url.endsWith("/api/pub/v2/auth")) return json({ token: "t1", expiresAt: "2099-01-01T00:00:00Z" })
      if (call.url.includes("/services?")) return json([{ serviceName: "reddit" }])
      if (call.url.endsWith("/api/pub/v2/verifications") && call.method === "POST") return json({}, 201, { Location: "https://www.textverified.com/api/pub/v2/verifications/v1" })
      if (call.url.endsWith("/verifications/v1")) return json({ id: "v1", number: "4155550123", endsAt: "2099-01-01T00:20:00Z", totalCost: 0.65, state: "verificationPending" })
      return json({}, 404)
    })
    const bought = await textVerifiedClient(creds).buy("reddit", "one_time", "US", 65, "key-1")
    expect(bought).toMatchObject({ externalId: "v1", digits: "14155550123", costCents: 65, renewing: false })
    expect(calls.filter((call) => call.url.endsWith("/auth"))).toHaveLength(1)
    expect(calls[0].headers).toMatchObject({ "X-API-KEY": "tv-key", "X-API-USERNAME": "me@example.org" })
    const order = calls.find((call) => call.url.endsWith("/verifications") && call.method === "POST")!
    expect(JSON.parse(order.body)).toEqual({ serviceName: "reddit", capability: "sms", maxPrice: 0.65 })
    expect(order.headers).toMatchObject({ Authorization: "Bearer t1", "Idempotency-Key": "key-1" })
  })

  it("never follows a link to another site", async () => {
    fakeFetch((call) => {
      if (call.url.endsWith("/auth")) return json({ token: "t1", expiresAt: "2099-01-01T00:00:00Z" })
      if (call.url.includes("/services?")) return json([{ serviceName: "reddit" }])
      return json({}, 201, { Location: "https://example.org/steal" })
    })
    await expect(textVerifiedClient(creds).buy("reddit", "one_time", "US", 65, "key-1")).rejects.toThrow("link to somewhere else")
  })

  it("reads a code from the number's texts, and says a wrong key in plain words", async () => {
    fakeFetch((call) => {
      if (call.url.endsWith("/auth")) return json({ token: "t1", expiresAt: "2099-01-01T00:00:00Z" })
      if (call.url.endsWith("/verifications/v1")) return json({ id: "v1", number: "4155550123", endsAt: "2099-01-01T00:20:00Z", totalCost: 0.65, state: "verificationCompleted" })
      if (call.url.includes("/sms?")) return json({ data: [{ id: "s1", smsContent: "Your Reddit code is 482913", parsedCode: null, createdAt: "2099-01-01T00:05:00Z" }] })
      return json({}, 404)
    })
    const reading = await textVerifiedClient(creds).read("v1", "one_time")
    expect(reading.state).toBe("done")
    expect(reading.texts[0]).toMatchObject({ id: "s1", code: "482913" })

    forgetNumberServiceCachesForTests()
    fakeFetch(() => json({}, 401))
    await expect(textVerifiedClient(creds).balanceCents()).rejects.toThrow("did not accept the API key and username")
  })
})

describe("SMSPool", () => {
  const creds = { username: "", key: "sp-key" }

  it("buys capped at the shown price, and turns a refusal sent as success 0 into its words", async () => {
    const calls = fakeFetch((call) => {
      if (call.url.endsWith("/purchase/sms")) return json({ success: 1, order_id: "o1", number: 491701234567, cost: "0.30", expiration: 4070908800 })
      return json({ success: 0, message: "Insufficient balance" })
    })
    const client = smsPoolClient(creds)
    expect(await client.buy("instagram", "one_time", "DE", 30, "key-2")).toMatchObject({ externalId: "o1", digits: "491701234567", costCents: 30 })
    const form = new URLSearchParams(calls[0].body)
    expect(Object.fromEntries(form)).toEqual({ country: "DE", service: "457", max_price: "0.3", pricing_option: "1" })
    expect(calls[0].headers).toMatchObject({ Authorization: "Bearer sp-key", "Idempotency-Key": "key-2" })
    await expect(client.balanceCents()).rejects.toThrow("SMSPool said: Insufficient balance")
  })

  it("switches a rental's renewal off only while it is on, because the call flips it", async () => {
    let autoExtend = 1
    const calls = fakeFetch((call) => {
      if (call.url.endsWith("/rental/retrieve_status")) return json({ success: 1, status: { auto_extend: autoExtend, available: 1, expiry: 4070908800 } })
      if (call.url.endsWith("/rental/auto_extend")) {
        autoExtend = autoExtend ? 0 : 1
        return json({ success: 1 })
      }
      return json({ success: 0, message: "unexpected" })
    })
    const client = smsPoolClient(creds)
    await client.stopRenewing("r1")
    await client.stopRenewing("r1")
    expect(autoExtend).toBe(0)
    expect(calls.filter((call) => call.url.endsWith("/auto_extend"))).toHaveLength(1)
  })

  it("reads a one-time code once it came, and a cancelled order as cancelled", async () => {
    let status = 3
    fakeFetch(() => json({ success: 1, status, sms: "482913", full_sms: "Your code is 482913", expiration: 4070908800 }))
    const client = smsPoolClient(creds)
    expect((await client.read("o1", "one_time")).texts[0]).toMatchObject({ id: "o1:482913", code: "482913" })
    status = 6
    expect((await client.read("o1", "one_time")).state).toBe("cancelled")
  })
})
