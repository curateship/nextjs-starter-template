import { COMMENTS_READ } from "@/lib/viral/instagram"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import type { IgReader } from "@/server/viral/project-search"
import { keepVideoComments } from "@/server/viral/comments"

import { igComments } from "./calls"
import { spendIgPosts, type IgPool } from "./readers"

/**
 * Reads one post's 20 most-liked comments on a reading account and keeps them
 * for a day (Part 14). Asked for from IG Account Tracker, it counts against
 * the tracker's share of the day (`ig-account-tracker.md`).
 */
export async function runIgComments(
  _userId: string,
  _projectId: string,
  code: string,
  reading: IgReader,
  db: CustomShellDb = defaultDb,
  pool: IgPool = "research"
): Promise<void> {
  if (!/^[A-Za-z0-9_-]{5,20}$/.test(code)) throw new Error("That is not an Instagram post's code.")
  const answer = await igComments(reading.target, { code, max: COMMENTS_READ })
  await spendIgPosts(reading.reader.id, answer, db, new Date(), pool)
  await keepVideoComments(code, answer, db)
}
