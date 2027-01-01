import { createHash, randomBytes, timingSafeEqual } from "node:crypto"

import { eq } from "drizzle-orm"

import type { ClaudeKeyStatus } from "@/lib/content-app/claude-key"
import { now } from "@/server/auth/security"
import { contentClaudeKeys } from "@/server/content-app/schema"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { customShellUsers } from "@/server/schema"

/**
 * Claude's key (`workspace/docs/claude-key.md`): made in the ⋮ of Projects, under Claude,
 * one per admin, and carried by the walking-tour skill as
 * `Authorization: Bearer <key>`. Only its hash is kept, so it is shown once
 * and never again. Making a new one ends the old one at once.
 */

/** "cck_" and 32 random bytes, so a key in a log or a paste is easy to recognise. */
const KEY_SHAPE = /^cck_[A-Za-z0-9_-]{43}$/

const hashKey = (key: string) => createHash("sha256").update(key, "utf8").digest("hex")

/** Makes this admin's key, ending any old one, and answers it this once. */
export async function makeClaudeKey(userId: string, db: CustomShellDb = defaultDb): Promise<string> {
  const key = `cck_${randomBytes(32).toString("base64url")}`
  const values = { keyHash: hashKey(key), madeAt: now(), lastUsedAt: null }
  await db
    .insert(contentClaudeKeys)
    .values({ userId, ...values })
    .onConflictDoUpdate({ target: contentClaudeKeys.userId, set: values })
  return key
}

/** When this admin's key was made and last used, or null with no key. */
export async function readClaudeKeyStatus(userId: string, db: CustomShellDb = defaultDb): Promise<ClaudeKeyStatus | null> {
  const [row] = await db
    .select({ madeAt: contentClaudeKeys.madeAt, lastUsedAt: contentClaudeKeys.lastUsedAt })
    .from(contentClaudeKeys)
    .where(eq(contentClaudeKeys.userId, userId))
    .limit(1)
  return row ? { made_at: row.madeAt.toISOString(), last_used_at: row.lastUsedAt?.toISOString() ?? null } : null
}

/** The key stops working at once. */
export async function switchOffClaudeKey(userId: string, db: CustomShellDb = defaultDb): Promise<void> {
  await db.delete(contentClaudeKeys).where(eq(contentClaudeKeys.userId, userId))
}

/**
 * The admin whose key the request carries, or null for no key, a wrong one, a
 * switched-off one, or a key whose admin is no longer an active admin.
 */
export async function findClaudeCaller(request: Request, db: CustomShellDb = defaultDb): Promise<string | null> {
  const header = request.headers.get("authorization") ?? ""
  const key = header.startsWith("Bearer ") ? header.slice(7).trim() : ""
  if (!KEY_SHAPE.test(key)) return null
  const hash = hashKey(key)
  const [found] = await db
    .select({
      userId: contentClaudeKeys.userId,
      keyHash: contentClaudeKeys.keyHash,
      role: customShellUsers.role,
      status: customShellUsers.status,
    })
    .from(contentClaudeKeys)
    .innerJoin(customShellUsers, eq(customShellUsers.id, contentClaudeKeys.userId))
    .where(eq(contentClaudeKeys.keyHash, hash))
    .limit(1)
  if (!found || found.role !== "admin" || found.status !== "active") return null
  // The lookup is by hash; this compare only makes sure nothing about the
  // match can be timed.
  return timingSafeEqual(Buffer.from(found.keyHash), Buffer.from(hash)) ? found.userId : null
}

export async function markClaudeKeyUsed(userId: string, db: CustomShellDb = defaultDb): Promise<void> {
  await db.update(contentClaudeKeys).set({ lastUsedAt: now() }).where(eq(contentClaudeKeys.userId, userId))
}
