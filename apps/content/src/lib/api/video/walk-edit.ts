import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { walkEditSettingsSchema, type WalkEditSettings } from "@/lib/video/walk-edit-settings"
import { adminGet, adminPost } from "@/server/guards"
import type { WalkScanState } from "@/server/video/walk-scan"

export type { WalkScanState }

/**
 * The walk editing settings (`workspace/docs/smooth-cuts.md`,
 * `workspace/docs/review-list.md`): read by the editor and the export, and
 * saved in the ⋮ of Projects, under Walk editing.
 */

const loadSettingsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(() => import("@/server/video/walk-edit-settings").then((m) => m.getWalkEditSettings()))

export function loadWalkEditSettings(): Promise<WalkEditSettings> {
  return loadSettingsFn()
}

const saveSettingsFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(walkEditSettingsSchema)
  .handler(({ data }) => import("@/server/video/walk-edit-settings").then((m) => m.saveWalkEditSettings(data)))

export function saveWalkEditSettingsNow(settings: WalkEditSettings) {
  return saveSettingsFn({ data: settings })
}

const mediaIdsSchema = z.object({ mediaIds: z.array(z.string().min(1).max(36)).max(200) })

const readScansFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(mediaIdsSchema)
  .handler(({ data, context }) =>
    import("@/server/video/walk-scan").then((m) => m.readOwnedScans(context.user.id, [...new Set(data.mediaIds)]))
  )

/** Where the Review list's scan of each of these files stands, with its numbers once made. */
export function readWalkScans(mediaIds: string[]): Promise<Record<string, WalkScanState>> {
  return readScansFn({ data: { mediaIds } })
}

const requestScansFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(mediaIdsSchema.extend({ retry: z.boolean().optional(), music: z.boolean().optional(), wind: z.boolean().optional() }))
  .handler(async ({ data, context }) => {
    // Loaded here, never at the top: the worker's ffmpeg code must not reach the browser's bundle.
    const [{ requestOwnedScans }, { kickVideoMediaWorker }] = await Promise.all([
      import("@/server/video/walk-scan"),
      import("@/server/video/media-workers"),
    ])
    await requestOwnedScans(context.user.id, [...new Set(data.mediaIds)], { retry: data.retry, music: data.music, wind: data.wind })
    kickVideoMediaWorker()
  })

/**
 * Scan in the Review list: queues these files' scans, with `retry` the failed
 * ones again, with `music` the ones made before the Music finder, and with
 * `wind` the ones made before the Windy finder.
 */
export function requestWalkScans(mediaIds: string[], { retry = false, music = false, wind = false } = {}) {
  return requestScansFn({ data: { mediaIds, retry, music, wind } })
}
