import { eq } from "drizzle-orm"

import { settingHref, settingWords } from "@/lib/content-app/app-settings"
import { dollars, LOW_BALANCE_CENTS, NUMBER_SERVICE_NAMES, NUMBER_SERVICES, type NumberService } from "@/lib/phone-numbers/options"
import { NOTICE_HEADINGS } from "@/lib/social/notice-words"
import { decryptSecret, encryptSecret } from "@/server/auth/encryption"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { ringBell } from "@/server/social/notices"

import { promoNumberServices } from "./schema"
import { numberClient, type NumberClient, type ServiceCredentials } from "./services"

/**
 * The ⋮ of Anti Detect, under Numbers (Numbers task, parts 2 and 8): each service's API key,
 * scrambled with the server's key, TextVerified's username, and each
 * balance as last read. A balance read under $5 rings the bell once, and
 * once more only after it has been back above $5.
 */

export type NumberKeyStatus = { configured: boolean; maskedKey: string | null; unreadable: boolean }

export type NumberServiceSettings = {
  service: NumberService
  key: NumberKeyStatus
  /** TextVerified's sign-in email; '' for SMSPool, which needs none. */
  username: string
  balanceCents: number | null
  balanceReadAt: Date | null
}

const SETTINGS_PLACE = settingWords("numbers")

async function serviceRow(service: NumberService, db: CustomShellDb) {
  const [row] = await db.select().from(promoNumberServices).where(eq(promoNumberServices.service, service)).limit(1)
  return row ?? null
}

async function writeRow(service: NumberService, set: Partial<typeof promoNumberServices.$inferInsert>, db: CustomShellDb) {
  const now = new Date()
  await db
    .insert(promoNumberServices)
    .values({ service, ...set, updatedAt: now })
    .onConflictDoUpdate({ target: promoNumberServices.service, set: { ...set, updatedAt: now } })
}

function keyStatus(stored: string): NumberKeyStatus {
  if (!stored) return { configured: false, maskedKey: null, unreadable: false }
  try {
    return { configured: true, maskedKey: `••••${decryptSecret(stored).slice(-4)}`, unreadable: false }
  } catch {
    return { configured: false, maskedKey: null, unreadable: true }
  }
}

export async function readNumberSettings(db: CustomShellDb = defaultDb): Promise<NumberServiceSettings[]> {
  const rows = await db.select().from(promoNumberServices)
  return NUMBER_SERVICES.map((service) => {
    const row = rows.find((one) => one.service === service)
    return {
      service,
      key: keyStatus(row?.keyEncrypted ?? ""),
      username: row?.username ?? "",
      balanceCents: row?.balanceCents ?? null,
      balanceReadAt: row?.balanceReadAt ?? null,
    }
  })
}

export async function numberKeyStatus(service: NumberService, db: CustomShellDb = defaultDb): Promise<NumberKeyStatus> {
  return keyStatus((await serviceRow(service, db))?.keyEncrypted ?? "")
}

export async function saveNumberKey(service: NumberService, apiKey: string, db: CustomShellDb = defaultDb): Promise<NumberKeyStatus> {
  const key = apiKey.trim()
  if (!key) throw new Error("EMPTY_KEY")
  // A new key may be another account's: its old balance and warning no longer hold.
  await writeRow(service, { keyEncrypted: encryptSecret(key), balanceCents: null, balanceReadAt: null, lowWarned: false }, db)
  return numberKeyStatus(service, db)
}

export async function removeNumberKey(service: NumberService, db: CustomShellDb = defaultDb): Promise<NumberKeyStatus> {
  await writeRow(service, { keyEncrypted: "", balanceCents: null, balanceReadAt: null, lowWarned: false }, db)
  return numberKeyStatus(service, db)
}

/** The saved key in full, only when the eye beside it is pressed (part 2). */
export async function revealNumberKey(service: NumberService, db: CustomShellDb = defaultDb): Promise<string> {
  return (await numberCredentials(service, db)).key
}

/** TextVerified signs in with the email its account was made with, beside the key. */
export async function saveTextVerifiedUsername(username: string, db: CustomShellDb = defaultDb): Promise<void> {
  const typed = username.trim().slice(0, 254)
  if (typed && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(typed)) throw new Error("TextVerified's Email is the one you signed up with, like name@example.com.")
  await writeRow("textverified", { username: typed, balanceCents: null, balanceReadAt: null, lowWarned: false }, db)
}

/** A service's saved key and username, or a sentence saying what to fill in. */
export async function numberCredentials(service: NumberService, db: CustomShellDb = defaultDb): Promise<ServiceCredentials> {
  const row = await serviceRow(service, db)
  const name = NUMBER_SERVICE_NAMES[service]
  if (!row?.keyEncrypted) throw new Error(`Paste your ${name} API key first, in ${SETTINGS_PLACE}.`)
  let key: string
  try {
    key = decryptSecret(row.keyEncrypted)
  } catch {
    throw new Error(`The saved ${name} key can no longer be read. Paste it again in ${SETTINGS_PLACE}.`)
  }
  if (service === "textverified" && !row.username) throw new Error(`Type the email your TextVerified account uses first, in ${SETTINGS_PLACE}.`)
  return { username: row.username, key }
}

export async function numberClientFor(service: NumberService, db: CustomShellDb = defaultDb): Promise<NumberClient> {
  return numberClient(service, await numberCredentials(service, db))
}

/**
 * Reads a service's balance, keeps it, and rings the bell once when it is
 * under $5 (part 8; Tyler, 14 Dec 2026: "Under $5"). `userIds` are the people
 * the bell rings for.
 */
export async function readBalance(
  service: NumberService,
  userIds: readonly string[],
  db: CustomShellDb = defaultDb,
  now: Date = new Date(),
  client?: NumberClient
): Promise<number> {
  const cents = await (client ?? (await numberClientFor(service, db))).balanceCents()
  const row = await serviceRow(service, db)
  const low = cents < LOW_BALANCE_CENTS
  await writeRow(service, { balanceCents: cents, balanceReadAt: now, lowWarned: low ? true : false }, db)
  if (low && !row?.lowWarned) {
    const name = NUMBER_SERVICE_NAMES[service]
    for (const userId of userIds) {
      await ringBell(
        userId,
        {
          kind: "number_balance",
          // A notice's id comes from its target, so each person gets a row of their own.
          targetId: `${service}:${userId}`,
          message: `${NOTICE_HEADINGS.number_balance} ${name} balance is ${dollars(cents)}. Top up.`,
          detail: `Top up on ${name} to keep buying numbers. The bell rings again only after the balance has been back above ${dollars(LOW_BALANCE_CENTS)}.`,
          href: settingHref("numbers"),
        },
        db,
        now
      )
    }
  }
  return cents
}

/** Tests a typed key, or the saved one, by reading the balance. Nothing is bought. */
export async function testNumberKey(service: NumberService, typedKey: string | undefined, db: CustomShellDb = defaultDb): Promise<{ ok: true; message: string } | { ok: false; message: string }> {
  const name = NUMBER_SERVICE_NAMES[service]
  let creds: ServiceCredentials
  try {
    const saved = await numberCredentials(service, db).catch(() => null)
    const row = await serviceRow(service, db)
    const key = typedKey?.trim() || saved?.key
    if (!key) return { ok: false, message: "There is no key to test. Paste one first." }
    if (service === "textverified" && !row?.username) return { ok: false, message: `Type the email your TextVerified account uses first, in the Email box under the key.` }
    creds = { username: row?.username ?? "", key }
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : String(error) }
  }
  try {
    const cents = await numberClient(service, creds).balanceCents()
    return { ok: true, message: `${name} answered. The balance is ${dollars(cents)}.` }
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : `${name} did not answer.` }
  }
}
