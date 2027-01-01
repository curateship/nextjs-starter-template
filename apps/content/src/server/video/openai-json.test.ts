import { afterEach, describe, expect, it, vi } from "vitest"
import { z } from "zod"

import { getAiToolErrorMessage } from "@/lib/api/video/ai-tools"

import { askOpenAiJson } from "./openai-json"

const ask = () =>
  askOpenAiJson({ apiKey: "test-key", model: "gpt-5-mini", prompt: "Hi", schema: z.object({ ok: z.boolean() }), label: "Prompt idea", picked: "Settings → AI" })

afterEach(() => vi.unstubAllGlobals())

describe("OpenAI turning a call away", () => {
  it("says the key is out of credit, in words the page shows", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined)
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json(
          { error: { message: "You have no credits remaining.", type: "insufficient_quota", code: "credit_balance_exhausted" } },
          { status: 429 }
        )
      )
    )
    const error = await ask().catch((caught: unknown) => caught)
    const noCredit =
      "Your OpenAI account has no credit left. Add some at platform.openai.com → Billing, or pick another writer in Settings → AI."
    expect(error).toEqual(new Error(noCredit))
    expect(getAiToolErrorMessage(error)).toBe(noCredit)
  })

  it("says to wait when OpenAI is only busy, and keeps the number for any other refusal", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined)
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ error: { type: "rate_limit_exceeded" } }, { status: 429 })))
    await expect(ask()).rejects.toThrow("OpenAI is turning requests away right now. Wait a minute and try again.")
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ error: { type: "invalid_api_key" } }, { status: 401 })))
    await expect(ask()).rejects.toThrow("Prompt idea failed (HTTP 401)")
  })
})
