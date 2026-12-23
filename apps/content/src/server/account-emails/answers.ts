import { and, eq, gt, lt } from "drizzle-orm"

import { PAGE_WAITS_MS } from "@/lib/account-emails/mail"
import { decryptSecret, encryptSecret } from "@/server/auth/encryption"
import { uuid } from "@/server/auth/security"
import { Refusal } from "@/server/browser/refusal"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { readBrowserProgram } from "@/server/social/browser-program"

import { promoMailAnswers } from "./schema"

/**
 * How the browser program answers a page that is waiting (task 02, parts 3,
 * 13, 14 and 18). A dashboard can only queue a job, so an opened email, a
 * search or whether something was typed comes back through one row: written
 * encrypted, handed over once and deleted then, or after ten minutes if the
 * page went away. Nothing of a message is kept anywhere else.
 *
 * Until it is answered the row carries what was asked, encrypted too, so the
 * words of a search are never in a job.
 */

const ANSWER_LIFE_MS = 10 * 60_000

/** Refused while the browser program is not running: nothing would answer, and the page would wait five minutes to say so. */
export async function askBrowser(userId: string, asked: Record<string, unknown> = {}, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<string> {
  if (!(await readBrowserProgram(db)).running) throw new Refusal("The browser program is not running, so nothing can be read or typed. The Jobs page says how to start it.")
  const id = uuid()
  await db.insert(promoMailAnswers).values({ id, userId, answerEncrypted: encryptSecret(JSON.stringify(asked)), createdAt: now })
  return id
}

/** What was asked, for the job; null once the page has given up on it. */
export async function whatWasAsked(answerId: string, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<Record<string, unknown> | null> {
  const [row] = await db.select().from(promoMailAnswers).where(and(eq(promoMailAnswers.id, answerId), eq(promoMailAnswers.status, "waiting"), gt(promoMailAnswers.createdAt, new Date(now.getTime() - PAGE_WAITS_MS)))).limit(1)
  return row ? (JSON.parse(decryptSecret(row.answerEncrypted)) as Record<string, unknown>) : null
}

export async function answerPage(answerId: string, answer: unknown, db: CustomShellDb = defaultDb): Promise<void> {
  await db.update(promoMailAnswers).set({ status: "ready", answerEncrypted: encryptSecret(JSON.stringify(answer)) }).where(eq(promoMailAnswers.id, answerId))
}

/** Says why there is no answer, in words for the person waiting. */
export async function refusePage(answerId: string, words: string, db: CustomShellDb = defaultDb): Promise<void> {
  await db
    .update(promoMailAnswers)
    .set({ status: "failed", answerEncrypted: "", error: words.slice(0, 500) })
    .where(and(eq(promoMailAnswers.id, answerId), eq(promoMailAnswers.status, "waiting")))
}

export type PageAnswer = { status: "waiting" } | { status: "ready"; answer: unknown } | { status: "failed"; error: string }

/** The answer, once: a row that has one is deleted as it is handed over. */
export async function takeAnswer(userId: string, answerId: string, db: CustomShellDb = defaultDb): Promise<PageAnswer> {
  const mine = and(eq(promoMailAnswers.id, answerId), eq(promoMailAnswers.userId, userId))
  const [row] = await db.select({ status: promoMailAnswers.status }).from(promoMailAnswers).where(mine).limit(1)
  if (row?.status === "waiting") return { status: "waiting" }
  const [taken] = row ? await db.delete(promoMailAnswers).where(mine).returning() : []
  if (!taken) return { status: "failed", error: "That took too long, so the answer is gone. Try again." }
  if (taken.status === "failed") return { status: "failed", error: taken.error }
  return { status: "ready", answer: JSON.parse(decryptSecret(taken.answerEncrypted)) as unknown }
}

export async function dropOldAnswers(db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  await db.delete(promoMailAnswers).where(lt(promoMailAnswers.createdAt, new Date(now.getTime() - ANSWER_LIFE_MS)))
}
