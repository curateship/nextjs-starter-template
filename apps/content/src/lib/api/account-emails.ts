import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { EMAIL_MAX_LENGTH } from "@/lib/account-emails/mailbox"
import { passReaderWritten } from "@/lib/social/refusal-words"
import { setEmailDisabled } from "@/server/account-emails/disabled"
import {
  changeEmailGroup,
  createEmail,
  currentEmailCode,
  deleteEmails,
  groupEmails,
  revealEmailPassword,
  setAccountEmail,
  updateEmail,
} from "@/server/account-emails/emails"
import { emailHistory, type EmailEvent } from "@/server/account-emails/history"
import { listEmailsPage, type EmailAccount, type EmailAccountState, type EmailsPage, type EmailView, type UnfinishedEmail } from "@/server/account-emails/page"
import { adminGet, adminPost } from "@/server/guards"

import { createErrorMessage } from "./error-message"

export type { EmailAccount, EmailAccountState, EmailEvent, EmailsPage, EmailView, UnfinishedEmail }

/**
 * The Emails dashboard's endpoints (workspace/tasks/Emails/01-emails-dashboard.md).
 * Every one is admin only and scoped to the signed-in person. No page ever
 * gets a stored password or authenticator secret: the password comes out
 * only for the eye beside it, and the authenticator only as its current code.
 */

export const getEmailsErrorMessage = passReaderWritten(
  createErrorMessage(
    {
      "not there any more": "That email is not there any more. Refresh the list.",
      "recovery email is not an email address": "The recovery email is not an email address. Type it as name@example.com.",
      "its own recovery email": "An email cannot be its own recovery email.",
      "recovery phone needs": "A recovery phone needs at least 6 digits.",
      "not an authenticator secret": "That is not an authenticator secret. Paste the letters the site showed, or the otpauth:// link from its QR code.",
      "kind of code Content does not make": "That link asks for a kind of code Content does not make. Paste the secret letters instead.",
      "There is already a": "There is already one with that name. Pick another name.",
      "Give the": "Give it a name first.",
      ENCRYPTION_NOT_CONFIGURED: "This server has no encryption key set, so a password or a secret cannot be kept.",
    },
    "Something went wrong with the email. Check your connection and try again."
  )
)

const id = z.string().min(1).max(36)
const address = z.string().trim().min(1).max(EMAIL_MAX_LENGTH)

const loadFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }): Promise<EmailsPage> => listEmailsPage(context.user.id))

export function loadEmailsPage() {
  return loadFn()
}

const createFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ address }))
  .handler(async ({ context, data }): Promise<{ id: string }> => ({ id: await createEmail(context.user.id, data.address) }))

export function addEmail(text: string) {
  return createFn({ data: { address: text } })
}

const patchSchema = z.object({
  address: address.optional(),
  recoveryEmail: z.string().max(EMAIL_MAX_LENGTH).optional(),
  recoveryPhone: z.string().max(40).optional(),
  password: z.string().max(500).optional(),
  totpSecret: z.string().max(500).optional(),
  folderId: id.nullable().optional(),
  labelId: id.nullable().optional(),
  tags: z.array(z.string().max(40)).max(20).optional(),
})

const updateFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ id, patch: patchSchema }))
  .handler(async ({ context, data }) => updateEmail(context.user.id, data.id, data.patch))

export function saveEmail(emailId: string, patch: z.input<typeof patchSchema>) {
  return updateFn({ data: { id: emailId, patch } })
}

const disabledFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ id, disabled: z.boolean() }))
  .handler(async ({ context, data }) => setEmailDisabled(context.user.id, data.id, data.disabled))

/** Marks the mailbox shut, which stops every account on it, or working again (part 6). */
export function markEmailDisabled(emailId: string, disabled: boolean) {
  return disabledFn({ data: { id: emailId, disabled } })
}

const deleteFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ ids: z.array(id).min(1).max(500) }))
  .handler(async ({ context, data }) => deleteEmails(context.user.id, data.ids))

export function removeEmails(ids: string[]) {
  return deleteFn({ data: { ids } })
}

const groupFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z.object({
      what: z.enum(["folder", "label"]),
      action: z.enum(["create", "rename", "delete"]),
      id: id.nullable(),
      name: z.string().max(120).optional(),
    })
  )
  .handler(async ({ context, data }) => changeEmailGroup(context.user.id, data))

/** A folder or label for emails made, renamed or removed (part 16). */
export function changeEmailFolderOrLabel(input: { what: "folder" | "label"; action: "create" | "rename" | "delete"; id: string | null; name?: string }) {
  return groupFn({ data: input })
}

const groupEmailsFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z.object({
      ids: z.array(id).min(1).max(500),
      change: z.union([z.object({ folderId: id.nullable() }), z.object({ labelId: id.nullable() }), z.object({ addTag: z.string().trim().min(1).max(40) })]),
    })
  )
  .handler(async ({ context, data }) => groupEmails(context.user.id, data.ids, data.change))

/** Ticked emails into a folder, given a label or a tag, in one request. */
export function groupTickedEmails(ids: string[], change: { folderId: string | null } | { labelId: string | null } | { addTag: string }) {
  return groupEmailsFn({ data: { ids, change } })
}

const passwordFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ id }))
  .handler(async ({ context, data }): Promise<{ password: string }> => ({ password: await revealEmailPassword(context.user.id, data.id) }))

/** The stored password, only when the eye beside it is pressed (part 8). */
export function showEmailPassword(emailId: string) {
  return passwordFn({ data: { id: emailId } })
}

const codeFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ id }))
  .handler(async ({ context, data }) => currentEmailCode(context.user.id, data.id))

export function loadEmailCode(emailId: string) {
  return codeFn({ data: { id: emailId } })
}

const historyFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ id }))
  .handler(async ({ context, data }): Promise<EmailEvent[]> => emailHistory(context.user.id, data.id))

export function loadEmailHistory(emailId: string) {
  return historyFn({ data: { id: emailId } })
}

const accountEmailFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ accountId: id, address: z.string().trim().max(EMAIL_MAX_LENGTH) }))
  .handler(async ({ context, data }) => setAccountEmail(context.user.id, data.accountId, data.address, "typed"))

/** The Email row in an account's ⋮: an address joins or makes its email, an empty one takes it off. Returns what to warn about. */
export function setEmailOfAccount(accountId: string, text: string) {
  return accountEmailFn({ data: { accountId, address: text } })
}
