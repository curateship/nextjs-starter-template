import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { adminGet } from "@/server/guards"
import { readAccountHealth, type AccountHealth } from "@/server/social/health"

import { createErrorMessage } from "../error-message"

export type { AccountHealth }

export const getAccountErrorMessage = createErrorMessage({}, "The readings could not be read. Check your connection and try again.")

/**
 * One Reddit account's karma, age and how its profile looks to a stranger, as
 * last read, and whether a check is under way. Null when it is not the
 * person's own.
 */
const healthFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ accountId: z.string().min(1) }))
  .handler(async ({ context, data }): Promise<AccountHealth | null> => readAccountHealth(context.user.id, data.accountId))

export function loadAccountHealth(accountId: string) {
  return healthFn({ data: { accountId } })
}
