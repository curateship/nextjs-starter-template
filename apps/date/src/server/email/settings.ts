import { desc, eq, isNotNull } from "drizzle-orm"

import {
  parseDripConfig,
  validateDripConfig,
  type DripConfig,
} from "@/lib/broadcasts/drip"
import {
  authLinkExpirySchema,
  parseAuthLinkExpiry,
  type AuthLinkExpiry,
} from "@/lib/email/auth-token-expiry"
import { normalizeQuietAfterEmails } from "@/lib/contacts/gone-quiet"
import { db, type CustomShellDb } from "@/server/db"
import { decryptSecret, encryptSecret } from "@/server/auth/encryption"
import { customShellEmailSettings } from "@/server/schema"
import { getAppLinkStatus, type AppLinkStatus } from "@/server/app-url"
import { workspaceBaseDomain } from "@/server/workspaces/host"
import {
  resolveSystemEmailSender,
  type SystemEmailSender,
} from "@/server/email/app-sender"

/** True in production, where sending without a key must fail loudly. */
function isProduction() {
  return (
    process.env.CUSTOM_SHELL_API_ENV === "production" ||
    process.env.NODE_ENV === "production"
  )
}

export async function getEmailSettings(
  workspaceId: string,
  database: CustomShellDb = db
) {
  const [row] = await database
    .select()
    .from(customShellEmailSettings)
    .where(eq(customShellEmailSettings.workspaceId, workspaceId))
    .limit(1)

  return row ?? null
}

/** Writes only the columns given, creating the row on the first save. */
async function upsertEmailSettings(
  workspaceId: string,
  patch: Partial<{
    fromEmail: string | null
    fromName: string | null
    systemFromEmail: string | null
    authLinkExpiry: AuthLinkExpiry
    resendApiKeyEncrypted: string | null
    resendWebhookSecretEncrypted: string | null
    dripDefaults: DripConfig
    inboundAddress: string | null
    crmReplyName: string | null
    crmReplySignature: string | null
    crmUnansweredDays: number
    crmQuoteReplies: boolean
    quietAfterEmails: number
  }>,
  database: CustomShellDb = db
) {
  const existing = await getEmailSettings(workspaceId, database)
  const timestamp = new Date()

  if (existing) {
    const [updated] = await database
      .update(customShellEmailSettings)
      .set({ ...patch, updatedAt: timestamp })
      .where(eq(customShellEmailSettings.workspaceId, workspaceId))
      .returning()
    return updated
  }

  const [created] = await database
    .insert(customShellEmailSettings)
    .values({
      workspaceId,
      fromEmail: null,
      fromName: null,
      systemFromEmail: null,
      resendApiKeyEncrypted: null,
      resendWebhookSecretEncrypted: null,
      ...patch,
      createdAt: timestamp,
      updatedAt: timestamp,
    })
    .returning()
  return created
}

export async function saveSystemEmailSender(
  workspaceId: string,
  systemFromEmail: string,
  database: CustomShellDb = db,
) {
  return upsertEmailSettings(
    workspaceId,
    { systemFromEmail: systemFromEmail.trim() || null },
    database,
  )
}

export async function saveAuthLinkExpiry(
  workspaceId: string,
  expiry: AuthLinkExpiry,
  database: CustomShellDb = db
) {
  return upsertEmailSettings(
    workspaceId,
    { authLinkExpiry: authLinkExpirySchema.parse(expiry) },
    database
  )
}

export async function saveEmailSender(
  workspaceId: string,
  input: { fromEmail: string; fromName: string },
  database: CustomShellDb = db
) {
  return upsertEmailSettings(
    workspaceId,
    {
      fromEmail: input.fromEmail.trim() || null,
      fromName: input.fromName.trim() || null,
    },
    database
  )
}

/**
 * Where this workspace's mail comes in: the Resend inbound address the CRM
 * reads and replies from.
 *
 * Saving an empty box clears it, which turns the CRM's sending off rather than
 * leaving it pointed at an address nobody owns.
 */
export async function saveInboundAddress(
  workspaceId: string,
  inboundAddress: string,
  database: CustomShellDb = db
) {
  return upsertEmailSettings(
    workspaceId,
    { inboundAddress: inboundAddress.trim().toLowerCase() || null },
    database
  )
}

/**
 * After how many days without an answer the bell says somebody is waiting
 * (CRM task 11). 0 turns it off. Kept between 0 and 60, the column's check.
 */
export async function saveCrmUnansweredDays(
  workspaceId: string,
  days: number,
  database: CustomShellDb = db
) {
  return upsertEmailSettings(
    workspaceId,
    { crmUnansweredDays: Math.min(60, Math.max(0, Math.round(days))) },
    database
  )
}

/**
 * The name CRM replies go out under.
 *
 * Saving an empty box clears it, and a cleared name falls back to the app name
 * at send time. Storing the fallback instead would freeze today's app name
 * into the row and leave it there after a rename.
 */
export async function saveCrmReplyName(
  workspaceId: string,
  name: string,
  database: CustomShellDb = db
) {
  return upsertEmailSettings(
    workspaceId,
    { crmReplyName: name.trim() || null },
    database
  )
}

/**
 * The lines that go under every CRM reply.
 *
 * Trailing blank lines and spaces come off, and a signature that is nothing
 * but whitespace saves as null. Otherwise a stray newline left in the box
 * would put an empty gap and a rule under every reply forever.
 */
export async function saveCrmReplySignature(
  workspaceId: string,
  signature: string,
  database: CustomShellDb = db
) {
  return upsertEmailSettings(
    workspaceId,
    { crmReplySignature: signature.trim() || null },
    database
  )
}

/**
 * Whether a CRM reply carries the message it answers underneath it.
 *
 * On for a workspace that has never touched this, which is what the column's
 * own default says too, because every mail client quotes by default.
 */
export async function saveCrmQuoteReplies(
  workspaceId: string,
  quoteReplies: boolean,
  database: CustomShellDb = db
) {
  return upsertEmailSettings(
    workspaceId,
    { crmQuoteReplies: quoteReplies },
    database
  )
}

/**
 * The pace a newly created newsletter starts from.
 *
 * Validated here rather than trusted from the browser, because it is written
 * onto every newsletter made afterwards — a default that contradicts itself
 * would be copied onto each one and only noticed at send time.
 */
export async function saveDripDefaults(
  workspaceId: string,
  config: DripConfig,
  database: CustomShellDb = db
) {
  const invalid = validateDripConfig(config)
  if (invalid) throw new Error("DRIP_SETTINGS_INVALID")
  return upsertEmailSettings(workspaceId, { dripDefaults: config }, database)
}

export async function saveQuietAfterEmails(
  workspaceId: string,
  emails: number,
  database: CustomShellDb = db
) {
  return upsertEmailSettings(
    workspaceId,
    { quietAfterEmails: normalizeQuietAfterEmails(emails) },
    database
  )
}

/** This workspace's run of unopened sends, or the built-in seven. */
export async function getQuietAfterEmails(
  workspaceId: string,
  database: CustomShellDb = db
): Promise<number> {
  const row = await getEmailSettings(workspaceId, database)
  return normalizeQuietAfterEmails(row?.quietAfterEmails)
}

/** What a new newsletter in this workspace is paced at. Off when never set. */
export async function getDripDefaults(
  workspaceId: string,
  database: CustomShellDb = db
): Promise<DripConfig> {
  const row = await getEmailSettings(workspaceId, database)
  return parseDripConfig(row?.dripDefaults)
}

export async function setEmailApiKey(
  workspaceId: string,
  apiKey: string,
  database: CustomShellDb = db
) {
  const key = apiKey.trim()
  if (!key) throw new Error("EMPTY_KEY")
  return upsertEmailSettings(
    workspaceId,
    { resendApiKeyEncrypted: encryptSecret(key) },
    database
  )
}

export async function clearEmailApiKey(
  workspaceId: string,
  database: CustomShellDb = db
) {
  return upsertEmailSettings(
    workspaceId,
    { resendApiKeyEncrypted: null },
    database
  )
}

export async function setResendWebhookSecret(
  workspaceId: string,
  secret: string,
  database: CustomShellDb = db
) {
  const value = secret.trim()
  if (!value) throw new Error("EMPTY_KEY")
  return upsertEmailSettings(
    workspaceId,
    { resendWebhookSecretEncrypted: encryptSecret(value) },
    database
  )
}

export async function clearResendWebhookSecret(
  workspaceId: string,
  database: CustomShellDb = db
) {
  return upsertEmailSettings(
    workspaceId,
    { resendWebhookSecretEncrypted: null },
    database
  )
}

/**
 * Every workspace's webhook signing secret, decrypted, for the receiver to
 * try in turn: the webhook URL carries no workspace, so which workspace a
 * call belongs to is exactly the question of whose secret signed it.
 * Unreadable secrets are skipped — they can verify nothing.
 */
export async function listResendWebhookSecrets(
  database: CustomShellDb = db
): Promise<{ workspaceId: string; secret: string }[]> {
  const rows = await database
    .select({
      workspaceId: customShellEmailSettings.workspaceId,
      encrypted: customShellEmailSettings.resendWebhookSecretEncrypted,
    })
    .from(customShellEmailSettings)

  const secrets: { workspaceId: string; secret: string }[] = []
  for (const row of rows) {
    if (!row.encrypted) continue
    try {
      secrets.push({
        workspaceId: row.workspaceId,
        secret: decryptSecret(row.encrypted),
      })
    } catch {
      continue
    }
  }
  return secrets
}

/** Only the last 4 characters, enough to recognise which key is set. */
function maskKey(key: string): string {
  return `••••${key.slice(-4)}`
}

/**
 * Whether the app can send an email at all, and what makes that true.
 *
 * Deliberately not the same question as "has this workspace saved a key". The
 * app's own emails — verification links, password resets, sign-in links —
 * take the one key there is wherever it was typed (`getAppEmailApiKey`), or
 * the server's own environment variable. So a workspace with an empty Email
 * tab can still be sending perfectly well, and saying "not set" there without
 * this would be a lie.
 */
export type EmailDeliveryStatus = {
  /** Where the key comes from, or null when there is no key anywhere. */
  source: "settings" | "environment" | null
  /**
   * True where a missing key fails the send outright. Off a production server
   * the link is written to the log instead, so sign-up still works locally.
   */
  failsWithoutKey: boolean
}

export async function getEmailDeliveryStatus(
  database: CustomShellDb = db
): Promise<EmailDeliveryStatus> {
  const failsWithoutKey = isProduction()

  // The same two places, in the same order, that `sendAuthEmail` reads. A
  // status that checked anything else would eventually disagree with what
  // actually happens when somebody presses "send me a link".
  if (await getAppEmailApiKey(database)) {
    return { source: "settings", failsWithoutKey }
  }
  if (process.env.CUSTOM_SHELL_RESEND_API_KEY) {
    return { source: "environment", failsWithoutKey }
  }
  return { source: null, failsWithoutKey }
}

/** What the settings page may see: never a secret itself, only masked tails. */
export type EmailSettingsStatus = {
  systemFromEmail: string
  fromEmail: string
  fromName: string
  keyConfigured: boolean
  maskedKey: string | null
  /** True when a key is stored but the server can no longer read it. */
  keyUnreadable: boolean
  webhookConfigured: boolean
  maskedWebhookSecret: string | null
  webhookUnreadable: boolean
  /** The pace a newly created newsletter starts from. */
  dripDefaults: DripConfig
  /** How long each kind of authentication link remains usable. */
  authLinkExpiry: AuthLinkExpiry
  /** Whether email works at all, which this workspace's key alone cannot say. */
  delivery: EmailDeliveryStatus
  /** Where links in sign-in, reset, and other system emails lead. */
  links: AppLinkStatus
  /** The active sender for this workspace's sign-in and security emails. */
  systemSender: SystemEmailSender
  /**
   * The address mail arrives at, which is what the CRM reads and replies
   * from. Empty means the CRM has no mailbox and cannot reply.
   */
  inboundAddress: string
  /**
   * The name CRM replies go out under, exactly as it was typed. Empty means
   * replies go out under the app name instead.
   */
  crmReplyName: string
  /**
   * The lines that go under every CRM reply, exactly as they were typed.
   * Empty means a reply goes out with nothing added.
   */
  crmReplySignature: string
  /** Whether a reply carries the message it answers underneath it. */
  crmQuoteReplies: boolean
  /** How many unopened sends in a row mark somebody as gone quiet. */
  quietAfterEmails: number
}

export async function getEmailSettingsStatus(
  workspaceId: string,
  database: CustomShellDb = db
): Promise<EmailSettingsStatus> {
  const row = await getEmailSettings(workspaceId, database)
  const systemSender = resolveSystemEmailSender(row?.systemFromEmail)

  let keyConfigured = false
  let maskedKey: string | null = null
  let keyUnreadable = false
  if (row?.resendApiKeyEncrypted) {
    try {
      maskedKey = maskKey(decryptSecret(row.resendApiKeyEncrypted))
      keyConfigured = true
    } catch {
      keyUnreadable = true
    }
  }

  let webhookConfigured = false
  let maskedWebhookSecret: string | null = null
  let webhookUnreadable = false
  if (row?.resendWebhookSecretEncrypted) {
    try {
      maskedWebhookSecret = maskKey(
        decryptSecret(row.resendWebhookSecretEncrypted)
      )
      webhookConfigured = true
    } catch {
      webhookUnreadable = true
    }
  }

  return {
    systemFromEmail: systemSender.address,
    fromEmail: row?.fromEmail ?? "",
    fromName: row?.fromName ?? "",
    keyConfigured,
    maskedKey,
    keyUnreadable,
    webhookConfigured,
    maskedWebhookSecret,
    webhookUnreadable,
    dripDefaults: parseDripConfig(row?.dripDefaults),
    authLinkExpiry: parseAuthLinkExpiry(row?.authLinkExpiry),
    delivery: await getEmailDeliveryStatus(database),
    links: getAppLinkStatus(),
    systemSender,
    inboundAddress: row?.inboundAddress ?? "",
    crmReplyName: row?.crmReplyName ?? "",
    crmReplySignature: row?.crmReplySignature ?? "",
    crmQuoteReplies: row?.crmQuoteReplies ?? true,
    quietAfterEmails: normalizeQuietAfterEmails(row?.quietAfterEmails),
  }
}

export type EmailKeyTestResult =
  | { result: "ok" }
  | { result: "rejected"; reason: string }
  | { result: "unreachable" }
  | { result: "error"; status: number }

/**
 * Asks Resend whether a key is genuine, without sending anything: listing the
 * account's domains needs a valid key and changes nothing.
 *
 * Tests the pasted key when one rides in, otherwise the stored one — the same
 * split the AI key test makes, so a key can be checked before it is saved.
 */
export async function testEmailApiKey(
  workspaceId: string,
  apiKey?: string,
  database: CustomShellDb = db
): Promise<EmailKeyTestResult> {
  let key = apiKey?.trim() ?? ""
  if (!key) {
    const row = await getEmailSettings(workspaceId, database)
    if (row?.resendApiKeyEncrypted) {
      // A stored key that cannot be read throws SECRET_UNREADABLE here, which
      // tells the admin to paste it again rather than "the key is wrong".
      key = decryptSecret(row.resendApiKeyEncrypted)
    }
  }
  if (!key) throw new Error("NO_KEY")

  let response: Response
  try {
    response = await fetch("https://api.resend.com/domains", {
      headers: { Authorization: `Bearer ${key}` },
    })
  } catch {
    return { result: "unreachable" }
  }

  if (response.ok) return { result: "ok" }
  const body = (await response.json().catch(() => null)) as {
    name?: string
    type?: string
    message?: string
    error?: { name?: string; type?: string; message?: string }
  } | null
  // A sending-only key proves it is genuine by reaching Resend's permission
  // check. It cannot list domains, but it can do the one job this app needs.
  const name = body?.name ?? body?.type ?? body?.error?.name ?? body?.error?.type
  const reason =
    (body?.message ?? body?.error?.message ?? "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 500) || "Resend rejected it."
  if (
    name === "restricted_api_key" ||
    /restricted to (only )?send emails/i.test(reason)
  ) {
    return { result: "ok" }
  }
  // 400 included: this GET carries no body, so a 400 can only mean Resend
  // looked at the key itself and turned it away as malformed.
  if ([400, 401, 403].includes(response.status)) {
    return { result: "rejected", reason }
  }
  return { result: "error", status: response.status }
}

/**
 * The Resend key the app's **own** emails use — verification links, password
 * resets, sign-in links, the security alerts.
 *
 * Those belong to the app rather than to a workspace: somebody clicking a
 * verification link has no workspace and barely has an account. But the box an
 * admin types the key into is the per-workspace Settings → Email tab, because
 * that is where the newsletter needs it.
 *
 * So this takes the one configured mail account there is — the most recently
 * saved row that carries a key. There is a single Resend account behind this
 * app, and the Settings tab is where it gets entered.
 *
 * Returns null when nothing is saved, which is the caller's cue to fall back to
 * the environment variable or to log instead of send.
 */
export async function getAppEmailApiKey(
  database: CustomShellDb = db,
  workspaceId?: string
): Promise<string | null> {
  // **This site's key first, then any other site's.** A site that has saved its
  // own sender sends on it; one that has not falls back to the deployment's,
  // which on an app with one site is the only key there has ever been. Said
  // here rather than hidden in a helper, because "whose key sent that" is the
  // question somebody asks when an email arrives from the wrong business.
  //
  // The `is not null` belongs in the query, not after it. Taking the newest row
  // and then checking would hand back nothing whenever the most recently
  // touched workspace is one that only ever set a from-address.
  const rows = await database
    .select({
      workspaceId: customShellEmailSettings.workspaceId,
      encrypted: customShellEmailSettings.resendApiKeyEncrypted,
    })
    .from(customShellEmailSettings)
    .where(isNotNull(customShellEmailSettings.resendApiKeyEncrypted))
    .orderBy(desc(customShellEmailSettings.updatedAt))

  // This site's rows to the front, everything else in the order it came.
  const ordered = workspaceId
    ? [
        ...rows.filter((row) => row.workspaceId === workspaceId),
        ...rows.filter((row) => row.workspaceId !== workspaceId),
      ]
    : rows

  for (const row of ordered) {
    if (!row.encrypted) continue
    try {
      return decryptSecret(row.encrypted)
    } catch {
      // A key nobody can read is the same as no key — try the next one rather
      // than falling silent because one workspace's secret went unreadable.
      continue
    }
  }

  return null
}

/**
 * The key a newsletter, sequence or automation email sends with: the one saved
 * in Settings → Email, or else the server's `CUSTOM_SHELL_RESEND_API_KEY`, the
 * same key sign-up and reset emails already use. Without the second, a site
 * whose key lives only on the server could send a sign-up link but not a test
 * newsletter (systemeverything.com, 22 Nov 2026). A saved key nobody can read
 * counts as no saved key.
 *
 * Only an app that is one site borrows the server's key. On an app serving many
 * sites, each site's owner brings their own, so nobody mails their list on the
 * operator's Resend account.
 */
function workspaceOrServerKey(encrypted: string | null | undefined) {
  if (encrypted) {
    try {
      return decryptSecret(encrypted)
    } catch {
      // Fall through to the server's key.
    }
  }
  if (workspaceBaseDomain()) return ""
  return process.env.CUSTOM_SHELL_RESEND_API_KEY?.trim() ?? ""
}

/**
 * Which piece is missing when `getSendableEmailConfig` says no, so the message
 * names the box to fill in rather than always blaming the from address.
 */
export async function getEmailSetupProblem(
  workspaceId: string,
  database: CustomShellDb = db
): Promise<"EMAIL_FROM_MISSING" | "EMAIL_KEY_MISSING"> {
  const settings = await getEmailSettings(workspaceId, database)
  return settings?.fromEmail ? "EMAIL_KEY_MISSING" : "EMAIL_FROM_MISSING"
}

export type SendableEmailConfig = {
  /** Empty outside production means "log it instead of sending it". */
  apiKey: string
  from: string
  fromEmail: string
  fromName: string | null
  /**
   * Where a reply to a broadcast, sequence or automation email goes: the
   * CRM's first inbound address, so pressing Reply lands in the Inbox
   * (Tyler, 14 Dec 2026, "Inbox is just a way for us to reply to emails from
   * people replying in broadcast"). Null when the site has no inbound address,
   * or when it is the from address already, and then the mail carries no
   * Reply-To and replies go to the from address as before.
   */
  replyTo: string | null
}

/**
 * The from-address and key a send needs, or null when the workspace is not set
 * up to send at all.
 *
 * Production insists on a real key: a broadcast that cannot actually be
 * delivered must pause and say so, never quietly do nothing. Outside
 * production a missing key is fine and the provider writes each message to the
 * server log instead, so a send can be walked end to end locally.
 */
export async function getSendableEmailConfig(
  workspaceId: string,
  database: CustomShellDb = db
): Promise<SendableEmailConfig | null> {
  const settings = await getEmailSettings(workspaceId, database)
  if (!settings?.fromEmail) return null

  const apiKey = workspaceOrServerKey(settings.resendApiKeyEncrypted)
  if (!apiKey && isProduction()) return null

  const from = settings.fromName
    ? `${settings.fromName} <${settings.fromEmail}>`
    : settings.fromEmail

  const inbound = settings.inboundAddress?.trim().toLowerCase() || null
  const replyTo =
    inbound && inbound !== settings.fromEmail.trim().toLowerCase() ? inbound : null

  return {
    apiKey,
    from,
    fromEmail: settings.fromEmail,
    fromName: settings.fromName,
    replyTo,
  }
}
