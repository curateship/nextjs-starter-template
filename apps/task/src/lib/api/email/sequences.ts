import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { createErrorMessage } from "@/lib/api/error-message"
import { sequenceStepsSchema, type SequenceSteps } from "@/lib/broadcasts/sequence-graph"
import {
  createSequence as createSequenceRow,
  deleteSequences as deleteSequenceRows,
  duplicateSequence as duplicateSequenceRow,
  listSequences,
  saveSequence as saveSequenceRow,
  sendSequenceTestEmail as sendSequenceTestEmailRow,
  type SequenceRow,
} from "@/server/email/sequences"
import { isTimeZone, type BroadcastDeliveriesPage } from "@/lib/api/email/broadcasts"
import {
  listSequenceEmailDeliveries,
  sequenceEmailSentByDay,
  sequenceStats,
  type SequenceStats,
} from "@/server/email/sequence-stats"
import { adminGet, adminPost } from "@/server/guards"
import { workspaceIdForRequest } from "@/server/workspaces/for-request"

/** One sequence as the Sequence tab and its right panel draw it. */
export type SequenceItem = {
  id: string
  name: string
  /** Null when the stored steps are not a chain the tab drew. */
  steps: SequenceSteps | null
  /** The automations whose Send sequence step sends it. */
  used_by: { id: string; name: string }[]
  in_progress: number
  finished: number
  updated_at: string
}

function toItem(row: SequenceRow): SequenceItem {
  return {
    id: row.id,
    name: row.name,
    steps: row.steps,
    used_by: row.usedBy,
    in_progress: row.inProgress,
    finished: row.finished,
    updated_at: row.updatedAt.toISOString(),
  }
}

const idSchema = z.string().min(1).max(36)
const nameSchema = z.string().trim().min(1).max(80)

export const getSequenceErrorMessage = createErrorMessage(
  {
    NOT_FOUND: "That sequence no longer exists.",
    NAME_REQUIRED: "Name the sequence first.",
    NAME_TAKEN: "Another sequence already has that name.",
    COPY_LIMIT: "Could not find a free name for the copy.",
    EMAIL_GONE: "That email is no longer in the sequence.",
    BLOCKS_REQUIRED: "Add something to the email before sending a test.",
    EMAIL_FROM_MISSING: "Add a Newsletter from address in Settings → Email first.",
    EMAIL_KEY_MISSING: "Add a Resend API key in Settings → Email first.",
    UNSUBSCRIBE_NOT_CONFIGURED:
      "This server cannot sign unsubscribe links, so nothing can go out. Set CUSTOM_SHELL_SECRET_ENCRYPTION_KEY and try again.",
  },
  "We could not save that change to the sequence. Please try again."
)

const loadSequencesFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }): Promise<SequenceItem[]> =>
    (await listSequences(await workspaceIdForRequest(context.user.id))).map(toItem)
  )

const createSequenceFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ name: nameSchema }))
  .handler(async ({ data, context }): Promise<SequenceItem> =>
    toItem(await createSequenceRow(await workspaceIdForRequest(context.user.id), context.user.id, data.name))
  )

const saveSequenceFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ id: idSchema, name: nameSchema, steps: sequenceStepsSchema }))
  .handler(async ({ data, context }): Promise<SequenceItem> =>
    toItem(await saveSequenceRow(await workspaceIdForRequest(context.user.id), data))
  )

const duplicateSequenceFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ id: idSchema }))
  .handler(async ({ data, context }): Promise<SequenceItem> =>
    toItem(await duplicateSequenceRow(await workspaceIdForRequest(context.user.id), context.user.id, data.id))
  )

const deleteSequencesFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ ids: z.array(idSchema).min(1).max(200) }))
  .handler(async ({ data, context }): Promise<{ count: number }> => ({
    count: await deleteSequenceRows(await workspaceIdForRequest(context.user.id), data.ids),
  }))

/** One saved email of the sequence, sent once to the admin who asked. */
const sendSequenceTestFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ sequenceId: idSchema, emailId: z.string().min(1).max(100) }))
  .handler(async ({ data, context }): Promise<{ ok: boolean; error?: string }> =>
    sendSequenceTestEmailRow(await workspaceIdForRequest(context.user.id), {
      ...data,
      toEmail: context.user.email,
    })
  )

const loadSequenceStatsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ id: idSchema }))
  .handler(async ({ data, context }): Promise<SequenceStats> =>
    sequenceStats(await workspaceIdForRequest(context.user.id), data.id)
  )

export function loadSequenceStats(id: string) {
  return loadSequenceStatsFn({ data: { id } })
}

const sequenceEmailSchema = z.object({ id: idSchema, emailId: z.string().min(1).max(56) })

/** One email's sends, newest first, shaped as a newsletter's so one list draws both. */
const loadEmailDeliveriesFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(
    sequenceEmailSchema.extend({
      limit: z.number().int().min(1).max(100).optional(),
      offset: z.number().int().min(0).optional(),
    })
  )
  .handler(async ({ data, context }): Promise<BroadcastDeliveriesPage> => {
    const { deliveries, hasMore } = await listSequenceEmailDeliveries(
      await workspaceIdForRequest(context.user.id),
      data.id,
      data.emailId,
      { limit: data.limit, offset: data.offset }
    )
    return {
      hasMore,
      deliveries: deliveries.map((row) => ({
        id: row.id,
        toEmail: row.toEmail,
        status: row.status as "sent" | "failed",
        error: row.error,
        created_at: row.createdAt.toISOString(),
      })),
    }
  })

const loadEmailSentByDayFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(
    // The viewer's timezone, so a day's count matches the day they see.
    sequenceEmailSchema.extend({ timeZone: z.string().max(64).refine(isTimeZone).optional() })
  )
  .handler(async ({ data, context }): Promise<Record<string, number>> =>
    sequenceEmailSentByDay(
      await workspaceIdForRequest(context.user.id),
      data.id,
      data.emailId,
      data.timeZone ?? "UTC"
    )
  )

export function loadSequenceEmailDeliveries(
  id: string,
  emailId: string,
  options: { limit?: number; offset?: number } = {}
) {
  return loadEmailDeliveriesFn({ data: { id, emailId, ...options } })
}

export function loadSequenceEmailSentByDay(id: string, emailId: string) {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone
  return loadEmailSentByDayFn({ data: { id, emailId, timeZone } })
}

export function loadSequences() {
  return loadSequencesFn()
}

export function createSequence(name: string) {
  return createSequenceFn({ data: { name } })
}

export function saveSequence(input: { id: string; name: string; steps: SequenceSteps }) {
  return saveSequenceFn({ data: input })
}

export function duplicateSequence(id: string) {
  return duplicateSequenceFn({ data: { id } })
}

export function deleteSequences(ids: string[]) {
  return deleteSequencesFn({ data: { ids } })
}

export function sendSequenceTestEmail(sequenceId: string, emailId: string) {
  return sendSequenceTestFn({ data: { sequenceId, emailId } })
}
