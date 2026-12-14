import { browserEnterTextedCode, type CommandTarget } from "@/server/browser/command"
import { Refusal } from "@/server/browser/refusal"

import { CODE_FRESH_MS } from "./numbers"

/**
 * The `texted_code` job (Numbers task, part 4): types a code texted to the
 * account's bought number into its browser. A code older than ten minutes is
 * not typed, because the page that asked has moved on; the code is still in
 * the box and on the bell. The code itself never goes into an error.
 */
export async function runTextedCode(payload: Record<string, unknown>, target: CommandTarget, now: Date = new Date()): Promise<void> {
  const code = typeof payload.code === "string" ? payload.code : ""
  if (!/^\d{4,8}$/.test(code)) throw new Refusal("The texted code was not digits, so nothing was typed.")
  const sentAt = typeof payload.sentAt === "string" ? new Date(payload.sentAt) : null
  if (!sentAt || Number.isNaN(sentAt.getTime()) || now.getTime() - sentAt.getTime() > CODE_FRESH_MS) {
    throw new Refusal("The texted code is more than ten minutes old, so it was not typed. It is in the Get a number box on the account.")
  }
  const result = await browserEnterTextedCode(target, code)
  if (!result.typed) throw new Refusal(`${result.reason || "No page in this browser is asking for a code."} Type it by hand: it is in the Get a number box on the account.`)
}
