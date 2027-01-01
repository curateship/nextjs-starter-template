import { createServerFn } from "@tanstack/react-start"

import { createErrorMessage } from "@/lib/api/error-message"
import type { ClaudeKeyStatus } from "@/lib/content-app/claude-key"
import { adminGet, adminPost } from "@/server/guards"

/**
 * The ⋮ of Projects, under Claude (`workspace/docs/claude-key.md`): the signed-in admin's
 * own key. The key comes back once, from the click that made it.
 */

export const getClaudeKeyErrorMessage = createErrorMessage(
  {},
  "Something went wrong with Claude's key. Check your connection and try again."
)

const loadStatusFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }): Promise<ClaudeKeyStatus | null> => {
    const { readClaudeKeyStatus } = await import("@/server/content-app/claude-key/key")
    return readClaudeKeyStatus(context.user.id)
  })

/** When the key was made and last used, or null with no key. */
export function loadClaudeKeyStatus(): Promise<ClaudeKeyStatus | null> {
  return loadStatusFn()
}

const makeKeyFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .handler(async ({ context }) => {
    const { makeClaudeKey, readClaudeKeyStatus } = await import("@/server/content-app/claude-key/key")
    const key = await makeClaudeKey(context.user.id)
    return { key, status: await readClaudeKeyStatus(context.user.id) }
  })

/** Makes a key, ending any old one. The only time the key itself is sent. */
export function makeClaudeKey(): Promise<{ key: string; status: ClaudeKeyStatus | null }> {
  return makeKeyFn()
}

const switchOffFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .handler(async ({ context }) => {
    const { switchOffClaudeKey } = await import("@/server/content-app/claude-key/key")
    await switchOffClaudeKey(context.user.id)
  })

export function switchOffClaudeKey(): Promise<void> {
  return switchOffFn()
}
