import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import type { CopyNote } from "@/lib/trade/copy/copy-rules"
import { userGet, userPost } from "@/server/guards"
import { hideCopyNotes, loadCopyNotes } from "@/server/trade/copy-ledger"

import { createErrorMessage } from "../error-message"

/**
 * The skipped copies in the Journal. Everybody has a Journal, so these take
 * the ordinary guards and not Copy trade's admin-only ones.
 */

export const getCopyNotesErrorMessage = createErrorMessage(
  {},
  "That did not work. Try it again."
)

const idSchema = z.string().min(1).max(36)

const loadCopyNotesFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .inputValidator(z.object({ walletIds: z.array(idSchema).max(200) }))
  .handler(({ data, context }): Promise<CopyNote[]> =>
    loadCopyNotes(context.user.id, data.walletIds)
  )

const hideCopyNotesFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ ids: z.array(idSchema).max(500) }))
  .handler(async ({ data, context }) => {
    await hideCopyNotes(context.user.id, data.ids)
    return { saved: true }
  })

export function readCopyNotes(walletIds: string[]) {
  return loadCopyNotesFn({ data: { walletIds } })
}

export function removeCopyNotes(ids: string[]) {
  return hideCopyNotesFn({ data: { ids } })
}
