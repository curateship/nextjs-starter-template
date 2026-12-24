import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { getViralErrorMessage } from "@/lib/api/viral/viral"
import type { ProjectMedian } from "@/lib/content-app/channel-tracker/project-sums"
import { TALLY_RATINGS, type TallyRatingMode } from "@/lib/content-app/channel-tracker/tally"
import {
  deleteTallies,
  listTallies,
  loadTally,
  pinTally,
  pinTallyVideo,
  projectMedianViews,
  runTallyAgain,
  saveTally,
  setTallyMoney,
  setTallyNotes,
  setTallyProject,
  startTally,
  type TallyListRow,
  type TallyRun,
  type TallyView,
} from "@/server/content-app/channel-tracker/tallies"
import {
  getNewVideosOfProject,
  listNewVideos,
  newVideosState,
  setDailyNewVideos,
  type NewVideo,
  type NewVideosPage,
  type NewVideosState,
} from "@/server/content-app/channel-tracker/new-videos"
import { NEW_VIDEOS_MOST } from "@/lib/content-app/channel-tracker/new-videos"
import { VIRAL_PROJECT_NOTES_MAX } from "@/lib/viral/viral"
import { adminGet, adminPost } from "@/server/guards"
import { getTallyRatingMode, saveTallyRatingMode } from "@/server/viral/settings"

export type { NewVideo, NewVideosPage, NewVideosState, TallyListRow, TallyRun, TallyView }

/**
 * YT Channel Tracker's doors (`workspace/docs/tools.md`). Each one is the
 * signed-in admin's own tallies, so a guest sent from the Project app has
 * none of them. Refusals are worded as Research's are, YouTube's own reason
 * included (`getViralErrorMessage`).
 */
export const getTrackerErrorMessage = getViralErrorMessage

const ID = z.string().min(1).max(36)
const CPM = z.number().min(0).max(1_000).nullable()

const listFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }): Promise<TallyListRow[]> => listTallies(context.user.id))

/** The saved tallies, newest run first. */
export function loadTallies() {
  return listFn()
}

const mediansFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }): Promise<ProjectMedian[]> => projectMedianViews(context.user.id))

/** Each project's median views a video, for the Projects table. */
export function loadProjectMedians() {
  return mediansFn()
}

const loadFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ id: ID }))
  .handler(async ({ context, data }): Promise<TallyView> => loadTally(context.user.id, data.id))

/** One tally, saved or not, with every video and every run. */
export function loadTallyView(id: string) {
  return loadFn({ data: { id } })
}

const startFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ text: z.string().min(1).max(300), projectId: ID.nullable() }))
  .handler(async ({ context, data }) => startTally(context.user.id, data))

/** Tally a channel: reads it from YouTube and answers the tally's id. */
export function tallyChannel(text: string, projectId: string | null) {
  return startFn({ data: { text, projectId } })
}

const saveFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ id: ID }))
  .handler(async ({ context, data }) => saveTally(context.user.id, data.id))

export function keepTally(id: string) {
  return saveFn({ data: { id } })
}

const moneyFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ id: ID, longCpm: CPM, shortsCpm: CPM, watchedOutOf100: z.number().int().min(1).max(100) }))
  .handler(async ({ context, data }) => {
    const { id, ...money } = data
    await setTallyMoney(context.user.id, id, money)
  })

export function saveTallyMoney(id: string, money: { longCpm: number | null; shortsCpm: number | null; watchedOutOf100: number }) {
  return moneyFn({ data: { id, ...money } })
}

const projectFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ id: ID, projectId: ID.nullable() }))
  .handler(async ({ context, data }) => setTallyProject(context.user.id, data.id, data.projectId))

export function fileTally(id: string, projectId: string | null) {
  return projectFn({ data: { id, projectId } })
}

const pinFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ id: ID, pinned: z.boolean() }))
  .handler(async ({ context, data }) => pinTally(context.user.id, data.id, data.pinned))

/** Pins a channel to the top of the list, or with `pinned` false unpins it. */
export function pinSavedTally(id: string, pinned: boolean) {
  return pinFn({ data: { id, pinned } })
}

const pinVideoFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ id: ID, videoId: z.string().min(1).max(20), pinned: z.boolean() }))
  .handler(async ({ context, data }) => pinTallyVideo(context.user.id, data.id, data.videoId, data.pinned))

/** Pins one of a channel's videos to the top of its list, or unpins it. */
export function pinVideo(id: string, videoId: string, pinned: boolean) {
  return pinVideoFn({ data: { id, videoId, pinned } })
}

const notesFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ id: ID, notes: z.string().max(VIRAL_PROJECT_NOTES_MAX) }))
  .handler(async ({ context, data }) => setTallyNotes(context.user.id, data.id, data.notes))

/** The notes typed about a channel, the editor's document as JSON text. */
export function saveTallyNotes(id: string, notes: string) {
  return notesFn({ data: { id, notes } })
}

const againFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ id: ID, newOnly: z.boolean() }))
  .handler(async ({ context, data }) => runTallyAgain(context.user.id, data.id, { newOnly: data.newOnly }))

/** Run again: the channel's new videos only (`newOnly`), or every video read again. */
export function runAgain(id: string, { newOnly }: { newOnly: boolean }) {
  return againFn({ data: { id, newOnly } })
}

/** A project's channels, or with null the ones filed under none. */
const PROJECT = z.object({ projectId: ID.nullable() })

const newStateFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(PROJECT)
  .handler(async ({ context, data }): Promise<NewVideosState> => newVideosState(context.user.id, data.projectId))

/** How many of the project's channels are still being read, and its time each day. */
export function loadNewVideosState(projectId: string | null) {
  return newStateFn({ data: { projectId } })
}

const newListFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(PROJECT.extend({ q: z.string().max(200), limit: z.number().int().min(1).max(NEW_VIDEOS_MOST) }))
  .handler(async ({ context, data }): Promise<NewVideosPage> => listNewVideos(context.user.id, data.projectId, data))

/** The newest videos of every channel in the project, as many as asked for. */
export function loadNewVideos(projectId: string | null, page: { q: string; limit: number }) {
  return newListFn({ data: { projectId, ...page } })
}

const newNowFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(PROJECT)
  .handler(async ({ context, data }): Promise<NewVideosState> => getNewVideosOfProject(context.user.id, data.projectId))

/** Asks for the new videos of every channel in the project. They are read in the background. */
export function getAllNewVideos(projectId: string | null) {
  return newNowFn({ data: { projectId } })
}

const dailyFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(PROJECT.extend({ daily: z.object({ minuteOfDay: z.number().int().min(0).max(1439), timeZone: z.string().min(1).max(64) }).nullable() }))
  .handler(async ({ context, data }): Promise<NewVideosState> => setDailyNewVideos(context.user.id, data.projectId, data.daily))

/** The time each day the project's channels get their new videos, or null for none. */
export function saveDailyNewVideos(projectId: string | null, daily: { minuteOfDay: number; timeZone: string } | null) {
  return dailyFn({ data: { projectId, daily } })
}

const deleteFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ ids: z.array(ID).min(1).max(200) }))
  .handler(async ({ context, data }) => deleteTallies(context.user.id, data.ids))

export function removeTallies(ids: string[]) {
  return deleteFn({ data: { ids } })
}

const ratingFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async (): Promise<TallyRatingMode> => getTallyRatingMode())

/** What the Rating column measures (Settings → YouTube): views for the effort, or views only. */
export function loadTallyRatingMode() {
  return ratingFn()
}

const saveRatingFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ mode: z.enum(TALLY_RATINGS) }))
  .handler(async ({ data }) => saveTallyRatingMode(data.mode))

export function saveTallyRating(mode: TallyRatingMode) {
  return saveRatingFn({ data: { mode } })
}
