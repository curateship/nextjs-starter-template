import { and, desc, eq, inArray, or, sql } from "drizzle-orm"

import { automationGraphSchema } from "@/lib/automations/graph"
import { readSendSequence, sendSequenceNode } from "@/lib/automations/nodes/send-sequence"
import { automationEntryNodeId } from "@/lib/automations/run"
import { personalizeEmail, renderBroadcastEmailHtml } from "@/lib/broadcasts/render"
import {
  sequenceFromGraph,
  sequenceToGraph,
  newSequenceEmail,
  type SequenceSteps,
} from "@/lib/broadcasts/sequence-graph"
import { uuid } from "@/server/auth/security"
import {
  listAutomationAudience,
  type AutomationAudience,
  type AutomationRecipient,
} from "@/server/automations/audience"
import { workspaceForRun } from "@/server/automations/runs"
import { audienceForRun, refreshRunClaim } from "@/server/automations/send-email"
import {
  createWorkspaceAutomation,
  deleteWorkspaceAutomations,
  duplicateWorkspaceAutomation,
  inspectAutomation,
  saveWorkspaceAutomation,
} from "@/server/automations/flows"
import { db, type CustomShellDb } from "@/server/db"
import { emailBrandName, protectSentEmailLogos } from "@/server/email/branding"
import { plural } from "@/lib/format/plural"
import { getEmailProvider } from "@/server/email/provider"
import { composeFromAddress } from "@/server/email/send"
import { getEmailSetupProblem, getSendableEmailConfig } from "@/server/email/settings"
import { buildUnsubscribeUrl, canBuildUnsubscribeLinks } from "@/server/email/unsubscribe"
import {
  customShellAutomationRuns,
  customShellAutomations,
  type CustomShellAutomation,
  type CustomShellAutomationRun,
} from "@/server/schema"

/**
 * The CRM's sequences (`workspace/docs/email/sequences.md`): automations of
 * kind `sequence`, read and written as a list of emails, with no start of
 * their own. A flow's Send sequence step starts one for its person. Every
 * write goes through the automation functions, so the server's compile is
 * still the only thing that writes what the engine runs.
 */

/** A flow whose Send sequence step points at a sequence. */
export type SequenceUser = { id: string; name: string }

export type SequenceRow = {
  id: string
  name: string
  /** Null when the stored steps are not a chain this tab drew. */
  steps: SequenceSteps | null
  /** The flows whose Send sequence step sends it, by name. */
  usedBy: SequenceUser[]
  /** People partway through: started and not yet past the last email. */
  inProgress: number
  /** People who got every email. */
  finished: number
  updatedAt: Date
}

async function runCounts(automationIds: string[], database: CustomShellDb) {
  if (!automationIds.length) return new Map<string, { inProgress: number; finished: number }>()
  const rows = await database
    .select({
      automationId: customShellAutomationRuns.automationId,
      inProgress: sql<number>`(count(*) filter (where ${customShellAutomationRuns.status} in ('active', 'waiting_approval')))::int`,
      finished: sql<number>`(count(*) filter (where ${customShellAutomationRuns.status} = 'completed'))::int`,
    })
    .from(customShellAutomationRuns)
    .where(and(inArray(customShellAutomationRuns.automationId, automationIds), eq(customShellAutomationRuns.testRun, false)))
    .groupBy(customShellAutomationRuns.automationId)
  return new Map(rows.map((row) => [row.automationId, { inProgress: row.inProgress, finished: row.finished }]))
}

/**
 * Which flows send which sequence, read from each flow's saved steps. A flow
 * still being drawn counts too: its step already names the sequence.
 */
async function sequenceUsers(workspaceId: string, database: CustomShellDb) {
  const flows = await database
    .select({ id: customShellAutomations.id, name: customShellAutomations.name, graph: customShellAutomations.graph })
    .from(customShellAutomations)
    .where(and(eq(customShellAutomations.workspaceId, workspaceId), eq(customShellAutomations.kind, "flow")))
    .orderBy(customShellAutomations.name)
  const users = new Map<string, SequenceUser[]>()
  for (const flow of flows) {
    const graph = automationGraphSchema.safeParse(flow.graph)
    if (!graph.success) continue
    const sent = new Set(
      graph.data.nodes
        .filter((node) => node.kind === sendSequenceNode.kind)
        .map((node) => readSendSequence(node.settings).sequenceId)
        .filter(Boolean)
    )
    for (const sequenceId of sent) users.set(sequenceId, [...(users.get(sequenceId) ?? []), { id: flow.id, name: flow.name }])
  }
  return users
}

function toRow(
  row: CustomShellAutomation,
  counts: { inProgress: number; finished: number } | undefined,
  usedBy: SequenceUser[] = []
): SequenceRow {
  const graph = automationGraphSchema.safeParse(row.graph)
  return {
    id: row.id,
    name: row.name,
    steps: graph.success ? sequenceFromGraph(graph.data) : null,
    usedBy,
    inProgress: counts?.inProgress ?? 0,
    finished: counts?.finished ?? 0,
    updatedAt: row.updatedAt,
  }
}

/** This site's sequences, the one changed last first. */
export async function listSequences(workspaceId: string, database: CustomShellDb = db): Promise<SequenceRow[]> {
  const rows = await database
    .select()
    .from(customShellAutomations)
    .where(and(eq(customShellAutomations.workspaceId, workspaceId), eq(customShellAutomations.kind, "sequence")))
    .orderBy(desc(customShellAutomations.updatedAt))
  const [counts, users] = await Promise.all([
    runCounts(
      rows.map((row) => row.id),
      database
    ),
    sequenceUsers(workspaceId, database),
  ])
  return rows.map((row) => toRow(row, counts.get(row.id), users.get(row.id)))
}

/** One of this site's sequences, or an error when the id is not one. */
async function requireSequence(workspaceId: string, id: string, database: CustomShellDb) {
  const [row] = await database
    .select()
    .from(customShellAutomations)
    .where(
      and(
        eq(customShellAutomations.id, id),
        eq(customShellAutomations.workspaceId, workspaceId),
        eq(customShellAutomations.kind, "sequence")
      )
    )
    .limit(1)
  if (!row) throw new Error("NOT_FOUND")
  return row
}

async function withCounts(row: CustomShellAutomation, database: CustomShellDb) {
  const [counts, users] = await Promise.all([runCounts([row.id], database), sequenceUsers(row.workspaceId, database)])
  return toRow(row, counts.get(row.id), users.get(row.id))
}

/** A new sequence holding one empty email. */
export async function createSequence(
  workspaceId: string,
  userId: string,
  name: string,
  database: CustomShellDb = db
): Promise<SequenceRow> {
  const graph = sequenceToGraph({ emails: [newSequenceEmail(true)] })
  const row = await createWorkspaceAutomation(workspaceId, userId, name, database, graph, "sequence")
  return toRow(row, undefined)
}

/**
 * Saves the name and the emails. People already partway through keep the
 * emails as they were when they started; only people who start after the
 * save get the new ones.
 */
export async function saveSequence(
  workspaceId: string,
  input: { id: string; name: string; steps: SequenceSteps },
  database: CustomShellDb = db
): Promise<SequenceRow> {
  const row = await saveWorkspaceAutomation(
    workspaceId,
    { id: input.id, name: input.name, graph: sequenceToGraph(input.steps) },
    database,
    "sequence"
  )
  if (!row) throw new Error("NOT_FOUND")
  return withCounts(row, database)
}

/** A copy, named "… copy". */
export async function duplicateSequence(
  workspaceId: string,
  userId: string,
  id: string,
  database: CustomShellDb = db
): Promise<SequenceRow> {
  await requireSequence(workspaceId, id, database)
  const row = await duplicateWorkspaceAutomation(workspaceId, userId, id, database)
  if (!row) throw new Error("NOT_FOUND")
  return toRow(row, undefined)
}

/** Deletes sequences only; a flow's id passed here is left alone. */
export async function deleteSequences(workspaceId: string, ids: string[], database: CustomShellDb = db) {
  const owned = await database
    .select({ id: customShellAutomations.id })
    .from(customShellAutomations)
    .where(
      and(
        inArray(customShellAutomations.id, ids),
        eq(customShellAutomations.workspaceId, workspaceId),
        eq(customShellAutomations.kind, "sequence")
      )
    )
  if (!owned.length) return 0
  return deleteWorkspaceAutomations(
    workspaceId,
    owned.map((row) => row.id),
    database
  )
}

/**
 * One email of a sequence, as last saved, sent once to the admin who pressed
 * Send myself a test. Built like a newsletter's test copy: "[TEST]" before
 * the subject, "Test" as the first name, and an unsubscribe link that leads
 * nowhere real. Nobody is started on the sequence and nothing is counted.
 */
export async function sendSequenceTestEmail(
  workspaceId: string,
  input: { sequenceId: string; emailId: string; toEmail: string },
  database: CustomShellDb = db
): Promise<{ ok: boolean; error?: string }> {
  const row = await requireSequence(workspaceId, input.sequenceId, database)
  const graph = automationGraphSchema.safeParse(row.graph)
  const steps = graph.success ? sequenceFromGraph(graph.data) : null
  const email = steps?.emails.find((candidate) => candidate.id === input.emailId)
  if (!email) throw new Error("EMAIL_GONE")
  if (email.blocks.length === 0) throw new Error("BLOCKS_REQUIRED")

  const config = await getSendableEmailConfig(workspaceId, database)
  if (!config) throw new Error(await getEmailSetupProblem(workspaceId, database))
  if (!canBuildUnsubscribeLinks()) throw new Error("UNSUBSCRIBE_NOT_CONFIGURED")

  const sampleContact = { email: input.toEmail, firstName: "Test", lastName: "Contact" }
  const html = renderBroadcastEmailHtml(email.blocks, {
    preheader: email.preheader,
    appName: await emailBrandName(workspaceId, database),
  })
  await protectSentEmailLogos(workspaceId, email.blocks, database)
  const subject = personalizeEmail(email.subject || row.name, sampleContact, { html: false })
  const result = await getEmailProvider(config.apiKey).send({
    from: composeFromAddress(email.fromName, config.from),
    to: input.toEmail,
    ...(config.replyTo ? { replyTo: config.replyTo } : {}),
    subject: `[TEST] ${subject}`.replace(/[\r\n]+/g, " "),
    html: personalizeEmail(html, sampleContact, {
      html: true,
      unsubscribeUrl: buildUnsubscribeUrl("test-contact"),
    }),
  })
  return result.success ? { ok: true } : { ok: false, error: result.error ?? "The test send did not go through" }
}

type NewSequenceRun = typeof customShellAutomationRuns.$inferInsert
type NewSequenceRunSubject = {
  contactId: string | null
  userId: string | null
  label: string | null
  key: string
}

/** How many people one page of an audience starts at a time. */
const START_BATCH_SIZE = 50

/** The run's label for one person of an audience: name and address, like a trigger's. */
function recipientLabel(recipient: AutomationRecipient) {
  const name = [recipient.firstName, recipient.lastName].filter(Boolean).join(" ").trim()
  return (name ? `${name} (${recipient.email})` : recipient.email).slice(0, 200)
}

/**
 * The Send sequence step: starts the sequence's own run, at email 1, and says
 * what it did for the flow's history.
 *
 * - **After an Audience step**, it starts the sequence for everybody in that
 *   audience, one run each, the way Send email mails all of them. Anybody
 *   already partway through this sequence is left where they are, so pressing
 *   Run now twice does not send anyone email 1 again.
 * - **Otherwise** it starts it for the run's one person, as a Segment trigger
 *   or a test makes.
 * - **A test run** is always the tester alone, even after an Audience step, so
 *   pressing Test never puts a whole segment into the sequence.
 *
 * Each new run's key names the flow's run, the step and the person, and the
 * database takes a key once per automation, so a step that is retried after a
 * crash cannot start the same person twice.
 */
export async function startSequenceForRun(
  input: {
    run: CustomShellAutomationRun
    nodeId: string
    settings: Record<string, unknown>
    now: Date
    testRun: boolean
  },
  database: CustomShellDb = db
): Promise<string> {
  const { run, nodeId, now } = input
  const { sequenceId, sequenceName } = readSendSequence(input.settings)
  const workspaceId = await workspaceForRun(run, database)
  const [sequence] = await database
    .select()
    .from(customShellAutomations)
    .where(
      and(
        eq(customShellAutomations.id, sequenceId),
        eq(customShellAutomations.workspaceId, workspaceId),
        eq(customShellAutomations.kind, "sequence")
      )
    )
    .limit(1)
  if (!sequence) {
    throw new Error(`The sequence "${sequenceName || "this step picked"}" no longer exists. Pick another in this step.`)
  }
  const inspected = inspectAutomation(sequence)
  const entry = inspected.compiledConfig ? automationEntryNodeId(inspected.compiledConfig) : null
  if (!inspected.compiledConfig || inspected.errors.length > 0 || !entry) {
    throw new Error(`The sequence "${sequence.name}" has an email that is not ready to send. Open it in CRM, Broadcasts, Sequences.`)
  }
  const emails = sequenceFromGraph(inspected.graph)?.emails.length
  const count = emails ? ` (${emails} ${plural(emails, "email")})` : ""
  // Held in constants: the checks above do not reach inside the function below.
  const configSnapshot = inspected.compiledConfig
  const firstNodeId = entry

  const newRun = (subject: NewSequenceRunSubject): NewSequenceRun => ({
    id: uuid(),
    automationId: sequence.id,
    userId: run.userId,
    workspaceId: sequence.workspaceId,
    status: "active",
    currentNodeId: firstNodeId,
    configSnapshot,
    wakeAt: now,
    attempts: 0,
    subjectContactId: subject.contactId,
    subjectUserId: subject.userId,
    subjectLabel: subject.label,
    testRun: input.testRun,
    testRecipientEmail: run.testRecipientEmail,
    triggerKind: sendSequenceNode.kind,
    triggerKey: subject.key,
    startedAt: now,
    createdAt: now,
    updatedAt: now,
  })

  const audience = input.testRun ? null : await audienceForRun(run, nodeId, database)
  if (audience) {
    return startSequenceForAudience({ run, nodeId, now, sequence, count, audience, workspaceId, newRun }, database)
  }

  const who = run.subjectLabel?.trim()
  if (!run.subjectContactId && !run.subjectUserId) {
    throw new Error(
      "This run has no person to start the sequence for. Put an Audience step before Send sequence, or start the flow with the Segment trigger."
    )
  }
  await database
    .insert(customShellAutomationRuns)
    .values(
      newRun({
        contactId: run.subjectContactId,
        userId: run.subjectUserId,
        label: run.subjectLabel,
        key: `run:${run.id}:${nodeId}`,
      })
    )
    .onConflictDoNothing()
  return input.testRun
    ? `Started a test of "${sequence.name}"${count} for ${who ?? "the test person"}. Its emails go to the test address.`
    : `Started "${sequence.name}"${count} for ${who ?? "this person"}.`
}

/**
 * Everybody in the Audience step, 50 at a time, each on their own run of the
 * sequence. Skips accounts that never confirmed their email, as Send email
 * does, and anybody with an active run of this sequence already.
 */
async function startSequenceForAudience(
  input: {
    run: CustomShellAutomationRun
    nodeId: string
    now: Date
    sequence: typeof customShellAutomations.$inferSelect
    count: string
    audience: AutomationAudience
    workspaceId: string
    newRun: (subject: NewSequenceRunSubject) => NewSequenceRun
  },
  database: CustomShellDb
): Promise<string> {
  const { run, nodeId, now, sequence, audience, workspaceId, newRun } = input
  let started = 0
  let alreadyIn = 0
  let unconfirmed = 0
  let after: { createdAt: Date; id: string } | undefined

  while (true) {
    const page = await listAutomationAudience(
      audience,
      workspaceId,
      { limit: START_BATCH_SIZE, after, timestamp: now },
      database
    )
    const confirmed = page.filter((recipient) => !recipient.userId || recipient.emailVerifiedAt)
    unconfirmed += page.length - confirmed.length

    const contactIds = confirmed.flatMap((recipient) => (recipient.contactId ? [recipient.contactId] : []))
    const userIds = confirmed.flatMap((recipient) => (!recipient.contactId && recipient.userId ? [recipient.userId] : []))
    const active = contactIds.length + userIds.length === 0
      ? []
      : await database
          .select({
            contactId: customShellAutomationRuns.subjectContactId,
            userId: customShellAutomationRuns.subjectUserId,
          })
          .from(customShellAutomationRuns)
          .where(
            and(
              eq(customShellAutomationRuns.automationId, sequence.id),
              eq(customShellAutomationRuns.status, "active"),
              eq(customShellAutomationRuns.testRun, false),
              or(
                contactIds.length ? inArray(customShellAutomationRuns.subjectContactId, contactIds) : undefined,
                userIds.length ? inArray(customShellAutomationRuns.subjectUserId, userIds) : undefined
              )
            )
          )
    const busyContacts = new Set(active.flatMap((row) => (row.contactId ? [row.contactId] : [])))
    const busyUsers = new Set(active.flatMap((row) => (row.userId ? [row.userId] : [])))

    const rows = confirmed.flatMap((recipient) => {
      const busy = recipient.contactId ? busyContacts.has(recipient.contactId) : busyUsers.has(recipient.userId ?? "")
      if (busy) {
        alreadyIn += 1
        return []
      }
      const person = recipient.contactId ? `c:${recipient.contactId}` : `u:${recipient.userId}`
      return [
        newRun({
          contactId: recipient.contactId,
          userId: recipient.contactId ? null : recipient.userId,
          label: recipientLabel(recipient),
          key: `run:${run.id}:${nodeId}:${person}`,
        }),
      ]
    })
    if (rows.length > 0) {
      const inserted = await database
        .insert(customShellAutomationRuns)
        .values(rows)
        .onConflictDoNothing()
        .returning({ id: customShellAutomationRuns.id })
      started += inserted.length
    }
    await refreshRunClaim(run, database, new Date())

    const last = page.at(-1)
    if (!last || page.length < START_BATCH_SIZE) break
    after = { createdAt: last.createdAt, id: last.cursorId }
  }

  const people = (n: number) => `${n.toLocaleString("en-US")} ${plural(n, "person", "people")}`
  const skipped = [
    alreadyIn ? `${people(alreadyIn)} already in it` : "",
    unconfirmed ? `${people(unconfirmed)} who never confirmed their email` : "",
  ].filter(Boolean)
  const tail = skipped.length ? ` Skipped ${skipped.join(" and ")}.` : ""
  return started === 0
    ? `Nobody new to start on "${sequence.name}".${tail}`
    : `Started "${sequence.name}"${input.count} for ${people(started)}.${tail}`
}
