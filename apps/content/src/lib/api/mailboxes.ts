import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { PAGE_WAITS_MS } from "@/lib/account-emails/mail"
import { EMAIL_PROVIDERS, SIGN_UP_NETWORKS } from "@/lib/account-emails/tasks"
import type { PageAnswer } from "@/server/account-emails/answers"
import type { InboxRow, MailboxInbox, MailWaitingRow, OpenMessage, ProfileMail } from "@/server/account-emails/mail"
import type { EmailTaskView, ProfileCheck } from "@/server/account-emails/make"
import { adminGet, adminPost } from "@/server/guards"

import { getEmailsErrorMessage } from "./account-emails"

export type { EmailTaskView, InboxRow, MailboxInbox, MailWaitingRow, OpenMessage, PageAnswer, ProfileCheck, ProfileMail }

/**
 * Making an email in a browser profile and reading its mailbox
 * (workspace/tasks/Emails/02-make-and-manage-emails.md). Every one is admin
 * only and scoped to the signed-in person. None of them drives a browser:
 * each writes a row or a job, and the browser program does the rest. Failures
 * read through `mailboxErrorMessage`.
 */

const id = z.string().min(1).max(36)
const make = () => import("@/server/account-emails/make")
const mail = () => import("@/server/account-emails/mail")

// --- Making an email, its password and its recovery -------------------------

const checkFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ profileId: id }))
  .handler(async ({ context, data }): Promise<ProfileCheck> => (await make()).checkProfileForEmail(context.user.id, data.profileId))

/** What stands in the way of making an email in this profile. It may test the proxy again, so it can take a while. */
export function checkProfile(profileId: string) {
  return checkFn({ data: { profileId } })
}

const signUpFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ profileId: id, provider: z.enum(EMAIL_PROVIDERS), network: z.enum(SIGN_UP_NETWORKS).optional() }))
  .handler(async ({ context, data }): Promise<{ id: string }> => ({ id: await (await make()).startSignUp(context.user.id, data) }))

export function makeEmail(input: { profileId: string; provider: (typeof EMAIL_PROVIDERS)[number]; network?: (typeof SIGN_UP_NETWORKS)[number] }) {
  return signUpFn({ data: input })
}

const changeFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ id, kind: z.enum(["password", "recovery"]) }))
  .handler(async ({ context, data }): Promise<{ profileId: string }> => ({ profileId: await (await make()).startEmailChange(context.user.id, data.id, data.kind) }))

/** Change password, or Set recovery. Returns the profile whose browser to show. */
export function changeInMailbox(emailId: string, kind: "password" | "recovery") {
  return changeFn({ data: { id: emailId, kind } })
}

const openFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ id, profileId: id.optional() }))
  .handler(async ({ context, data }): Promise<{ profileId: string }> => ({ profileId: await (await make()).openMailbox(context.user.id, data.id, data.profileId) }))

/** Open mailbox. Returns the profile whose browser to show. */
export function openMailbox(emailId: string, profileId?: string) {
  return openFn({ data: { id: emailId, profileId } })
}

const taskFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ profileId: id }))
  .handler(async ({ context, data }): Promise<EmailTaskView | null> => (await make()).emailTaskFor(context.user.id, data.profileId))

/** What a person is in the middle of in this profile's browser, for the strip over it. */
export function loadEmailTask(profileId: string) {
  return taskFn({ data: { profileId } })
}

const TASK_ACTIONS = ["look", "save", "end"] as const

const actFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ taskId: id, action: z.enum(TASK_ACTIONS) }))
  .handler(async ({ context, data }): Promise<{ emailId: string | null }> => {
    const server = await make()
    if (data.action === "save") return { emailId: await server.saveTask(context.user.id, data.taskId) }
    if (data.action === "look") await server.lookAtTask(context.user.id, data.taskId)
    else await server.endTask(context.user.id, data.taskId)
    return { emailId: null }
  })

/** Read the address, Save, or Stop. */
export function actOnEmailTask(taskId: string, action: (typeof TASK_ACTIONS)[number]) {
  return actFn({ data: { taskId, action } })
}

const networkFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ taskId: id, network: z.enum(SIGN_UP_NETWORKS) }))
  .handler(async ({ context, data }): Promise<void> => (await make()).goToNetwork(context.user.id, data.taskId, data.network))

export function openNetworkSignUp(taskId: string, network: (typeof SIGN_UP_NETWORKS)[number]) {
  return networkFn({ data: { taskId, network } })
}

const taskPasswordFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ taskId: id }))
  .handler(async ({ context, data }): Promise<{ password: string }> => ({ password: await (await make()).revealTaskPassword(context.user.id, data.taskId) }))

/** The password in the making, only when the eye beside it is pressed. */
export function showTaskPassword(taskId: string) {
  return taskPasswordFn({ data: { taskId } })
}

const typePasswordFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ taskId: id }))
  .handler(async ({ context, data }): Promise<{ answerId: string }> => ({ answerId: await (await make()).typePassword(context.user.id, data.taskId) }))

const typeCodeFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ profileId: id }))
  .handler(async ({ context, data }): Promise<{ answerId: string }> => ({ answerId: await (await make()).typeCode(context.user.id, data.profileId) }))

/** Types the password where the cursor is, and resolves once it has. */
export async function typePasswordHere(taskId: string): Promise<void> {
  await waitForAnswer((await typePasswordFn({ data: { taskId } })).answerId)
}

/** Types the newest code where the cursor is, and resolves once it has. */
export async function typeCodeHere(profileId: string): Promise<void> {
  await waitForAnswer((await typeCodeFn({ data: { profileId } })).answerId)
}

// --- Reading a mailbox ------------------------------------------------------

const inboxFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ id }))
  .handler(async ({ context, data }): Promise<MailboxInbox> => (await mail()).mailboxInbox(context.user.id, data.id))

export function loadInbox(emailId: string) {
  return inboxFn({ data: { id: emailId } })
}

const readFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.union([z.object({ emailId: id }), z.object({ profileId: id })]))
  .handler(async ({ context, data }): Promise<void> => {
    const server = await mail()
    if ("emailId" in data) await server.readMailboxNow(context.user.id, data.emailId)
    else await server.readProfileMailNow(context.user.id, data.profileId)
  })

/** Read now: one mailbox, or every mailbox of a profile. */
export function readMailNow(which: { emailId: string } | { profileId: string }) {
  return readFn({ data: which })
}

const messageFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ id, key: z.string().min(1).max(300), query: z.string().max(200) }))
  .handler(async ({ context, data }): Promise<{ answerId: string }> => ({ answerId: await (await mail()).askForMessage(context.user.id, data.id, { key: data.key, query: data.query }) }))

/** Opens one message in the profile's browser and resolves with its text. Nothing of it is saved. */
export async function openMessage(emailId: string, key: string, query = "", signal?: AbortSignal): Promise<OpenMessage> {
  return (await waitForAnswer((await messageFn({ data: { id: emailId, key, query } })).answerId, signal)) as OpenMessage
}

const searchFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ id, query: z.string().trim().min(1).max(200) }))
  .handler(async ({ context, data }): Promise<{ answerId: string }> => ({ answerId: await (await mail()).askForSearch(context.user.id, data.id, data.query) }))

/** Runs the provider's own search and resolves with what it found. Nothing is saved. */
export async function searchMailbox(emailId: string, query: string, signal?: AbortSignal): Promise<InboxRow[]> {
  const answer = (await waitForAnswer((await searchFn({ data: { id: emailId, query } })).answerId, signal)) as { rows: Array<Omit<InboxRow, "receivedAt"> & { receivedAt: string | null }> }
  return answer.rows.map((row) => ({ ...row, emailId, receivedAt: row.receivedAt ? new Date(row.receivedAt) : null }))
}

const linkFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ findingId: id }))
  .handler(async ({ context, data }): Promise<void> => (await mail()).openLink(context.user.id, data.findingId))

/** Open, on a confirm link that waited. */
export function openConfirmLink(findingId: string) {
  return linkFn({ data: { findingId } })
}

const newestFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ profileId: id }))
  .handler(async ({ context, data }): Promise<ProfileMail> => (await mail()).newestMail(context.user.id, data.profileId))

/** The three newest messages of a profile's mailboxes. */
export function loadNewestMail(profileId: string) {
  return newestFn({ data: { profileId } })
}

const accountCodeFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ accountId: id }))
  .handler(async ({ context, data }): Promise<{ code: string; at: Date; address: string } | null> => (await mail()).accountEmailedCode(context.user.id, data.accountId))

/** An account's newest emailed code, or null once it is over 15 minutes old. */
export function loadAccountCode(accountId: string) {
  return accountCodeFn({ data: { accountId } })
}

const waitingFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }): Promise<MailWaitingRow[]> => (await mail()).mailWaiting(context.user.id))

/** Mail waiting: each mailbox with a code, a ban email or a warning in the last day. */
export function loadMailWaiting() {
  return waitingFn()
}

// --- Waiting for the browser ------------------------------------------------

const answerFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ answerId: id }))
  .handler(async ({ context, data }): Promise<{ status: PageAnswer["status"]; json: string; error: string }> => {
    const answer = await (await import("@/server/account-emails/answers")).takeAnswer(context.user.id, data.answerId)
    return { status: answer.status, json: answer.status === "ready" ? JSON.stringify(answer.answer) : "", error: answer.status === "failed" ? answer.error : "" }
  })

const ASK_EVERY_MS = 1_500

/** The browser said why it could not, in words for the reader. */
export class BrowserSaid extends Error {}

/** What went wrong, in words: the browser's own when it gave any. */
export function mailboxErrorMessage(error: unknown): string {
  return error instanceof BrowserSaid ? error.message : getEmailsErrorMessage(error)
}

async function waitForAnswer(answerId: string, signal?: AbortSignal): Promise<unknown> {
  const until = Date.now() + PAGE_WAITS_MS
  while (Date.now() < until) {
    if (signal?.aborted) throw new DOMException("Closed", "AbortError")
    const answer = await answerFn({ data: { answerId } })
    if (answer.status === "ready") return JSON.parse(answer.json) as unknown
    if (answer.status === "failed") throw new BrowserSaid(answer.error)
    await new Promise((done) => setTimeout(done, ASK_EVERY_MS))
  }
  throw new BrowserSaid("The browser has not answered for five minutes. Check that it opens, then try again.")
}
