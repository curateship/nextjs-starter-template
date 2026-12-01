import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { getViralErrorMessage } from "./viral"
import { adoptLooseParts } from "@/server/content-app/projects"
import { ensureSampleContentProject } from "@/server/content-app/sample"
import { adminGet, adminPost } from "@/server/guards"
import {
  addViralKeyword,
  hideViralChannels,
  listViralProjects,
  removeViralKeyword,
  requireOwnedKeyword,
  requireOwnedViralProject,
  unhideViralChannel,
} from "@/server/viral/projects"
import { queueViralSearch } from "@/server/viral/project-search"
import { loadViralProjectScreen } from "@/server/viral/project-view"
import { VIRAL_KEYWORD_MAX, type ViralProjectItem, type ViralProjectScreen } from "@/lib/viral/viral"
import type { ViralProjectKind } from "@/lib/viral/instagram"

/**
 * Research's endpoints: the lists of projects the Vault and the share page
 * pick from, and one IG Research project's screen and keywords
 * (`workspace/docs/ig-research.md`). Admin only. The owner always comes from
 * the session, never from the request.
 */

const id = z.string().min(1).max(36)

// ------------------------------------------------------------ The list ---

const listFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ kind: z.enum(["home", "research"]) }))
  .handler(async ({ data, context }): Promise<{ projects: ViralProjectItem[] }> => {
    // Content's sample, made once, so the first list read has something in it.
    await ensureSampleContentProject(context.user.id)
    // Every Content project has its own row (`workspace/docs/content-app.md`).
    await adoptLooseParts(context.user.id)
    return { projects: await listViralProjects(context.user.id, { archived: false, kind: data.kind }) }
  })

/**
 * Projects to pick from: `home` is every Content project's own row, which
 * the Vault and its pickers use; `research` is IG Research's projects, which
 * the share page puts a pasted reel in.
 */
export function loadViralProjects(input: { kind: ViralProjectKind }) {
  return listFn({ data: input })
}

// --------------------------------------------------------- The screen ----

const screenFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ projectId: id }))
  .handler(async ({ data, context }): Promise<ViralProjectScreen> => loadViralProjectScreen(context.user.id, data.projectId))

/** Everything one research project's screen draws. Never reads Instagram. */
export function loadViralProject(projectId: string) {
  return screenFn({ data: { projectId } })
}

const searchFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ projectId: id, keywordIds: z.array(id).max(20).optional() }))
  .handler(async ({ data, context }) => queueViralSearch(context.user.id, data.projectId, data.keywordIds))

/** Queues a read of every keyword, or the ones named, on the reading accounts. */
export function searchViralProject(projectId: string, keywordIds?: string[]) {
  return searchFn({ data: { projectId, keywordIds } })
}

const addKeywordFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ projectId: id, keyword: z.string().min(1).max(VIRAL_KEYWORD_MAX) }))
  .handler(async ({ data, context }) => {
    const keywordId = await addViralKeyword(context.user.id, data.projectId, data.keyword)
    const project = await requireOwnedViralProject(context.user.id, data.projectId)
    // Adding a keyword reads only that keyword. With no reading account, or
    // none that can read today, the keyword stays and the screen says why.
    if (project.isSample) return { keywordId, searchError: null }
    try {
      await queueViralSearch(context.user.id, data.projectId, [keywordId])
      return { keywordId, searchError: null }
    } catch (error) {
      return { keywordId, searchError: getViralErrorMessage(error) }
    }
  })

export function addViralKeywordFn(projectId: string, keyword: string) {
  return addKeywordFn({ data: { projectId, keyword } })
}

const removeKeywordFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ keywordId: id }))
  .handler(async ({ data, context }) => {
    await removeViralKeyword(context.user.id, data.keywordId)
  })

export function removeViralKeywordFn(keywordId: string) {
  return removeKeywordFn({ data: { keywordId } })
}

const refreshKeywordFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ keywordId: id }))
  .handler(async ({ data, context }) => {
    const keyword = await requireOwnedKeyword(context.user.id, data.keywordId)
    return queueViralSearch(context.user.id, keyword.projectId, [keyword.id])
  })

/** Reads one keyword again on a reading account. */
export function refreshViralKeyword(keywordId: string) {
  return refreshKeywordFn({ data: { keywordId } })
}

// ------------------------------------------------------- Hidden creators ---

const channel = z.object({
  platform: z.enum(["instagram"]),
  channelId: z.string().min(1).max(100),
  channelName: z.string().max(200),
})

const hideFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ projectId: id, channels: z.array(channel).min(1).max(100) }))
  .handler(async ({ data, context }) => {
    await hideViralChannels(context.user.id, data.projectId, data.channels)
  })

export function hideViralChannelsFn(projectId: string, channels: { platform: "instagram"; channelId: string; channelName: string }[]) {
  return hideFn({ data: { projectId, channels } })
}

const unhideFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ projectId: id, channel: channel.omit({ channelName: true }) }))
  .handler(async ({ data, context }) => {
    await unhideViralChannel(context.user.id, data.projectId, data.channel)
  })

export function unhideViralChannelFn(projectId: string, channel: { platform: "instagram"; channelId: string }) {
  return unhideFn({ data: { projectId, channel } })
}
