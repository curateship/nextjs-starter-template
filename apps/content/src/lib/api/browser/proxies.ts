import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { adminGet, adminPost } from "@/server/guards"
import {
  createProxy,
  deleteProxies,
  importProxies,
  listProxies,
  testPastedLines,
  testProxy,
  updateProxy,
  type ImportProblem,
  type ProxyView,
} from "@/server/browser/proxies"
import { releaseProxy, replaceEveryBad, replaceProxy, type ReplaceOutcome } from "@/server/browser/proxy-hold"
import {
  PROXY_KINDS,
  PROXY_PROTOCOLS,
  type ProxyTestResult,
} from "@/lib/social/options"

import { createErrorMessage } from "../error-message"

export type { ImportProblem, ProxyView, ReplaceOutcome }

/**
 * The Proxies dashboard's endpoints. Every one is admin-only and scoped to
 * the signed-in person, and none ever returns a proxy password.
 */

export const getProxyErrorMessage = createErrorMessage(
  {
    "has to be a number": "A proxy port has to be a number between 1 and 65535.",
    "needs a host": "A proxy needs a host.",
    "resolve to a public address":
      "That proxy host points back inside the network, so it was refused.",
    "does not exist": "That proxy is not there any more. Refresh the list.",
    "no proxies in that paste": "There are no proxies in that paste.",
    "monthly cost": "A proxy's monthly cost has to be an amount from 0 to 100000.",
    "renewal date": "A proxy's renewal date has to be a real day.",
    "at most": "One paste can hold at most 500 proxies.",
    "already saved": "That proxy is already saved.",
    "two letters": "A country paid for is two letters, such as US.",
    "sticky session": "A sticky session is a whole number of minutes from 1 to 10080.",
    ENCRYPTION_NOT_CONFIGURED:
      "A proxy password cannot be stored until CUSTOM_SHELL_SECRET_ENCRYPTION_KEY is set.",
  },
  "Something went wrong with the proxy. Check your connection and try again."
)

const proxyInput = z.object({
  label: z.string().trim().max(120).default(""),
  kind: z.enum(PROXY_KINDS),
  protocol: z.enum(PROXY_PROTOCOLS),
  host: z.string().trim().min(1).max(255),
  port: z.number().int().min(1).max(65_535),
  username: z.string().trim().max(255).default(""),
  /** Left out entirely to keep whatever password is stored. */
  password: z.string().max(500).optional(),
  /** Dollars a month, or null for not said. */
  monthlyCost: z.number().min(0).max(100_000).nullable().optional(),
  /** "2026-11-03", or null for not said. */
  renewsOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  /** Who sold it, the country paid for, and what was promised (`workspace/docs/browser/proxy-quality.md`). */
  seller: z.string().trim().max(120).optional(),
  boughtCountry: z.string().trim().max(2).optional(),
  fixedAddress: z.boolean().optional(),
  stickyMinutes: z.number().int().min(1).max(10_080).nullable().optional(),
  /** New proxy left the kind for the network check to set (part 47). */
  kindGuessed: z.boolean().optional(),
})

export type ProxyFormInput = z.input<typeof proxyInput>

const listFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }): Promise<ProxyView[]> => listProxies(context.user.id))

export function loadProxies() {
  return listFn()
}

const saveFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ id: z.string().min(1).nullable(), proxy: proxyInput }))
  .handler(async ({ context, data }): Promise<{ id: string }> => {
    if (data.id) {
      await updateProxy(context.user.id, data.id, data.proxy)
      return { id: data.id }
    }
    // A new proxy is fully checked before this answers, so it arrives graded (part 48).
    return { id: await createProxy(context.user.id, data.proxy, undefined, { check: true }) }
  })

export function saveProxy(id: string | null, proxy: ProxyFormInput) {
  return saveFn({ data: { id, proxy } })
}

const deleteFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ ids: z.array(z.string().min(1)).min(1).max(500) }))
  .handler(async ({ context, data }) => deleteProxies(context.user.id, data.ids))

export function removeProxies(ids: string[]) {
  return deleteFn({ data: { ids } })
}

const pasteExtras = z.object({
  seller: z.string().trim().max(120).optional(),
  monthlyCost: z.number().min(0).max(100_000).nullable().optional(),
  renewsOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
})

export type PasteExtras = z.input<typeof pasteExtras>

const importFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ text: z.string().max(100_000), extras: pasteExtras }))
  .handler(
    async ({ context, data }): Promise<{ added: number; problems: ImportProblem[]; skipped: ImportProblem[] }> =>
      importProxies(context.user.id, data.text, undefined, data.extras)
  )

export function pasteProxies(text: string, extras: PasteExtras = {}) {
  return importFn({ data: { text, extras } })
}

/** Paste in a list's Test them first (part 49): a few lines at a time, so the window can count them off. */
const testLinesFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ lines: z.array(z.object({ line: z.number().int().min(1), text: z.string().max(1_000) })).min(1).max(10) }))
  .handler(async ({ data }) => testPastedLines(data.lines))

export function testPasted(lines: Array<{ line: number; text: string }>) {
  return testLinesFn({ data: { lines } })
}

/** Full check on one ticked proxy (part 26); the screen sends them one by one for its progress line. */
export function runFullCheck(id: string) {
  return testFn({ data: { id } })
}

const releaseFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ id: z.string().min(1) }))
  .handler(async ({ context, data }) => releaseProxy(context.user.id, data.id))

/** Release: the Bad proxy's accounts run again (part 33). */
export function releaseBadProxy(id: string) {
  return releaseFn({ data: { id } })
}

const replaceFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ id: z.string().min(1).nullable() }))
  .handler(async ({ context, data }): Promise<ReplaceOutcome[]> =>
    data.id ? [await replaceProxy(context.user.id, data.id)] : replaceEveryBad(context.user.id)
  )

/** Replace it on one proxy (part 40), or on every Bad one when `id` is null (part 41). */
export function replaceProxies(id: string | null) {
  return replaceFn({ data: { id } })
}

const testFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ id: z.string().min(1) }))
  .handler(async ({ context, data }): Promise<ProxyTestResult> =>
    testProxy(context.user.id, data.id)
  )

export function runProxyTest(id: string) {
  return testFn({ data: { id } })
}
