import { isExpired } from "@/lib/browser/proxy-picks"
import { createServerFn } from "@tanstack/react-start"
import type { ProxyGrade } from "@/lib/browser/proxy-quality"
import { z } from "zod"

import { adminGet, adminPost } from "@/server/guards"
import {
  createFolder,
  createLabel,
  createProfile,
  deleteFolder,
  deleteLabel,
  deleteProfiles,
  duplicateProfile,
  labelProfiles,
  listFoldersAndLabels,
  listProfiles,
  moveProfiles,
  ownsProfile,
  requestNewIdentity,
  profileHistory,
  renameFolder,
  renameLabel,
  tagProfiles,
  updateProfile,
  type BulkResult,
  type DeleteResult,
  type FolderView,
  type HistoryEntry,
  type LabelView,
  type ProfileRecord,
} from "@/server/browser/profiles"
import { listProxies } from "@/server/browser/proxies"
import { lastRunStartedAt, liveSessionRow, windowUrl } from "@/server/browser/session"
import { accountsByProfile, hasPendingJob } from "@/server/social/accounts"
import { readBrowserProgram, type BrowserProgramState } from "@/server/social/browser-program"
import {
  dropWaitingOpen,
  lastBackupJob,
  failedByProfile,
  lastFailedProfileJob,
  pendingProfileJobs,
  queueJob,
  type LastBackupJob,
} from "@/server/social/jobs"
import { listBackups, type BackupView } from "@/server/browser/backups"
import type { ProxyKind, ProxyTestResult } from "@/lib/social/options"
import { passReaderWritten } from "@/lib/social/refusal-words"

import { createErrorMessage } from "../error-message"

export type { BackupView, BulkResult, DeleteResult, FolderView, HistoryEntry, LabelView }

/**
 * The Browser profiles dashboard's endpoints. Every one is admin-only and
 * scoped to the signed-in person.
 *
 * Open, close and check never touch a browser. Each writes a job for the
 * browser program, the only program that holds the key to one, and the
 * dashboard follows the rows it writes.
 */

export const getProfileErrorMessage = passReaderWritten(createErrorMessage(
  {
    "does not exist": "That is not there any more. Refresh the list.",
    "already a folder": "There is already a folder with that name.",
    "already a label": "There is already a label with that name.",
    "needs a name": "Give it a name first.",
    "needs a word": "A tag needs a word in it.",
  },
  "Something went wrong with the browser profile. Check your connection and try again."
))

/** A profile row on the dashboard: the record and the accounts signed in inside it. */
export type ProfileRow = ProfileRecord & {
  accounts: Array<{ id: string; platform: string; handle: string; blocked: boolean }>
  /** A close, check or site check is waiting for the browser program. */
  closing: boolean
  checking: boolean
  siteChecking: boolean
  /** Why the newest site check failed, or "" when it did not. */
  siteCheckError: string
  /** A backup or a restore is waiting or running. */
  backingUp: boolean
  /**
   * Its open is waiting for a browser program that has stopped checking in,
   * so nothing is opening it: the row says Waiting, not Opening, and it is
   * not a browser running now.
   */
  waitingForProgram: boolean
}

export type ProfilesPage = {
  profiles: ProfileRow[]
  folders: FolderView[]
  labels: LabelView[]
  /** The proxies a profile can pick from, with their last test, never a password. */
  proxies: Array<{
    id: string
    label: string
    host: string
    port: number
    country: string
    lastTestResult: ProxyTestResult | null
    lastTestedAt: Date | null
    kind: ProxyKind
    grade: ProxyGrade | null
    expired: boolean
  }>
}

const listFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }): Promise<ProfilesPage> => {
    const userId = context.user.id
    const [profiles, groups, proxies, pending, program, siteCheckErrors] = await Promise.all([
      listProfiles(userId),
      listFoldersAndLabels(userId),
      listProxies(userId),
      pendingProfileJobs(userId),
      readBrowserProgram(),
      failedByProfile(userId, "site_check"),
    ])
    const accounts = await accountsByProfile(userId, profiles.map((profile) => profile.id))
    const waiting = (kind: string, id: string) =>
      pending.some((job) => job.kind === kind && job.profileId === id)
    return {
      profiles: profiles.map((profile) => ({
        ...profile,
        // An open written but not yet picked up is already "opening": the
        // person pressed Open, and "stopped" would read as nothing happened.
        browser: profile.browser === "stopped" && waiting("open", profile.id) ? "opening" : profile.browser,
        // By the check-in alone, never by how long it has waited: a slow start is not a stop.
        waitingForProgram: profile.browser === "stopped" && waiting("open", profile.id) && !program.running,
        closing: waiting("close", profile.id),
        checking: waiting("check", profile.id),
        siteChecking: waiting("site_check", profile.id),
        siteCheckError: siteCheckErrors.get(profile.id) ?? "",
        backingUp: waiting("backup", profile.id) || waiting("restore", profile.id),
        accounts: accounts.get(profile.id) ?? [],
      })),
      ...groups,
      proxies: proxies.map((proxy) => ({
        id: proxy.id,
        label: proxy.label,
        host: proxy.host,
        port: proxy.port,
        country: proxy.country,
        lastTestResult: proxy.lastTestResult,
        lastTestedAt: proxy.lastTestedAt,
        kind: proxy.kind,
        grade: proxy.grade,
        expired: isExpired(proxy),
      })),
    }
  })

export function loadProfilesPage() {
  return listFn()
}

const profileInput = z.object({
  name: z.string().trim().min(1, "needs a name").max(120),
  proxyId: z.string().min(1).nullable(),
  notes: z.string().max(4_000).default(""),
  folderId: z.string().min(1).nullable(),
  labelId: z.string().min(1).nullable(),
  tags: z.array(z.string().max(50)).max(20).default([]),
})

export type ProfileFormInput = z.input<typeof profileInput>

const saveFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ id: z.string().min(1).nullable(), profile: profileInput }))
  .handler(async ({ context, data }): Promise<{ id: string }> => {
    if (data.id) {
      await updateProfile(context.user.id, data.id, data.profile)
      return { id: data.id }
    }
    return { id: await createProfile(context.user.id, data.profile) }
  })

export function saveProfile(id: string | null, profile: ProfileFormInput) {
  return saveFn({ data: { id, profile } })
}

const ids = z.array(z.string().min(1)).min(1).max(500)

const deleteFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ ids }))
  .handler(async ({ context, data }): Promise<DeleteResult> => deleteProfiles(context.user.id, data.ids))

export function removeProfiles(profileIds: string[]) {
  return deleteFn({ data: { ids: profileIds } })
}

const duplicateFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ id: z.string().min(1) }))
  .handler(async ({ context, data }): Promise<{ id: string }> => ({
    id: await duplicateProfile(context.user.id, data.id),
  }))

export function copyProfile(id: string) {
  return duplicateFn({ data: { id } })
}

const bulkFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z.discriminatedUnion("action", [
      z.object({ action: z.literal("folder"), ids, folderId: z.string().min(1).nullable() }),
      z.object({ action: z.literal("label"), ids, labelId: z.string().min(1).nullable() }),
      z.object({ action: z.literal("tag"), ids, tag: z.string().trim().min(1, "needs a word").max(50) }),
    ])
  )
  .handler(async ({ context, data }): Promise<BulkResult> => {
    const userId = context.user.id
    if (data.action === "folder") return moveProfiles(userId, data.ids, data.folderId)
    if (data.action === "label") return labelProfiles(userId, data.ids, data.labelId)
    return tagProfiles(userId, data.ids, data.tag)
  })

export type BulkProfileAction =
  | { action: "folder"; ids: string[]; folderId: string | null }
  | { action: "label"; ids: string[]; labelId: string | null }
  | { action: "tag"; ids: string[]; tag: string }

export function changeProfiles(input: BulkProfileAction) {
  return bulkFn({ data: input })
}

const groupFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z.object({
      what: z.enum(["folder", "label"]),
      action: z.enum(["create", "rename", "delete"]),
      id: z.string().min(1).nullable(),
      name: z.string().max(120).default(""),
    })
  )
  .handler(async ({ context, data }): Promise<{ id: string | null }> => {
    const userId = context.user.id
    if (data.action === "create") {
      return { id: data.what === "folder" ? await createFolder(userId, data.name) : await createLabel(userId, data.name) }
    }
    if (!data.id) throw new Error("That does not exist.")
    if (data.action === "rename") {
      await (data.what === "folder" ? renameFolder : renameLabel)(userId, data.id, data.name)
    } else {
      await (data.what === "folder" ? deleteFolder : deleteLabel)(userId, data.id)
    }
    return { id: data.id }
  })

export function changeGroup(input: {
  what: "folder" | "label"
  action: "create" | "rename" | "delete"
  id: string | null
  name?: string
}) {
  return groupFn({ data: input })
}

const historyFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ id: z.string().min(1) }))
  .handler(async ({ context, data }): Promise<HistoryEntry[]> => profileHistory(context.user.id, data.id))

export function loadProfileHistory(id: string) {
  return historyFn({ data: { id } })
}

export type ProfileBrowser = {
  /** Open, opening, or not running, from the session row and the queue. */
  state: "open" | "opening" | "stopped"
  /**
   * The window's address with a name and password already in it, so the
   * stream lets a person straight in. Only for an open browser, and only to
   * the admin who owns it. On the live site it is under Content's own address
   * and its password is a stand-in (`windowUrl` in `session.ts`).
   */
  windowUrl: string | null
  /** True while a close is waiting or running. */
  closing: boolean
  /** True while a check a person asked for is waiting or running. */
  checking: boolean
  /**
   * What an opening browser is waiting for: the live server to finish
   * building the browser image, the browser program to pick the job up, a
   * browser program that has stopped checking in, or the container to come
   * up. Null when not opening.
   */
  waitingFor: "image" | "program" | "program-stopped" | "container" | null
  /** Why the last open failed, when the newest run ended that way. */
  lastError: string
}

/** The profile's browser as its window needs it, from the rows alone. */
const browserFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ id: z.string().min(1) }))
  .handler(async ({ context, data }): Promise<ProfileBrowser> => {
    const userId = context.user.id
    if (!(await ownsProfile(userId, data.id))) throw new Error("That browser profile does not exist.")

    // Read before the session, so a close that ends in between reads as stopped, never as open again.
    const closing = await hasPendingJob(userId, "close", data.id)
    const session = await liveSessionRow(data.id)
    const url = session?.status === "running" ? windowUrl(session) : null
    const pendingOpen = await hasPendingJob(userId, "open", data.id)
    const state = url ? "open" : session || pendingOpen ? "opening" : "stopped"
    return {
      state,
      windowUrl: url,
      closing,
      checking: await hasPendingJob(userId, "check", data.id),
      waitingFor: state !== "opening" ? null : session ? "container" : waitingOn(await readBrowserProgram()),
      lastError:
        state === "stopped"
          ? ((await lastFailedProfileJob(userId, "open", data.id, await lastRunStartedAt(data.id))) ?? "")
          : "",
    }
  })

export function loadProfileBrowser(id: string) {
  return browserFn({ data: { id } })
}

/**
 * What an open with no container yet waits on. The check-in alone says the
 * program has stopped, never how long the open has waited, so a slow start
 * is not read as a stop. A program that stopped is not building anything
 * (`readBrowserProgram`).
 */
function waitingOn(program: BrowserProgramState): "image" | "program" | "program-stopped" {
  if (!program.running) return "program-stopped"
  return program.imageBuildingSince ? "image" : "program"
}

/**
 * Stops waiting for a browser that has no container yet: its open comes off
 * the queue, with a stop waiting behind it. A browser that has a container is
 * left alone, since Stop the browser is what ends that one.
 */
const stopWaitingFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ id: z.string().min(1) }))
  .handler(async ({ context, data }): Promise<void> => {
    const userId = context.user.id
    if (!(await ownsProfile(userId, data.id))) throw new Error("That browser profile does not exist.")
    if (await liveSessionRow(data.id)) return
    await dropWaitingOpen(userId, data.id, (await readBrowserProgram()).running)
  })

export function stopWaitingForBrowser(id: string) {
  return stopWaitingFn({ data: { id } })
}

/**
 * Writes an open, close or check job for the profile. A second press while the
 * same job is already waiting adds nothing.
 */
const jobFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z.object({
      id: z.string().min(1),
      kind: z.enum(["open", "close", "check", "site_check", "backup", "restart"]),
    })
  )
  .handler(async ({ context, data }): Promise<void> => {
    const userId = context.user.id
    if (!(await ownsProfile(userId, data.id))) throw new Error("That browser profile does not exist.")

    // A restart is a close and then an open, in that order in the queue.
    const kinds = data.kind === "restart" ? (["close", "open"] as const) : ([data.kind] as const)
    for (const kind of kinds) {
      if (await hasPendingJob(userId, kind, data.id)) continue
      await queueJob(userId, kind, { profileId: data.id })
    }
  })

export function profileJob(
  id: string,
  kind: "open" | "close" | "check" | "site_check" | "backup" | "restart"
) {
  return jobFn({ data: { id, kind } })
}

/**
 * Opens whoer.net or browserleaks in a new tab of the profile's live browser
 * (Proxy quality, part 22), for a person to read what those pages see. Only
 * an open browser; nothing is started for it.
 */
const openCheckPageFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ id: z.string().min(1), page: z.enum(["whoer", "browserleaks"]) }))
  .handler(async ({ context, data }): Promise<void> => {
    if (!(await ownsProfile(context.user.id, data.id))) throw new Error("That browser profile does not exist.")
    const [{ findLiveSession }, { browserOpenPage }] = await Promise.all([import("@/server/browser/session"), import("@/server/browser/command")])
    const session = await findLiveSession(data.id)
    if (!session) throw new Error("Open the browser first, then open the page in it.")
    const answer = await browserOpenPage(session.target, data.page)
    if (!answer.opened) throw new Error(answer.reason || "The browser did not open the page.")
  })

export function openCheckPage(id: string, page: "whoer" | "browserleaks") {
  return openCheckPageFn({ data: { id, page } })
}

/** Asks for a new identity on the profile's next launch. */
const newIdentityFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ id: z.string().min(1) }))
  .handler(async ({ context, data }): Promise<void> => requestNewIdentity(context.user.id, data.id))

export function askForNewIdentity(id: string) {
  return newIdentityFn({ data: { id } })
}

export type ProfileBackups = {
  backups: BackupView[]
  /** The newest backup or restore: still going, done, or refused and why. */
  last: LastBackupJob | null
}

const backupsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ id: z.string().min(1) }))
  .handler(async ({ context, data }): Promise<ProfileBackups> => {
    const userId = context.user.id
    if (!(await ownsProfile(userId, data.id))) throw new Error("That browser profile does not exist.")
    const [backups, last] = await Promise.all([listBackups(userId, data.id), lastBackupJob(userId, data.id)])
    return { backups, last }
  })

export function loadProfileBackups(id: string) {
  return backupsFn({ data: { id } })
}

/**
 * Writes a restore job. `replace` is the person saying the browser data
 * already on this machine may go; without it a restore over a volume that
 * exists is refused.
 */
const restoreFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ id: z.string().min(1), backupId: z.string().min(1), replace: z.boolean() }))
  .handler(async ({ context, data }): Promise<void> => {
    const userId = context.user.id
    if (!(await ownsProfile(userId, data.id))) throw new Error("That browser profile does not exist.")
    if (await hasPendingJob(userId, "restore", data.id)) return
    await queueJob(userId, "restore", { profileId: data.id, backupId: data.backupId, replace: data.replace })
  })

export function restoreProfileBackup(id: string, backupId: string, replace: boolean) {
  return restoreFn({ data: { id, backupId, replace } })
}
