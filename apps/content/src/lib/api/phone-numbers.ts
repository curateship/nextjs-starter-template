import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { NUMBER_APPS, NUMBER_KINDS, NUMBER_SERVICES } from "@/lib/phone-numbers/options"
import { passReaderWritten } from "@/lib/social/refusal-words"
import { NETWORKS } from "@/lib/social/networks"
import { adminGet, adminPost } from "@/server/guards"
import type { NumberQuote } from "@/server/phone-numbers/numbers"
import type { NumberAccount, NumbersPage, NumberView } from "@/server/phone-numbers/page"
import type { NumberKeyStatus, NumberServiceSettings } from "@/server/phone-numbers/settings"

import { createErrorMessage } from "./error-message"

export type { NumberAccount, NumberKeyStatus, NumberQuote, NumberServiceSettings, NumbersPage, NumberView }

/**
 * The Numbers task's endpoints (workspace/tasks/Numbers/01-texted-code-numbers.md).
 * Every one is admin only and scoped to the signed-in person. A key never
 * comes back to a page, only its last four characters, and a price the box
 * showed is checked again on the server before anything is bought.
 */

/** The words of a refusal written for the reader, passed through as they are. */
const READER_WRITTEN = [
  "Settings, Numbers",
  "TextVerified said:",
  "SMSPool said:",
  "TextVerified did not",
  "SMSPool did not",
  "TextVerified would not",
  "TextVerified signed in",
  "TextVerified took the order",
  "TextVerified refused it",
  "SMSPool refused it",
  "SMSPool sent an answer",
  "TextVerified has no",
  "SMSPool has no",
  "TextVerified sent a link",
  "is asking Content to slow down",
  "That number is not there any more",
  "That account is not there any more",
  "That phone is not there any more",
  "That browser profile is not there any more",
  "Important accounts run on a phone",
  "has its own SIM",
  "This account is retired",
  "Pick where the account runs",
  "Pick a proxy for it first",
  "Numbers are bought for",
  "This number was used by a banned",
  "price went up",
  "and Content refused it",
  "is not cancelled",
  "not waiting for a code",
  "Only a rented number renews",
  "so it keeps that number",
  "TextVerified username is the email",
]

const describe = passReaderWritten(
  createErrorMessage(
    {
      EMPTY_KEY: "Paste a key first.",
      ENCRYPTION_NOT_CONFIGURED: "The server has no encryption key set, so a key cannot be saved. Set CUSTOM_SHELL_SECRET_ENCRYPTION_KEY first.",
    },
    "That did not work. Try again in a moment."
  )
)

export function getNumbersErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : typeof error === "string" ? error : ""
  return READER_WRITTEN.some((words) => message.includes(words)) ? message : describe(error)
}

const id = z.string().min(1).max(36)
const target = z.union([
  z.object({ accountId: id }),
  z.object({ profileId: id.nullable(), phoneId: id.nullable(), platform: z.enum(NETWORKS) }),
])
const app = z.enum(NUMBER_APPS)
const kind = z.enum(NUMBER_KINDS)
const service = z.enum(NUMBER_SERVICES)

export type NumberTargetInput = z.infer<typeof target>

const loadPageFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }): Promise<NumbersPage> => (await import("@/server/phone-numbers/page")).listNumbersPage(context.user.id))

export function loadNumbersPage() {
  return loadPageFn()
}

const accountNumberFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ accountId: id }))
  .handler(async ({ context, data }): Promise<NumberView | null> => (await import("@/server/phone-numbers/page")).accountNumberView(context.user.id, data.accountId))

/** The number an account is on, for the box on its right panel. */
export function loadAccountNumber(accountId: string) {
  return accountNumberFn({ data: { accountId } })
}

const quoteFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ target, app, kind }))
  .handler(async ({ context, data }): Promise<NumberQuote> => (await import("@/server/phone-numbers/numbers")).quoteNumber(context.user.id, data.target, data.app, data.kind))

/** The service, country, price and balance for a number. Nothing is bought. */
export function quoteNumber(input: { target: NumberTargetInput; app: (typeof NUMBER_APPS)[number]; kind: (typeof NUMBER_KINDS)[number] }) {
  return quoteFn({ data: input })
}

const buyFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ target, app, kind, shownCents: z.number().int().min(1).max(100_000), purchaseKey: z.string().uuid() }))
  .handler(async ({ context, data }): Promise<NumberView> => {
    const [numbers, page] = await Promise.all([import("@/server/phone-numbers/numbers"), import("@/server/phone-numbers/page")])
    const numberId = await numbers.buyNumber(context.user.id, data.target, data.app, data.kind, data.shownCents, data.purchaseKey)
    const view = await page.numberView(context.user.id, numberId)
    if (!view) throw new Error("That number is not there any more. Refresh the page.")
    return view
  })

/**
 * Buys a number at no more than the price the box showed. `purchaseKey` is
 * the same for a press repeated after a failure, so the service answers with
 * the same order instead of selling a second one.
 */
export function buyNumber(input: {
  target: NumberTargetInput
  app: (typeof NUMBER_APPS)[number]
  kind: (typeof NUMBER_KINDS)[number]
  shownCents: number
  purchaseKey: string
}) {
  return buyFn({ data: input })
}

const checkFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ numberId: id }))
  .handler(async ({ context, data }): Promise<NumberView | null> => {
    const [numbers, page] = await Promise.all([import("@/server/phone-numbers/numbers"), import("@/server/phone-numbers/page")])
    await numbers.checkNumberById(context.user.id, data.numberId)
    return page.numberView(context.user.id, data.numberId)
  })

/** Asks the service about a number now: the open box does this every few seconds while it waits. */
export function checkNumber(numberId: string) {
  return checkFn({ data: { numberId } })
}

const cancelFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ numberId: id }))
  .handler(async ({ context, data }): Promise<{ refunded: boolean }> => ({
    refunded: await (await import("@/server/phone-numbers/numbers")).cancelNumber(context.user.id, data.numberId),
  }))

export function cancelNumber(numberId: string) {
  return cancelFn({ data: { numberId } })
}

const stopFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ numberId: id }))
  .handler(async ({ context, data }) => (await import("@/server/phone-numbers/numbers")).stopRenewingNumber(context.user.id, data.numberId))

export function stopRenewingNumber(numberId: string) {
  return stopFn({ data: { numberId } })
}

const bulkFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ ids: z.array(id).min(1).max(500), action: z.enum(["stop", "cancel"]) }))
  .handler(async ({ context, data }) => (await import("@/server/phone-numbers/numbers")).actOnNumbers(context.user.id, data.ids, data.action))

/** Stop renewing, or Cancel, on every ticked number in one request. */
export function actOnTickedNumbers(ids: string[], action: "stop" | "cancel") {
  return bulkFn({ data: { ids, action } })
}

// --- Settings → Numbers ------------------------------------------------------

const settingsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async (): Promise<NumberServiceSettings[]> => (await import("@/server/phone-numbers/settings")).readNumberSettings())

export function loadNumberSettings() {
  return settingsFn()
}

const keyStatusFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ service }))
  .handler(async ({ data }): Promise<NumberKeyStatus> => (await import("@/server/phone-numbers/settings")).numberKeyStatus(data.service))

export function loadNumberKey(which: (typeof NUMBER_SERVICES)[number]) {
  return keyStatusFn({ data: { service: which } })
}

const saveKeyFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ service, apiKey: z.string().min(1).max(200) }))
  .handler(async ({ data }): Promise<NumberKeyStatus> => (await import("@/server/phone-numbers/settings")).saveNumberKey(data.service, data.apiKey))

export function saveNumberKey(which: (typeof NUMBER_SERVICES)[number], apiKey: string) {
  return saveKeyFn({ data: { service: which, apiKey } })
}

const removeKeyFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ service }))
  .handler(async ({ data }): Promise<NumberKeyStatus> => (await import("@/server/phone-numbers/settings")).removeNumberKey(data.service))

export function removeNumberKey(which: (typeof NUMBER_SERVICES)[number]) {
  return removeKeyFn({ data: { service: which } })
}

const revealKeyFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ service }))
  .handler(async ({ data }): Promise<{ key: string }> => ({ key: await (await import("@/server/phone-numbers/settings")).revealNumberKey(data.service) }))

/** The saved key in full, only when the eye beside it is pressed. */
export function revealNumberKey(which: (typeof NUMBER_SERVICES)[number]) {
  return revealKeyFn({ data: { service: which } }).then((answer) => answer.key)
}

const testKeyFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ service, apiKey: z.string().max(200).optional() }))
  .handler(async ({ data }) => (await import("@/server/phone-numbers/settings")).testNumberKey(data.service, data.apiKey))

/** Tests the typed key, or the saved one, by reading the balance. Nothing is bought. */
export function testNumberKey(which: (typeof NUMBER_SERVICES)[number], apiKey?: string) {
  return testKeyFn({ data: { service: which, apiKey } })
}

const usernameFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ username: z.string().max(254) }))
  .handler(async ({ data }) => (await import("@/server/phone-numbers/settings")).saveTextVerifiedUsername(data.username))

export function saveTextVerifiedUsername(username: string) {
  return usernameFn({ data: { username } })
}

const balancesFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .handler(async ({ context }): Promise<NumberServiceSettings[]> => {
    const settings = await import("@/server/phone-numbers/settings")
    for (const one of await settings.readNumberSettings()) {
      if (one.key.configured) await settings.readBalance(one.service, [context.user.id]).catch(() => undefined)
    }
    return settings.readNumberSettings()
  })

/** Reads each saved service's balance now. A service that will not answer keeps its last balance. */
export function readNumberBalances() {
  return balancesFn()
}
