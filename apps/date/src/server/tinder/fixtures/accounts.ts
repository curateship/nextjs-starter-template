import { uuid } from "@/server/auth/security"
import type { CustomShellDb } from "@/server/db"
import type { DatingApp } from "@/lib/dating/options"
import { DEFAULT_DATING_RULES, DEFAULT_DATING_YOU, datingMemberShape, type DatingSettings } from "@/lib/dating/settings"
import type { AppAccount, DatingAccount } from "@/server/dating/accounts"
import { dateAccounts } from "@/server/dating/schema"
import { saveDatingRules, saveDatingYou, saveSpendCap } from "@/server/dating/settings"

/**
 * An app set up for a test, Tinder unless the test says otherwise, on a phone
 * when one is named. Its app's distance and ages count as set unless the
 * test says they are owed, so a pass does not open the app's settings first.
 */
export async function insertAccount(
  db: CustomShellDb,
  values: { userId: string; workspaceId: string; phoneId?: string | null; name?: string; app?: DatingApp; discoveryOwed?: boolean }
) {
  const [account] = await db
    .insert(dateAccounts)
    .values({
      id: uuid(),
      userId: values.userId,
      workspaceId: values.workspaceId,
      phoneId: values.phoneId ?? null,
      name: values.name ?? "Tinder",
      app: values.app ?? "tinder",
      discoveryOwed: values.discoveryOwed ?? false,
    })
    .returning()
  return account as DatingAccount
}

/** What an app runs on when nothing was changed: You, the spend cap and its Rules together. Looking for is filled in, because swiping does not start without it. */
export const TEST_SETTINGS: DatingSettings = { ...datingMemberShape.parse(DEFAULT_DATING_YOU), ...DEFAULT_DATING_RULES, lookingFor: "Someone warm and outdoorsy." }

/** Saves You and the cap for the account's member, and Rules for its app, the way the three settings forms do. */
export async function saveTestSettings(account: AppAccount, change: Partial<DatingSettings>, db: CustomShellDb, now: Date) {
  const values = { ...TEST_SETTINGS, ...change }
  const known = <T extends object>(shape: T) => Object.fromEntries(Object.keys(shape).map((key) => [key, values[key as keyof DatingSettings]])) as T
  await saveDatingYou(account, known(DEFAULT_DATING_YOU), db, now)
  await saveSpendCap(account, values.spendCapDollars, db, now)
  await saveDatingRules(account, known(DEFAULT_DATING_RULES), db, now)
}
