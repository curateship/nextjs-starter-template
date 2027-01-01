import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { createErrorMessage } from "../error-message"
import { appSettingSchemas } from "@/lib/pomodoro/app-settings"
import { PERSONALITY_MAX } from "@/lib/pomodoro/simulated-voice"
import { enforceRateLimit } from "@/server/auth/rate-limit"
import { adminGet, adminPost } from "@/server/guards"
import {
  listSimulatedUserIds,
  loadSimulatedStatus,
  removeAllSimulated,
  requestMakeNow,
  type SimulatedStatus,
} from "@/server/pomodoro/simulated-accounts"
import { loadPersonality, previewVoice, savePersonality } from "@/server/pomodoro/simulated-voice"
import { giveMadeUpMembersFiles } from "@/server/pomodoro/simulated-shares"
import {
  listSimulatedLines,
  listSimulatedWatch,
  readTodaySchedule,
  setSimulatedPaused,
  type ScheduleHour,
  type SimulatedLineRow,
  type SimulatedWatchRow,
} from "@/server/pomodoro/simulated-watch"
import { readDashboardRowsPerPage } from "@/server/shell-settings"
import { ADMIN_PAGE_SIZE_MAX, LINE_SORT_COLUMNS, SIMULATED_SORT_COLUMNS, SIMULATED_TABS } from "@/lib/pomodoro/admin-lists"

/**
 * Made-up members in Flowfly's left ⋮, and the mark on the
 * admin lists. Every door is behind `adminGet` or `adminPost`. See
 * `workspace/docs/made-up-members.md`. How many, Hours a day and Pause
 * everything save through the ordinary setting door in `app-settings.ts`.
 */
export type { SimulatedStatus }

export const getSimulatedErrorMessage = createErrorMessage(
  {
    NOT_MADE_UP: "That account is not one of the made-up members.",
    PIXABAY_IMPORTS_OFF: "Add a Pixabay key on the Pixabay tab first.",
    NO_MADE_UP_MEMBERS: "There are no made-up members yet. Make them first.",
    RATE_LIMITED: "That is a lot of Previews in a few minutes. Wait a little and try again.",
  },
  "That did not work. Please try again."
)

const statusFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(() => loadSimulatedStatus())

const makeNowFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .handler(({ context }) => requestMakeNow(context.user.id))

const removeAllFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .handler(({ context }) => removeAllSimulated(context.user.id))

const idsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(() => listSimulatedUserIds())

export const loadSimulatedMembers = () => statusFn()
export const makeSimulatedMembersNow = () => makeNowFn()
export const removeAllSimulatedMembers = () => removeAllFn()
export const loadSimulatedMemberIds = () => idsFn()

/** "Give them files to share": Pixabay links, one per line (task 05, part 9). */
const giveFilesFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ links: z.array(z.string().max(500)).min(1).max(50) }))
  .handler(({ data, context }) =>
    giveMadeUpMembersFiles({ links: data.links, actorUserId: context.user.id })
  )

export const giveMadeUpMembersSharedFiles = (links: string[]) =>
  giveFilesFn({ data: { links } })

/**
 * Preview spends real AI money, so it is held to twenty in ten minutes per
 * admin. Each one writes five lines and sends them nowhere.
 */
const previewFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(appSettingSchemas["simulated.voice"])
  .handler(async ({ data, context }) => {
    await enforceRateLimit(`simulated-preview:${context.user.id}`, { maxAttempts: 20, windowSeconds: 600 })
    return previewVoice(context.user.id, data)
  })

const userIdSchema = z.object({ userId: z.string().trim().min(1).max(36) })

const loadVoiceFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(userIdSchema)
  .handler(({ data }) => loadPersonality(data.userId))

const saveVoiceFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(userIdSchema.extend({ personality: z.string().trim().max(PERSONALITY_MAX) }))
  .handler(({ data, context }) => savePersonality(context.user.id, data.userId, data.personality))

export const previewSimulatedVoice = (voice: z.input<(typeof appSettingSchemas)["simulated.voice"]>) =>
  previewFn({ data: voice })
export const loadSimulatedPersonality = (userId: string) => loadVoiceFn({ data: { userId } })
export const saveSimulatedPersonality = (userId: string, personality: string) =>
  saveVoiceFn({ data: { userId, personality } })

// ---------------------------------------------------------------------------
// Members on the Flowfly dashboard: Made-up members, Made-up schedule and
// Made-up chat lines (live activity task 05)
// ---------------------------------------------------------------------------

export type { ScheduleHour, SimulatedLineRow, SimulatedWatchRow }

const pageFields = {
  direction: z.enum(["asc", "desc"]).default("desc"),
  page: z.number().int().min(1).max(10_000).default(1),
  /** Left out, the site's own number of rows. */
  pageSize: z.number().int().min(5).max(ADMIN_PAGE_SIZE_MAX).optional(),
  /** Only this row, for an open record that isn't on the page showing. */
  id: z.string().trim().min(1).max(64).optional(),
}

const watchQuerySchema = z.object({
  tab: z.enum(SIMULATED_TABS).default("today"),
  search: z.string().trim().max(120).default(""),
  sort: z.enum(SIMULATED_SORT_COLUMNS).default("hours"),
  ...pageFields,
})
export type SimulatedWatchQuery = z.input<typeof watchQuerySchema>

const linesQuerySchema = z.object({ sort: z.enum(LINE_SORT_COLUMNS).default("when"), ...pageFields })

const watchPageFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(watchQuerySchema)
  .handler(async ({ data }) => {
    const pageSize = data.pageSize ?? (await readDashboardRowsPerPage())
    return { list: await listSimulatedWatch({ ...data, pageSize }), pageSize }
  })

const linesPageFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(linesQuerySchema)
  .handler(async ({ data }) => {
    const pageSize = data.pageSize ?? (await readDashboardRowsPerPage())
    return { list: await listSimulatedLines({ ...data, pageSize }), pageSize }
  })

const scheduleFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(() => readTodaySchedule())

const setPausedFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ userIds: z.array(z.string().trim().min(1).max(36)).min(1).max(200), paused: z.boolean() }))
  .handler(({ data, context }) => setSimulatedPaused({ ...data, actorUserId: context.user.id }))

export const loadSimulatedWatchPage = (data: SimulatedWatchQuery) => watchPageFn({ data })
export const loadSimulatedLinesPage = (data: z.input<typeof linesQuerySchema>) => linesPageFn({ data })
export const loadSimulatedSchedule = () => scheduleFn()
export const setSimulatedMembersPaused = (userIds: string[], paused: boolean) =>
  setPausedFn({ data: { userIds, paused } })
