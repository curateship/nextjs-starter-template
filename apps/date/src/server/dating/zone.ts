import { asc, eq } from "drizzle-orm"

import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { datePhones } from "@/server/phone/schema"

import { memberIsOwner, type DatingMember } from "./members"
import { dateAccounts } from "./schema"

/**
 * The clock the member lives by, for what is theirs across every app: the
 * first phone they paired. One person has one calendar day, so two phones
 * never split it. "" while no phone is paired, which every clock here reads
 * as UTC.
 */
export async function memberZone(member: DatingMember, db: CustomShellDb = defaultDb): Promise<string> {
  const [phone] = await db
    .select({ timeZone: datePhones.timeZone })
    .from(dateAccounts)
    .innerJoin(datePhones, eq(datePhones.id, dateAccounts.phoneId))
    .where(memberIsOwner(dateAccounts, member))
    .orderBy(asc(datePhones.createdAt), asc(datePhones.id))
    .limit(1)
  return phone?.timeZone ?? ""
}

/** One app's clock: its own phone's, or the member's while it has none. */
export async function appZone(account: DatingMember & { phoneId: string | null }, db: CustomShellDb = defaultDb): Promise<string> {
  if (!account.phoneId) return memberZone(account, db)
  const [phone] = await db.select({ timeZone: datePhones.timeZone }).from(datePhones).where(eq(datePhones.id, account.phoneId)).limit(1)
  return phone?.timeZone ?? ""
}
