import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { NETWORKS } from "@/lib/social/networks"
import { PROXY_KINDS } from "@/lib/social/options"
import { adminGet, adminPost } from "@/server/guards"
import type { ProxySettings } from "@/server/browser/proxy-settings"
import type { SavedKeyStatus } from "@/server/video/settings"

import { createErrorMessage, describeAuthError } from "../error-message"

export type { ProxySettings, SavedKeyStatus }

/**
 * The ⋮ of Anti Detect, under Proxies (`workspace/docs/browser/proxy-quality.md`): the
 * IPQualityScore key, this month's lookups, the quality limits and each
 * network's proxy rule. Admin only.
 */

const describeKeyError = createErrorMessage(
  {
    EMPTY_KEY: "Paste a key first.",
    ENCRYPTION_NOT_CONFIGURED:
      "The server has no encryption key set, so secrets can't be saved. Set CUSTOM_SHELL_SECRET_ENCRYPTION_KEY first.",
    SECRET_UNREADABLE: "The saved key can no longer be read. Paste it again.",
  },
  "Something went wrong with the proxy settings. Check your connection and try again."
)

export function getIpqsKeyErrorMessage(error: unknown) {
  return describeKeyError(error)
}

/** A refused save's own sentence ("Slow has to be more milliseconds than Fast."), written for the reader. */
export function getProxySettingsErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error)
  return describeAuthError(message) ?? (message || "That did not save. Try again in a moment.")
}

const loadFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async (): Promise<{ settings: ProxySettings; key: SavedKeyStatus }> => {
    const [{ readProxySettings }, { getIpqsKeyStatus }] = await Promise.all([
      import("@/server/browser/proxy-settings"),
      import("@/server/video/settings"),
    ])
    const [settings, key] = await Promise.all([readProxySettings(), getIpqsKeyStatus()])
    return { settings, key }
  })

export function loadProxySettings() {
  return loadFn()
}

const rule = z.object({ kinds: z.array(z.enum(PROXY_KINDS)).min(1).max(4), lowest: z.enum(["good", "watch"]) })

const saveFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z.object({
      limits: z.object({
        fastMs: z.number().int(),
        slowMs: z.number().int(),
        fraudWatch: z.number().int(),
        fraudBad: z.number().int(),
      }),
      rules: z.partialRecord(z.enum(NETWORKS), rule),
      ipqsMonthlyCap: z.number().int(),
    })
  )
  .handler(async ({ data }) => (await import("@/server/browser/proxy-settings")).saveProxySettings(data))

export function saveProxySettings(input: {
  limits: ProxySettings["limits"]
  rules: Partial<ProxySettings["rules"]>
  ipqsMonthlyCap: number
}): Promise<ProxySettings> {
  return saveFn({ data: input })
}

const saveKeyFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ apiKey: z.string().min(1).max(200) }))
  .handler(async ({ data }) => {
    const settings = await import("@/server/video/settings")
    await settings.saveIpqsKey(data.apiKey)
    return settings.getIpqsKeyStatus()
  })

export function saveIpqsKey(apiKey: string): Promise<SavedKeyStatus> {
  return saveKeyFn({ data: { apiKey } })
}

const removeKeyFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .handler(async () => {
    const settings = await import("@/server/video/settings")
    await settings.removeIpqsKey()
    return settings.getIpqsKeyStatus()
  })

export function removeIpqsKey(): Promise<SavedKeyStatus> {
  return removeKeyFn()
}

/** Tests the typed key, or the saved one, with one lookup from this month's allowance. */
const testKeyFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ apiKey: z.string().max(200).optional() }))
  .handler(async ({ data }): Promise<{ ok: true } | { ok: false; message: string }> => {
    const [settings, checks, counter] = await Promise.all([
      import("@/server/video/settings"),
      import("@/server/browser/proxy-checks"),
      import("@/server/browser/proxy-settings"),
    ])
    const key = data.apiKey?.trim() || (await settings.getIpqsKey())
    if (!key) return { ok: false, message: "There is no key to test. Paste one first." }
    if (!(await counter.takeIpqsLookup())) return { ok: false, message: "This month's lookups are used up, so the key was not tried." }
    return checks.testIpqsKey(key)
  })

export function testIpqsKey(apiKey?: string) {
  return testKeyFn({ data: { apiKey } })
}
