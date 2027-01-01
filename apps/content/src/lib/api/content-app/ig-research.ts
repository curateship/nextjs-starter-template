import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { getViralErrorMessage } from "@/lib/api/viral/viral"
import type { IgReading, ResearchList, ResearchSettings } from "@/lib/content-app/ig-research"
import { SIGNED_OUT_POSTS_PER_DAY } from "@/lib/content-app/ig-tracker/ig-tally"
import { IG_POSTS_PER_DAY } from "@/lib/viral/instagram"
import { ANALYSIS_TOPIC_MAX } from "@/lib/viral/analysis"
import { VIRAL_DAY_CHOICES, viralSays } from "@/lib/viral/viral"
import { adminGet, adminPost } from "@/server/guards"
import {
  addIgReader,
  igPostsLeftToday,
  listIgReaders,
  readIgDay,
  removeIgReader,
  saveIgPostsPerDay,
  saveIgTrackerPostsPerDay,
  type IgReaderView,
} from "@/server/content-app/ig-research/readers"
import {
  createResearchProject,
  listResearchProjects,
  pinResearchProject,
  requireResearchProject,
  researchFiledUnder,
  saveResearchSettings,
} from "@/server/content-app/ig-research/projects"
import {
  readSignedOutSettings,
  saveSignedOutPostsPerDay,
  saveSignedOutProxy,
  type SignedOutSettings,
} from "@/server/content-app/ig-tracker/signed-out-way"
import { ensureSampleResearch } from "@/server/content-app/ig-research/sample"
import { adoptLooseParts } from "@/server/content-app/projects"
import { queueViralSearch } from "@/server/viral/project-search"
import { deleteViralProjects } from "@/server/viral/projects"

export type { IgReaderView, SignedOutSettings }

/**
 * IG Research's doors (`workspace/docs/ig-research.md`). Every one is the
 * signed-in admin's own research projects and reading accounts, so a guest
 * sent from the Project app has none of them. Refusals are worded as
 * Research's are (`getViralErrorMessage`).
 */
export const getIgResearchErrorMessage = getViralErrorMessage

const ID = z.string().min(1).max(36)

const listFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }): Promise<ResearchList> => {
    // Every Content project has its own row, so the sample can be filed under the sample project.
    await adoptLooseParts(context.user.id)
    await ensureSampleResearch(context.user.id)
    const [projects, reading] = await Promise.all([listResearchProjects(context.user.id), igPostsLeftToday(context.user.id)])
    return { projects, reading }
  })

/** The research projects, last changed first, and how much the reading accounts may still read today. */
export function loadResearchList() {
  return listFn()
}

const createFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ name: z.string().max(400), keywords: z.string().max(4_000), contentProjectId: ID.nullable() }))
  .handler(async ({ data, context }): Promise<{ id: string; searchError: string | null }> => {
    const { id, keywordIds } = await createResearchProject(context.user.id, data)
    if (!keywordIds.length) return { id, searchError: null }
    // Create searches at once (Tyler, 30 Nov 2026: "One window, searches on Create"). With no reading
    // account the project is still made, and the screen says why nothing was read.
    try {
      await queueViralSearch(context.user.id, id, keywordIds)
      return { id, searchError: null }
    } catch (error) {
      return { id, searchError: getViralErrorMessage(error) }
    }
  })

/** New project: the name, the keywords and the Content project to file it under. */
export function createResearchFn(input: { name: string; keywords: string; contentProjectId: string | null }) {
  return createFn({ data: input })
}

const settingsFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z.object({
      projectId: ID,
      name: z.string().max(400).optional(),
      contentProjectId: ID.nullable().optional(),
      topic: z.string().max(ANALYSIS_TOPIC_MAX).optional(),
      days: z.literal(VIRAL_DAY_CHOICES).optional(),
      minViews: z.number().int().min(0).max(1_000_000_000).optional(),
      minScore: z.number().int().min(0).max(100).optional(),
      spendLimitCents: z.number().int().min(0).max(10_000_000).nullable().optional(),
      paused: z.boolean().optional(),
    })
  )
  .handler(async ({ data, context }) => {
    const { projectId, ...settings } = data
    await saveResearchSettings(context.user.id, projectId, settings)
  })

/** One setting from a research project's ⋮, saved as it changes. */
export function saveResearchFn(projectId: string, settings: ResearchSettings & { days?: (typeof VIRAL_DAY_CHOICES)[number] }) {
  return settingsFn({ data: { projectId, ...settings } })
}

const pinFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ projectId: ID, pinned: z.boolean() }))
  .handler(async ({ data, context }) => pinResearchProject(context.user.id, data.projectId, data.pinned))

/** Pins a research project to the top of the list, or with `pinned` false unpins it. */
export function pinResearchFn(projectId: string, pinned: boolean) {
  return pinFn({ data: { projectId, pinned } })
}

const deleteFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ projectIds: z.array(ID).min(1).max(100) }))
  .handler(async ({ data, context }): Promise<{ deleted: string[] }> => {
    // Only research projects: a Content project's own row is never deleted from here.
    const research: string[] = []
    for (const projectId of data.projectIds) {
      try {
        await requireResearchProject(context.user.id, projectId)
        research.push(projectId)
      } catch {
        // Gone already, or not a research project: nothing to delete.
      }
    }
    if (!research.length) throw viralSays("Those research projects are gone already.")
    return { deleted: await deleteViralProjects(context.user.id, research) }
  })

/** Deletes research projects. Their finds and keywords go; Vault ideas saved from them stay in their project's Vault. */
export function deleteResearchFn(projectIds: string[]) {
  return deleteFn({ data: { projectIds } })
}

const filedFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ contentProjectId: ID }))
  .handler(async ({ data, context }): Promise<string | null> => researchFiledUnder(context.user.id, data.contentProjectId))

/** The research project filed under a Content project, for the old Research address. */
export function findFiledResearch(contentProjectId: string) {
  return filedFn({ data: { contentProjectId } })
}

// ------------------------------------------------- Reading accounts --

const readingFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }): Promise<IgReading> => igPostsLeftToday(context.user.id))

/** How much the reading accounts may still read today, for a research project's line about them. */
export function loadIgReading() {
  return readingFn()
}

const readersFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }): Promise<{ readers: IgReaderView[]; postsPerDay: number; trackerPostsPerDay: number; signedOut: SignedOutSettings }> => {
    const [readers, day, signedOut] = await Promise.all([listIgReaders(context.user.id), readIgDay(context.user.id), readSignedOutSettings(context.user.id)])
    return { readers, ...day, signedOut }
  })

/** The ⋮ of Projects, under Behaviour's Instagram section: the reading accounts, the day's posts, IG Account Tracker's share of them, and its reads with no account. */
export function loadIgReaders() {
  return readersFn()
}

const signedOutProxyFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ proxy: ID }))
  .handler(async ({ data, context }) => {
    try {
      await saveSignedOutProxy(context.user.id, data.proxy)
    } catch (error) {
      throw viralSays(error instanceof Error ? error.message : "That proxy could not be saved.")
    }
  })

/** The proxy IG Account Tracker's reads with no account go out through: a proxy's id, or "none". */
export function saveSignedOutProxyFn(proxy: string) {
  return signedOutProxyFn({ data: { proxy } })
}

const signedOutPostsFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ postsPerDay: z.number().int().min(SIGNED_OUT_POSTS_PER_DAY.min).max(SIGNED_OUT_POSTS_PER_DAY.max) }))
  .handler(async ({ data, context }): Promise<number> => saveSignedOutPostsPerDay(context.user.id, data.postsPerDay))

/** How many posts a day IG Account Tracker reads with no account; 0 switches those reads off. */
export function saveSignedOutPostsPerDayFn(postsPerDay: number) {
  return signedOutPostsFn({ data: { postsPerDay } })
}

const addReaderFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ profileId: ID }))
  .handler(async ({ data, context }) => {
    try {
      await addIgReader(context.user.id, data.profileId)
    } catch (error) {
      throw viralSays(error instanceof Error ? error.message : "That profile could not be added.")
    }
  })

export function addIgReaderFn(profileId: string) {
  return addReaderFn({ data: { profileId } })
}

const removeReaderFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ readerId: ID }))
  .handler(async ({ data, context }) => {
    try {
      await removeIgReader(context.user.id, data.readerId)
    } catch (error) {
      throw viralSays(error instanceof Error ? error.message : "That reading account could not be taken off.")
    }
  })

export function removeIgReaderFn(readerId: string) {
  return removeReaderFn({ data: { readerId } })
}

const postsPerDayFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ postsPerDay: z.number().int().min(IG_POSTS_PER_DAY.min).max(IG_POSTS_PER_DAY.max) }))
  .handler(async ({ data, context }) => saveIgPostsPerDay(context.user.id, data.postsPerDay))

export function saveIgPostsPerDayFn(postsPerDay: number) {
  return postsPerDayFn({ data: { postsPerDay } })
}

const trackerPostsFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ trackerPostsPerDay: z.number().int().min(0).max(IG_POSTS_PER_DAY.max) }))
  .handler(async ({ data, context }) => {
    try {
      return await saveIgTrackerPostsPerDay(context.user.id, data.trackerPostsPerDay)
    } catch (error) {
      throw viralSays(error instanceof Error ? error.message : "The tracker's number could not be saved.")
    }
  })

/** IG Account Tracker's share of each reading account's day (`ig-account-tracker.md`, Part 4). */
export function saveIgTrackerPostsPerDayFn(trackerPostsPerDay: number) {
  return trackerPostsFn({ data: { trackerPostsPerDay } })
}
