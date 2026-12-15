import { and, eq, inArray, isNull, sql } from "drizzle-orm"

import { automationCompiledConfigSchema } from "@/lib/automations/compile"
import { readSendEmailSettings } from "@/lib/automations/nodes/send-email"
import {
  personalizeEmail,
  renderBroadcastEmailHtml,
} from "@/lib/broadcasts/render"
import {
  listAutomationAudience,
  personMatchesAutomationAudience,
  readAutomationAudience,
  splitAccountName,
  type AutomationRecipient,
} from "@/server/automations/audience"
import { markQuietContacts } from "@/server/people/quiet-contacts"
import { workspaceForRun } from "@/server/automations/runs"
import type { CustomShellDb } from "@/server/db"
import { getEmailProvider, type EmailProvider } from "@/server/email/provider"
import { emailBrandName, protectSentEmailLogos } from "@/server/email/branding"
import { composeFromAddress } from "@/server/email/send"
import { getSendableEmailConfig } from "@/server/email/settings"
import {
  buildAccountUnsubscribeUrl,
  buildUnsubscribeUrl,
  canBuildUnsubscribeLinks,
} from "@/server/email/unsubscribe"
import {
  customShellAutomationDeliveries,
  customShellAutomationRuns,
  customShellAutomationRunSteps,
  customShellContacts,
  customShellUsers,
  type CustomShellAutomationRun,
} from "@/server/schema"
import { uuid } from "@/server/auth/security"

const SEND_BATCH_SIZE = 50
const CLAIM_REFRESH_EVERY = 10
const DEV_FROM = "Custom Shell <onboarding@resend.dev>"

type SendEmailContext = {
  database: CustomShellDb
  run: CustomShellAutomationRun
  nodeId: string
  settings: Record<string, unknown>
  now: () => Date
  testRun?: boolean
}

type Recipient = AutomationRecipient

/** The closest upstream Audience step this run actually completed, if any. */
export async function audienceForRun(
  run: CustomShellAutomationRun,
  currentNodeId: string,
  database: CustomShellDb
) {
  const steps = await database
    .select({ nodeId: customShellAutomationRunSteps.nodeId })
    .from(customShellAutomationRunSteps)
    .where(
      and(
        eq(customShellAutomationRunSteps.runId, run.id),
        eq(customShellAutomationRunSteps.kind, "audience"),
        eq(customShellAutomationRunSteps.status, "completed")
      )
    )
  if (steps.length === 0) return null

  const config = automationCompiledConfigSchema.parse(run.configSnapshot)
  const completed = new Set(steps.map((step) => step.nodeId))
  const visited = new Set([currentNodeId])
  let frontier = [currentNodeId]

  while (frontier.length > 0) {
    const parents = Array.from(
      new Set(
        config.edges
          .filter((edge) => frontier.includes(edge.to))
          .map((edge) => edge.from)
          .filter((id) => !visited.has(id))
      )
    )
    const audiences = parents.filter(
      (id) => completed.has(id) && config.nodes[id]?.kind === "audience"
    )
    if (audiences.length > 1) {
      throw new Error(
        "More than one completed Audience step can feed this email, so the run cannot safely choose who to contact."
      )
    }
    if (audiences.length === 1) {
      return readAutomationAudience(config.nodes[audiences[0]].settings)
    }

    for (const id of parents) visited.add(id)
    frontier = parents
  }

  throw new Error(
    "This run's completed Audience step does not feed this email, so nobody was emailed."
  )
}

/**
 * The run's one subject, used only when no Audience step came first: the
 * subscriber it was about (`subjectContactId`), or the account
 * (`subjectUserId`), emailed at its own address. Accounts are not on the
 * mailing list (Tyler, 9 Nov 2026), so an account run never looks for a
 * contact.
 */
async function subjectRecipient(
  run: CustomShellAutomationRun,
  workspaceId: string,
  database: CustomShellDb
): Promise<Recipient | null> {
  if (run.subjectContactId) {
    const [contact] = await database
      .select({
        id: customShellContacts.id,
        email: customShellContacts.email,
        firstName: customShellContacts.firstName,
        lastName: customShellContacts.lastName,
        createdAt: customShellContacts.createdAt,
      })
      .from(customShellContacts)
      .where(
        and(
          eq(customShellContacts.workspaceId, workspaceId),
          eq(customShellContacts.id, run.subjectContactId),
          // Cold counts as reachable here for the same reason it does in
          // `audience.ts`: they never opted out, and a message is how they
          // stop being cold.
          inArray(customShellContacts.status, ["subscribed", "cold"])
        )
      )
      .limit(1)
    return contact
      ? {
          contactId: contact.id,
          userId: null,
          email: contact.email,
          firstName: contact.firstName,
          lastName: contact.lastName,
          emailVerifiedAt: null,
          createdAt: contact.createdAt,
          cursorId: contact.id,
        }
      : null
  }

  if (!run.subjectUserId) return null
  const [account] = await database
    .select({
      id: customShellUsers.id,
      email: customShellUsers.email,
      name: customShellUsers.name,
      emailVerifiedAt: customShellUsers.emailVerifiedAt,
      createdAt: customShellUsers.createdAt,
    })
    .from(customShellUsers)
    .where(
      and(
        eq(customShellUsers.id, run.subjectUserId),
        eq(customShellUsers.status, "active"),
        // The account's own way out of automated mail.
        isNull(customShellUsers.automatedMailOffAt)
      )
    )
    .limit(1)
  return account
    ? {
        contactId: null,
        userId: account.id,
        email: account.email,
        ...splitAccountName(account.name),
        emailVerifiedAt: account.emailVerifiedAt,
        createdAt: account.createdAt,
        cursorId: account.id,
      }
    : null
}

function isProduction() {
  return (
    process.env.CUSTOM_SHELL_API_ENV === "production" ||
    process.env.NODE_ENV === "production"
  )
}

/** Real Resend in production; the existing logging provider in local work. */
async function emailProvider(
  workspaceId: string,
  database: CustomShellDb
): Promise<{ provider: EmailProvider; from: string; replyTo: string | null }> {
  const config = await getSendableEmailConfig(workspaceId, database)
  if (config) {
    return {
      provider: getEmailProvider(config.apiKey),
      from: config.from,
      replyTo: config.replyTo,
    }
  }
  if (isProduction()) {
    throw new Error(
      "Email is not set up for this workspace. Add a sender and Resend key in Settings → Email."
    )
  }

  return {
    provider: getEmailProvider(""),
    from: process.env.CUSTOM_SHELL_EMAIL_FROM || DEV_FROM,
    replyTo: null,
  }
}

/** Keep a long send's five-minute engine claim alive while batches run. */
export async function refreshRunClaim(
  run: CustomShellAutomationRun,
  database: CustomShellDb,
  timestamp: Date
) {
  if (!run.claimToken) return
  const [stillOurs] = await database
    .update(customShellAutomationRuns)
    .set({ claimedAt: timestamp })
    .where(
      and(
        eq(customShellAutomationRuns.id, run.id),
        eq(customShellAutomationRuns.claimToken, run.claimToken)
      )
    )
    .returning({ id: customShellAutomationRuns.id })
  if (!stillOurs) {
    throw new Error("This email step lost its run claim before it finished.")
  }
}

/**
 * Sends one recipient after reserving their paper-trail row.
 *
 * The future volume guard belongs before the first call to this function. More
 * suppression rules belong in audience/subject selection, before a row is
 * reserved. That keeps every safety check ahead of the irreversible send.
 */
async function sendRecipient({
  recipient,
  run,
  nodeId,
  subjectTemplate,
  htmlTemplate,
  includeUnsubscribe,
  provider,
  from,
  replyTo,
  database,
  timestamp,
}: {
  recipient: Recipient
  run: CustomShellAutomationRun
  nodeId: string
  subjectTemplate: string
  htmlTemplate: string
  includeUnsubscribe: boolean
  provider: EmailProvider
  from: string
  replyTo: string | null
  database: CustomShellDb
  timestamp: Date
}) {
  const id = uuid()
  // A subscriber's link takes them off the mailing list; an account's turns
  // its automated mail off.
  const unsubscribeUrl = !includeUnsubscribe
    ? undefined
    : recipient.contactId
      ? buildUnsubscribeUrl(recipient.contactId, id)
      : recipient.userId
        ? buildAccountUnsubscribeUrl(recipient.userId, id)
        : undefined
  const subject = personalizeEmail(subjectTemplate, recipient, {
    html: false,
  }).replace(/[\r\n]+/g, " ")
  const html = personalizeEmail(htmlTemplate, recipient, {
    html: true,
    unsubscribeUrl,
  })
  const [reserved] = await database
    .insert(customShellAutomationDeliveries)
    .values({
      id,
      runId: run.id,
      nodeId,
      contactId: recipient.contactId,
      userId: recipient.userId,
      toEmail: recipient.email,
      subject,
      status: "failed",
      error: "The send was interrupted, so delivery could not be confirmed.",
      createdAt: timestamp,
    })
    .onConflictDoNothing()
    .returning({ id: customShellAutomationDeliveries.id })
  if (!reserved) return

  let status: "sent" | "failed" = "failed"
  let providerMessageId: string | null = null
  let errorMessage: string | null = null
  try {
    const result = await provider.send({
      from,
      to: recipient.email,
      ...(replyTo ? { replyTo } : {}),
      subject,
      html,
      ...(unsubscribeUrl
        ? {
            headers: {
              "List-Unsubscribe": `<${unsubscribeUrl}>`,
              "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
            },
          }
        : {}),
    })
    status = result.success ? "sent" : "failed"
    providerMessageId = result.messageId ?? null
    errorMessage = result.success
      ? null
      : (result.error ?? "The send did not go through")
  } catch (error) {
    errorMessage = error instanceof Error ? error.message : String(error)
  }

  await database
    .update(customShellAutomationDeliveries)
    .set({ status, providerMessageId, error: errorMessage })
    .where(eq(customShellAutomationDeliveries.id, id))
}

/** Runs the built-in Send Email node. */
export async function executeSendEmailNode({
  database,
  run,
  nodeId,
  settings: rawSettings,
  now,
  testRun,
}: SendEmailContext) {
  const settings = readSendEmailSettings(rawSettings)
  // The run's own workspace, fixed when it started. See executors.ts.
  const workspaceId = await workspaceForRun(run, database)

  const audience = await audienceForRun(run, nodeId, database)
  if (testRun) {
    return executeTestEmail({
      database,
      run,
      nodeId,
      settings,
      audience,
      workspaceId,
      now,
    })
  }
  const fixedAt = now()
  const htmlTemplate = renderBroadcastEmailHtml(settings.blocks, {
    preheader: settings.preheader,
    appName: await emailBrandName(workspaceId, database),
  })
  const includeUnsubscribe = settings.blocks.some(
    (block) => block.kind === "footer" && block.content.showUnsubscribe
  )
  let skipped = 0
  let attempted = 0
  let emptyReason = ""
  let sender: Awaited<ReturnType<typeof emailProvider>> | null = null
  let logoProtection: Promise<number> | null = null

  /**
   * Everybody sent to since the last check, so going quiet is worked out once
   * per page instead of once per message. Emptied each time, so an audience of
   * 25,000 never holds 25,000 ids at once.
   */
  const sentTo: string[] = []
  const reconsiderQuiet = async () => {
    if (sentTo.length === 0) return
    const ids = sentTo.splice(0, sentTo.length)
    await markQuietContacts(workspaceId, ids, database)
  }

  const processRecipient = async (recipient: Recipient) => {
    if (recipient.userId && !recipient.emailVerifiedAt) {
      skipped += 1
      return
    }
    if (includeUnsubscribe && !canBuildUnsubscribeLinks()) {
      throw new Error(
        "Unsubscribe links are not set up, so this email cannot be sent safely."
      )
    }
    sender ??= await emailProvider(workspaceId, database)
    logoProtection ??= protectSentEmailLogos(
      workspaceId,
      settings.blocks,
      database
    )
    await logoProtection
    if (attempted % CLAIM_REFRESH_EVERY === 0) {
      await refreshRunClaim(run, database, now())
    }
    attempted += 1
    await sendRecipient({
      recipient,
      run,
      nodeId,
      subjectTemplate: settings.subject,
      htmlTemplate,
      includeUnsubscribe,
      provider: sender.provider,
      from: composeFromAddress(settings.fromName, sender.from),
      replyTo: sender.replyTo,
      database,
      timestamp: now(),
    })
    // Going quiet is a mailing-list idea; accounts have no list status.
    if (recipient.contactId) sentTo.push(recipient.contactId)
  }

  if (audience) {
    let after: { createdAt: Date; id: string } | undefined
    while (true) {
      const page = await listAutomationAudience(
        audience,
        workspaceId,
        { limit: SEND_BATCH_SIZE, after, timestamp: fixedAt },
        database
      )
      for (const recipient of page) await processRecipient(recipient)
      await reconsiderQuiet()
      const last = page.at(-1)
      if (!last || page.length < SEND_BATCH_SIZE) break
      after = { createdAt: last.createdAt, id: last.cursorId }
    }
  } else {
    const recipient = await subjectRecipient(run, workspaceId, database)
    if (recipient) {
      await processRecipient(recipient)
      await reconsiderQuiet()
    } else {
      emptyReason =
        run.subjectContactId || run.subjectUserId
          ? "the person this run was about could not receive email"
          : "this run had no Audience step and was not about a person"
    }
  }

  if (attempted > 0) await refreshRunClaim(run, database, now())

  const [counts] = await database
    .select({
      sent: sql<number>`count(*) filter (where ${customShellAutomationDeliveries.status} = 'sent')::int`,
      failed: sql<number>`count(*) filter (where ${customShellAutomationDeliveries.status} = 'failed')::int`,
    })
    .from(customShellAutomationDeliveries)
    .where(
      and(
        eq(customShellAutomationDeliveries.runId, run.id),
        eq(customShellAutomationDeliveries.nodeId, nodeId)
      )
    )

  const sent = counts?.sent ?? 0
  const failed = counts?.failed ?? 0
  if (sent === 0 && failed === 0 && skipped === 0) {
    return {
      type: "next" as const,
      summary: `Emailed 0, 0 failed — ${emptyReason || "nobody matched the audience"}.`,
    }
  }
  return {
    type: "next" as const,
    summary: `Emailed ${sent}, ${failed} failed, ${skipped} skipped because their email was not confirmed.`,
  }
}

/** Sends one personalised copy to the admin and records no member delivery. */
async function executeTestEmail({
  database,
  run,
  nodeId,
  settings,
  audience,
  workspaceId,
  now,
}: {
  database: CustomShellDb
  run: CustomShellAutomationRun
  nodeId: string
  settings: ReturnType<typeof readSendEmailSettings>
  audience: Awaited<ReturnType<typeof audienceForRun>>
  workspaceId: string
  now: () => Date
}) {
  const destination = run.testRecipientEmail?.trim()
  if (!destination || (!run.subjectContactId && !run.subjectUserId)) {
    throw new Error(
      "This test has no safe destination or chosen person, so no email was sent. Start a new test."
    )
  }

  // The contact exactly as a real send would read it, so a test that reaches
  // the admin is a send that would have reached the contact.
  const recipient = await subjectRecipient(run, workspaceId, database)
  if (!recipient) {
    return {
      type: "next" as const,
      summary:
        "No test email was sent because the chosen contact could not receive this email. The contact received nothing.",
    }
  }
  if (audience) {
    const matches = await personMatchesAutomationAudience(
      audience,
      workspaceId,
      { contactId: run.subjectContactId, userId: run.subjectUserId },
      database,
      now()
    )
    if (!matches) {
      return {
        type: "next" as const,
        summary: `${run.subjectLabel ?? "The chosen contact"} did not match this email's audience, so no test email was sent.`,
      }
    }
  }
  // The same rule a real send skips by: an account must have confirmed its
  // email, and an address with no account has nothing to confirm.
  if (recipient.userId && !recipient.emailVerifiedAt) {
    return {
      type: "next" as const,
      summary:
        "No test email was sent because the chosen contact's email is not confirmed. The contact received nothing.",
    }
  }

  const sender = await emailProvider(workspaceId, database)
  await protectSentEmailLogos(workspaceId, settings.blocks, database)
  const subject = `[TEST for ${recipient.email}] ${personalizeEmail(
    settings.subject,
    recipient,
    { html: false }
  )}`.replace(/[\r\n]+/g, " ")
  const html = personalizeEmail(
    renderBroadcastEmailHtml(settings.blocks, {
      preheader: settings.preheader,
      appName: await emailBrandName(workspaceId, database),
    }),
    recipient,
    { html: true, unsubscribeUrl: "#" }
  )
  const [reserved] = await database
    .insert(customShellAutomationDeliveries)
    .values({
      id: uuid(),
      runId: run.id,
      nodeId,
      contactId: null,
      userId: run.userId,
      toEmail: destination,
      subject,
      status: "failed",
      error:
        "The test send was interrupted, so delivery could not be confirmed.",
      createdAt: now(),
    })
    .onConflictDoNothing()
    .returning({ id: customShellAutomationDeliveries.id })
  if (!reserved) {
    return {
      type: "next" as const,
      summary: `The test email for ${recipient.email} was already attempted. The contact received nothing.`,
    }
  }

  let result: Awaited<ReturnType<EmailProvider["send"]>>
  try {
    result = await sender.provider.send({
      from: composeFromAddress(settings.fromName, sender.from),
      to: destination,
      ...(sender.replyTo ? { replyTo: sender.replyTo } : {}),
      subject,
      html,
    })
  } catch (error) {
    result = {
      success: false,
      error: error instanceof Error ? error.message : String(error),
    }
  }
  await database
    .update(customShellAutomationDeliveries)
    .set({
      status: result.success ? "sent" : "failed",
      providerMessageId: result.messageId ?? null,
      error: result.success
        ? null
        : (result.error ?? "The test send did not go through"),
    })
    .where(eq(customShellAutomationDeliveries.id, reserved.id))

  return {
    type: "next" as const,
    summary: result.success
      ? `Sent a test email to ${destination} for ${recipient.email}. The contact received nothing.`
      : `The test email to ${destination} failed: ${result.error ?? "the send did not go through"}. The contact received nothing.`,
  }
}
