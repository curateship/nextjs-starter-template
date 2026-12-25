import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { getViralErrorMessage } from "@/lib/api/viral/viral"
import type { ProjectMedian } from "@/lib/content-app/channel-tracker/project-sums"
import { DAILY_TIME } from "@/lib/content-app/channel-tracker/daily-time"
import { NEW_VIDEOS_MOST, type DailyTime, type ProjectReadsState } from "@/lib/content-app/channel-tracker/new-videos"
import { TOP_TO_VAULT, TRACKER_NETWORKS, type IgFormats, type IgPostRead, type IgTallyListRow, type IgTallyView, type TrackerNetwork } from "@/lib/content-app/ig-tracker/ig-tally"
import { VIRAL_PROJECT_NOTES_MAX, type ViralVideo } from "@/lib/viral/viral"
import { adminGet, adminPost } from "@/server/guards"
import {
  getNewPostsOfProject,
  listNewPosts,
  newPostsState,
  newPostTimes,
  setDailyNewPosts,
  type NewPost,
  type NewPostsPage,
} from "@/server/content-app/ig-tracker/new-posts"
import { findIgFormats, igPostAsVideo, loadFormatsPrice, saveIgFormat, saveIgTopToVault } from "@/server/content-app/ig-tracker/ideas"
import {
  deleteIgTallies,
  listIgTallies,
  loadIgPostReads,
  loadIgTally,
  ownedIgPost,
  pinIgPost,
  pinIgTally,
  projectIgMedianViews,
  runIgTallyAgain,
  saveIgTally,
  setIgDailyCheck,
  setIgTallyNotes,
  setIgTallyProject,
  startIgTallies,
  trackIgAccount,
} from "@/server/content-app/ig-tracker/tallies"
import { loadVideoComments, queueVideoComments, type ViralComments } from "@/server/viral/comments"

export type { NewPost, NewPostsPage }

/**
 * IG Account Tracker's doors (`workspace/docs/ig-account-tracker.md`). Each
 * one is the signed-in admin's own tallies, so a guest sent from the Project
 * app has none of them. Refusals are worded as IG Research's are. TikTok
 * Account Tracker uses the same doors, its list and Tally an account naming
 * the network (`workspace/docs/tiktok-account-tracker.md`).
 */
export const getIgTrackerErrorMessage = getViralErrorMessage

const ID = z.string().min(1).max(36)
const CODE = z.string().regex(/^[A-Za-z0-9_-]{5,20}$/)
const NETWORK = z.enum(TRACKER_NETWORKS)

const listFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ network: NETWORK }))
  .handler(async ({ context, data }): Promise<IgTallyListRow[]> => listIgTallies(context.user.id, undefined, data.network))

/** The network's saved tallies, newest run first. */
export function loadIgTallies(network: TrackerNetwork) {
  return listFn({ data: { network } })
}

const mediansFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ network: NETWORK }))
  .handler(async ({ context, data }): Promise<ProjectMedian[]> => projectIgMedianViews(context.user.id, undefined, data.network))

/** Each project's median views a reel (a video on TikTok), for the Projects table. */
export function loadIgProjectMedians(network: TrackerNetwork) {
  return mediansFn({ data: { network } })
}

const loadFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ id: ID }))
  .handler(async ({ context, data }): Promise<IgTallyView> => loadIgTally(context.user.id, data.id))

/** One tally, saved or not, with every post read and every run. */
export function loadIgTallyView(id: string) {
  return loadFn({ data: { id } })
}

const startFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ text: z.string().min(1).max(4_000), projectId: ID.nullable(), network: NETWORK }))
  .handler(async ({ context, data }) => startIgTallies(context.user.id, data))

/** Tally an account, or several: one opens, several wait their turn on the list. */
export function tallyIgAccounts(text: string, projectId: string | null, network: TrackerNetwork) {
  return startFn({ data: { text, projectId, network } })
}

const trackFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ handle: z.string().min(1).max(40), projectId: ID.nullable() }))
  .handler(async ({ context, data }) => trackIgAccount(context.user.id, data))

/** Track this account, from IG Research (Part 11): its saved tally, or a new one filed under the project given. */
export function trackIgAccountFn(handle: string, projectId: string | null) {
  return trackFn({ data: { handle, projectId } })
}

const saveFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ id: ID }))
  .handler(async ({ context, data }) => saveIgTally(context.user.id, data.id))

export function keepIgTally(id: string) {
  return saveFn({ data: { id } })
}

const projectFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ id: ID, projectId: ID.nullable() }))
  .handler(async ({ context, data }) => setIgTallyProject(context.user.id, data.id, data.projectId))

export function fileIgTally(id: string, projectId: string | null) {
  return projectFn({ data: { id, projectId } })
}

const pinFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ id: ID, pinned: z.boolean() }))
  .handler(async ({ context, data }) => pinIgTally(context.user.id, data.id, data.pinned))

/** Pins an account to the top of the list, or with `pinned` false unpins it. */
export function pinSavedIgTally(id: string, pinned: boolean) {
  return pinFn({ data: { id, pinned } })
}

const pinPostFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ id: ID, code: CODE, pinned: z.boolean() }))
  .handler(async ({ context, data }) => pinIgPost(context.user.id, data.id, data.code, data.pinned))

/** Pins one of an account's posts to the top of its list, or unpins it. */
export function pinPost(id: string, code: string, pinned: boolean) {
  return pinPostFn({ data: { id, code, pinned } })
}

const notesFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ id: ID, notes: z.string().max(VIRAL_PROJECT_NOTES_MAX) }))
  .handler(async ({ context, data }) => setIgTallyNotes(context.user.id, data.id, data.notes))

/** The notes typed about an account, the editor's document as JSON text. */
export function saveIgTallyNotes(id: string, notes: string) {
  return notesFn({ data: { id, notes } })
}

const dailyFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ id: ID, on: z.boolean() }))
  .handler(async ({ context, data }) => setIgDailyCheck(context.user.id, data.id, data.on))

/** The Daily check switch (Part 16). */
export function setIgDailyCheckFn(id: string, on: boolean) {
  return dailyFn({ data: { id, on } })
}

const againFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ id: ID }))
  .handler(async ({ context, data }) => runIgTallyAgain(context.user.id, data.id))

export function runIgAgain(id: string) {
  return againFn({ data: { id } })
}

const deleteFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ ids: z.array(ID).min(1).max(200) }))
  .handler(async ({ context, data }) => deleteIgTallies(context.user.id, data.ids))

export function removeIgTallies(ids: string[]) {
  return deleteFn({ data: { ids } })
}

const PROJECT = z.object({ network: NETWORK, projectId: ID.nullable() })

const newStateFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(PROJECT)
  .handler(async ({ context, data }): Promise<ProjectReadsState> => newPostsState(context.user.id, data.network, data.projectId))

/** How many of the project's accounts are still being read, and its time each day. */
export function loadNewPostsState(network: TrackerNetwork, projectId: string | null) {
  return newStateFn({ data: { network, projectId } })
}

const newListFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(PROJECT.extend({ q: z.string().max(200), limit: z.number().int().min(1).max(NEW_VIDEOS_MOST) }))
  .handler(async ({ context, data }): Promise<NewPostsPage> => listNewPosts(context.user.id, data.network, data.projectId, data))

/** The newest posts of every account in the project, as many as asked for. */
export function loadNewPosts(network: TrackerNetwork, projectId: string | null, page: { q: string; limit: number }) {
  return newListFn({ data: { network, projectId, ...page } })
}

const newNowFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(PROJECT)
  .handler(async ({ context, data }): Promise<ProjectReadsState> => getNewPostsOfProject(context.user.id, data.network, data.projectId))

/** Asks for the new posts of every account in the project. They are read in the background. */
export function getAllNewPosts(network: TrackerNetwork, projectId: string | null) {
  return newNowFn({ data: { network, projectId } })
}

const newDailyFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(PROJECT.extend({ daily: DAILY_TIME.nullable() }))
  .handler(async ({ context, data }): Promise<ProjectReadsState> => setDailyNewPosts(context.user.id, data.network, data.projectId, data.daily))

/** The time each day the project's accounts get their new posts, or null for none. */
export function saveDailyNewPosts(network: TrackerNetwork, projectId: string | null, daily: DailyTime | null) {
  return newDailyFn({ data: { network, projectId, daily } })
}

const postRef = z.object({ tallyId: ID, code: CODE })

const timesFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(postRef)
  .handler(async ({ context, data }): Promise<number | null> => newPostTimes(context.user.id, data.tallyId, data.code))

/** A post against its account's usual, for the New posts tab, which does not hold the account's other posts. */
export function loadIgPostTimes(tallyId: string, code: string) {
  return timesFn({ data: { tallyId, code } })
}

const readsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(postRef)
  .handler(async ({ context, data }): Promise<IgPostRead[]> => loadIgPostReads(context.user.id, data.tallyId, data.code))

/** A post's numbers at each run that read it (Part 22). */
export function loadIgPostReadsFn(tallyId: string, code: string) {
  return readsFn({ data: { tallyId, code } })
}

const videoFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(postRef)
  .handler(async ({ context, data }): Promise<ViralVideo | null> => igPostAsVideo(context.user.id, data.tallyId, data.code))

/** A tracked reel or carousel drawn as a find, for Analyse with AI, Make a draft and Save to vault; null for a photo. */
export function loadIgPostVideoFn(tallyId: string, code: string) {
  return videoFn({ data: { tallyId, code } })
}

const commentsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(postRef)
  .handler(async ({ context, data }): Promise<ViralComments> => {
    const { tally } = await ownedIgPost(context.user.id, data.tallyId, data.code)
    return loadVideoComments(context.user.id, { platform: "instagram", platformVideoId: data.code, sample: tally.isSample })
  })

/** A tracked post's top comments as last read, or that they are not read yet (Part 29). */
export function loadIgPostCommentsFn(tallyId: string, code: string) {
  return commentsFn({ data: { tallyId, code } })
}

const readCommentsFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(postRef)
  .handler(async ({ context, data }): Promise<ViralComments> => {
    const { tally } = await ownedIgPost(context.user.id, data.tallyId, data.code)
    // One post of the tracker's share of the day, not IG Research's.
    return queueVideoComments(context.user.id, "", { platform: "instagram", platformVideoId: data.code, sample: tally.isSample }, undefined, "tracker")
  })

/** Read comments, pressed (Part 29). */
export function readIgPostCommentsFn(tallyId: string, code: string) {
  return readCommentsFn({ data: { tallyId, code } })
}

const priceFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async () => loadFormatsPrice())

/** What Find formats costs, with the writer's name, for the price on its button. */
export function loadIgFormatsPriceFn() {
  return priceFn()
}

const formatsFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ tallyId: ID }))
  .handler(async ({ context, data }): Promise<IgFormats> => findIgFormats(context.user.id, data.tallyId))

/** Formats it repeats (Part 30). */
export function findIgFormatsFn(tallyId: string) {
  return formatsFn({ data: { tallyId } })
}

const saveFormatFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ tallyId: ID, index: z.number().int().min(0).max(20) }))
  .handler(async ({ context, data }) => {
    await saveIgFormat(context.user.id, data.tallyId, data.index)
  })

/** Save to Formats: one found format to the Viral row's Formats. */
export function saveIgFormatFn(tallyId: string, index: number) {
  return saveFormatFn({ data: { tallyId, index } })
}

const topFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ tallyId: ID, projectId: ID, codes: z.array(CODE).min(1).max(TOP_TO_VAULT) }))
  .handler(async ({ context, data }) => saveIgTopToVault(context.user.id, data))

/** Save the top 5 to Vault (Part 31). */
export function saveIgTopToVaultFn(tallyId: string, projectId: string, codes: string[]) {
  return topFn({ data: { tallyId, projectId, codes } })
}
