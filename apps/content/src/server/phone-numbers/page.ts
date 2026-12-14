import { and, asc, desc, eq, inArray, isNotNull } from "drizzle-orm"

import { countsAsBan } from "@/lib/bans/options"
import type { NumberApp, NumberKind, NumberService, NumberStatus } from "@/lib/phone-numbers/options"
import type { AccountImportance } from "@/lib/social/importance"
import { promoBans } from "@/server/bans/schema"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { promoAccounts, promoProjects } from "@/server/social/schema"

import { promoPhoneNumbers } from "./schema"
import { readNumberSettings } from "./settings"

/**
 * What the Anti Detect dashboard's Numbers and the Get a number box read
 * (Numbers task, parts 3 and 7): every number with every account on it,
 * banned and retired ones included, because the link to a banned account is
 * the point. The service's own id for a purchase never leaves the server.
 */

/** How an account on a number is doing, in the one word its row shows. */
export type NumberAccountState = "in_use" | "banned" | "retired"

export type NumberAccount = {
  id: string
  platform: string
  handle: string
  importance: AccountImportance
  state: NumberAccountState
  project: { id: string; name: string } | null
}

export type NumberView = {
  id: string
  digits: string
  country: string
  service: NumberService
  kind: NumberKind
  status: NumberStatus
  apps: NumberApp[]
  costCents: number
  endsAt: Date | null
  renewing: boolean
  lastCode: string
  lastCodeAt: Date | null
  /** Where the newest code was sent to be typed: "browser", "phone" or ''. */
  codeTypedTo: string
  createdAt: Date
  accounts: NumberAccount[]
  /** How many accounts a counted ban of each app hit on this number: `{ instagram: 1 }`. */
  bannedOn: Record<string, number>
}

export type NumbersPage = {
  numbers: NumberView[]
  /** Each service's balance as last read, null when never read; and whether its key is saved. */
  services: Array<{ service: NumberService; configured: boolean; balanceCents: number | null }>
}

function view(number: typeof promoPhoneNumbers.$inferSelect, accounts: NumberAccount[], bannedOn: Record<string, number>): NumberView {
  return {
    id: number.id,
    digits: number.digits,
    country: number.country,
    service: number.service,
    kind: number.kind,
    status: number.status,
    apps: number.apps,
    costCents: number.costCents,
    endsAt: number.endsAt,
    renewing: number.renewing,
    lastCode: number.lastCode,
    lastCodeAt: number.lastCodeAt,
    codeTypedTo: number.codeTypedTo,
    createdAt: number.createdAt,
    accounts,
    bannedOn,
  }
}

async function views(userId: string, numbers: Array<typeof promoPhoneNumbers.$inferSelect>, db: CustomShellDb): Promise<NumberView[]> {
  if (!numbers.length) return []
  const ids = numbers.map((number) => number.id)
  const [accounts, bans] = await Promise.all([
    db
      .select({ account: promoAccounts, projectName: promoProjects.name })
      .from(promoAccounts)
      .leftJoin(promoProjects, eq(promoProjects.id, promoAccounts.projectId))
      .where(and(eq(promoAccounts.userId, userId), inArray(promoAccounts.phoneNumberId, ids)))
      .orderBy(asc(promoAccounts.createdAt), asc(promoAccounts.id)),
    db
      .select({ numberId: promoBans.phoneNumberId, accountId: promoBans.accountId, app: promoBans.app, kind: promoBans.kind, id: promoBans.id })
      .from(promoBans)
      .where(and(eq(promoBans.userId, userId), isNotNull(promoBans.phoneNumberId), inArray(promoBans.phoneNumberId, ids))),
  ])
  /** Accounts, not rows: one account banned twice on a number is one account lost there. */
  const bannedOn = new Map<string, Record<string, Set<string>>>()
  const bannedAccounts = new Set<string>()
  for (const ban of bans) {
    if (!ban.numberId || !countsAsBan(ban.kind)) continue
    const apps = bannedOn.get(ban.numberId) ?? {}
    ;(apps[ban.app] ??= new Set()).add(ban.accountId ?? ban.id)
    bannedOn.set(ban.numberId, apps)
    if (ban.accountId) bannedAccounts.add(`${ban.numberId}:${ban.accountId}`)
  }
  return numbers.map((number) =>
    view(
      number,
      accounts
        .filter((row) => row.account.phoneNumberId === number.id)
        .map(({ account, projectName }) => ({
          id: account.id,
          platform: account.platform,
          handle: account.handle,
          importance: account.importance,
          state: account.retiredAt ? "retired" : bannedAccounts.has(`${number.id}:${account.id}`) ? "banned" : "in_use",
          project: account.projectId && projectName !== null ? { id: account.projectId, name: projectName } : null,
        })),
      Object.fromEntries(Object.entries(bannedOn.get(number.id) ?? {}).map(([app, hit]) => [app, hit.size]))
    )
  )
}

export async function listNumbersPage(userId: string, db: CustomShellDb = defaultDb): Promise<NumbersPage> {
  const [numbers, settings] = await Promise.all([
    db.select().from(promoPhoneNumbers).where(eq(promoPhoneNumbers.userId, userId)).orderBy(desc(promoPhoneNumbers.createdAt)),
    readNumberSettings(db),
  ])
  return {
    numbers: await views(userId, numbers, db),
    services: settings.map((one) => ({ service: one.service, configured: one.key.configured && (one.service === "smspool" || Boolean(one.username)), balanceCents: one.balanceCents })),
  }
}

/** One number as the box shows it, or null. */
export async function numberView(userId: string, numberId: string, db: CustomShellDb = defaultDb): Promise<NumberView | null> {
  const [number] = await db
    .select()
    .from(promoPhoneNumbers)
    .where(and(eq(promoPhoneNumbers.id, numberId), eq(promoPhoneNumbers.userId, userId)))
    .limit(1)
  if (!number) return null
  return (await views(userId, [number], db))[0] ?? null
}

/** The number an account is on, as the box on its right panel shows it, or null. */
export async function accountNumberView(userId: string, accountId: string, db: CustomShellDb = defaultDb): Promise<NumberView | null> {
  const [account] = await db
    .select({ numberId: promoAccounts.phoneNumberId })
    .from(promoAccounts)
    .where(and(eq(promoAccounts.id, accountId), eq(promoAccounts.userId, userId)))
    .limit(1)
  return account?.numberId ? numberView(userId, account.numberId, db) : null
}
