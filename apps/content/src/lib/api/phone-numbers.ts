import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { NUMBER_APPS, NUMBER_KINDS, NUMBER_SERVICES } from "@/lib/phone-numbers/options"
import { NETWORKS } from "@/lib/social/networks"
import { adminGet, adminPost } from "@/server/guards"
import type { NumberQuote } from "@/server/phone-numbers/numbers"
import type { NumberAccount, NumbersPage, NumberView } from "@/server/phone-numbers/page"
import type { NumberKeyStatus, NumberServiceSettings } from "@/server/phone-numbers/settings"

export type { NumberAccount, NumberKeyStatus, NumberQuote, NumberServiceSettings, NumbersPage, NumberView }
/** What a failure says, kept with the words themselves (`src/lib/phone-numbers/failure.ts`). */
export { getNumbersErrorMessage } from "@/lib/phone-numbers/failure"

/**
 * The Numbers task's endpoints (workspace/tasks/Numbers/01-texted-code-numbers.md).
 * Every one is admin only and scoped to the signed-in person. A key never
 * comes back to a page, only its last four characters, and a price the box
 * showed is checked again on the server before anything is bought.
 */

const id = z.string().min(1).max(36)
const target = z.union([
  z.object({ accountId: id }),
  z.object({ emailTaskId: id }),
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

const numberFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ numberId: id }))
  .handler(async ({ context, data }): Promise<NumberView | null> => (await import("@/server/phone-numbers/page")).numberView(context.user.id, data.numberId))

/** One number by its own id, for the box over an email's sign-up. The service is not asked. */
export function loadNumber(numberId: string) {
  return numberFn({ data: { numberId } })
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

// --- the ⋮ of Anti Detect, under Numbers ------------------------------------------------------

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
