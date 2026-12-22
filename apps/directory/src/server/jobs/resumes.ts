import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto"

import { eq, sql } from "drizzle-orm"

import { decryptSecret, encryptSecret } from "@/server/auth/encryption"
import { uuid } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { jobFilesToDelete } from "@/server/jobs/schema"
import { getStorageConfig } from "@/server/media/storage-settings"
import { deleteFromR2, getFromR2, uploadToR2 } from "@/server/media/storage"

/**
 * Keeping an applicant's résumé private (task jobs/01, Part 10).
 *
 * The site's storage has a public address: anybody with a file's path can
 * open it, and a cache may keep it for a year. So the file is locked before
 * it leaves this server. What lies in storage is bytes nobody can read, and
 * only the guarded route in `src/routes/api/v1/jobs/resumes/` opens them.
 *
 * Each file has a key of its own, made at random and kept at the front of the
 * file locked with the server's own secret, the way every saved API key is
 * (`server/auth/encryption.ts`). Losing that secret makes every résumé
 * unreadable, which is the right way for this to fail.
 */

const MARK = Buffer.from("SITE-RESUME-1\n")
const IV_BYTES = 12
const TAG_BYTES = 16

export function lockFile(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  const key = randomBytes(32)
  const iv = randomBytes(IV_BYTES)
  const cipher = createCipheriv("aes-256-gcm", key, iv)
  const locked = Buffer.concat([cipher.update(bytes), cipher.final()])
  const lockedKey = Buffer.from(`${encryptSecret(key.toString("base64"))}\n`, "ascii")
  return new Uint8Array(Buffer.concat([MARK, lockedKey, iv, cipher.getAuthTag(), locked]))
}

export function unlockFile(stored: Uint8Array): Uint8Array<ArrayBuffer> {
  const file = Buffer.from(stored)
  const keyEnd = file.indexOf(0x0a, MARK.length)
  if (!file.subarray(0, MARK.length).equals(MARK) || keyEnd < 0) throw new Error("RESUME_UNREADABLE")
  const key = Buffer.from(decryptSecret(file.subarray(MARK.length, keyEnd).toString("ascii")), "base64")
  const ivStart = keyEnd + 1
  const tagStart = ivStart + IV_BYTES
  const bodyStart = tagStart + TAG_BYTES
  const decipher = createDecipheriv("aes-256-gcm", key, file.subarray(ivStart, tagStart))
  decipher.setAuthTag(file.subarray(tagStart, bodyStart))
  try {
    return new Uint8Array(Buffer.concat([decipher.update(file.subarray(bodyStart)), decipher.final()]))
  } catch {
    // A changed byte: the lock no longer matches, so nothing safe can be handed over.
    throw new Error("RESUME_UNREADABLE")
  }
}

/** Whether the site's storage is set up, which is all deleting a file needs. */
export async function resumeStorageSet(database: CustomShellDb = db): Promise<boolean> {
  const config = await getStorageConfig(database)
  return [config.accountId, config.accessKeyId, config.secretAccessKey, config.bucketName].every((field) => field.value)
}

/** Whether this server can keep a résumé at all: storage set up, and the secret the lock needs. */
export async function resumesTaken(database: CustomShellDb = db): Promise<boolean> {
  return Boolean(process.env.CUSTOM_SHELL_SECRET_ENCRYPTION_KEY) && (await resumeStorageSet(database))
}

/** Locks a file and puts it in storage. Its path says nothing about the person or the job. */
export async function storeResume(workspaceId: string, bytes: Uint8Array): Promise<string> {
  const path = `job-files/${workspaceId}/${uuid()}`
  await uploadToR2(path, lockFile(bytes), "application/octet-stream")
  return path
}

export async function openResume(path: string): Promise<Uint8Array<ArrayBuffer>> {
  const object = await getFromR2(path)
  const body = object.Body as { transformToByteArray?: () => Promise<Uint8Array> } | undefined
  if (!body?.transformToByteArray) throw new Error("RESUME_UNREADABLE")
  return unlockFile(await body.transformToByteArray())
}

/** Files deleted in one pass. More than this waits for the next one, a minute later. */
const FILES_PER_PASS = 50
/** After this many failures the row stays as a record and is no longer tried. */
const MAX_TRIES = 200

/**
 * Deletes the résumés whose application is gone. A database trigger puts them
 * in the queue, so a deleted application, job, listing or site all end here.
 * One that storage would not delete stays queued for the next pass.
 */
export async function deleteQueuedResumes(
  database: CustomShellDb = db,
  remove: (path: string) => Promise<void> = deleteFromR2
): Promise<number> {
  const rows = await database
    .select({ path: jobFilesToDelete.path })
    .from(jobFilesToDelete)
    .where(sql`${jobFilesToDelete.tries} < ${MAX_TRIES}`)
    .orderBy(jobFilesToDelete.tries, jobFilesToDelete.queuedAt)
    .limit(FILES_PER_PASS)
  let gone = 0
  for (const { path } of rows) {
    try {
      await remove(path)
      await database.delete(jobFilesToDelete).where(eq(jobFilesToDelete.path, path))
      gone += 1
    } catch (error) {
      await database
        .update(jobFilesToDelete)
        .set({ tries: sql`${jobFilesToDelete.tries} + 1` })
        .where(eq(jobFilesToDelete.path, path))
      console.warn(`[directory jobs] a résumé could not be deleted from storage yet: ${String(error)}`)
    }
  }
  return gone
}

/** Queues a file whose application was never saved. */
export async function queueResumeDelete(path: string, database: CustomShellDb = db): Promise<void> {
  await database.insert(jobFilesToDelete).values({ path }).onConflictDoNothing()
}
