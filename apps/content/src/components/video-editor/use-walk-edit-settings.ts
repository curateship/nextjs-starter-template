import * as React from "react"

import { loadWalkEditSettings, saveWalkEditSettingsNow } from "@/lib/api/video/walk-edit"
import { DEFAULT_WALK_EDIT_SETTINGS, type FinderId, type FinderLevel, type WalkEditSettings } from "@/lib/video/walk-edit-settings"

/**
 * The walk editing settings (their cards in the ⋮ of Projects, under Walk editing), read from
 * the server once per page and held, so the editor and the setting in the ⋮
 * agree and a change on either shows on the other at once. The starting
 * settings stand in until the read lands, or when it fails.
 */

let held: WalkEditSettings | null = null
let reading: Promise<WalkEditSettings> | null = null
const listeners = new Set<() => void>()

export function heldWalkEditSettings() {
  return held
}

export function holdWalkEditSettings(settings: WalkEditSettings) {
  held = settings
  listeners.forEach((listener) => listener())
}

/**
 * Sets one finder's level from the editor, for every video, and shows it at
 * once. It starts from the settings read from the server, never the starting
 * ones, so nothing else saved is lost. A refused save puts it back.
 */
export async function saveFinderLevel(kind: FinderId, level: FinderLevel) {
  const before = await readWalkEditSettingsOnce()
  const next = { ...before, finders: { ...before.finders, [kind]: { ...before.finders[kind], level } } }
  holdWalkEditSettings(next)
  try {
    await saveWalkEditSettingsNow(next)
  } catch (error) {
    if (held === next) holdWalkEditSettings(before)
    throw error
  }
}

/** Reads the settings once per page; later calls share the first read. */
export function readWalkEditSettingsOnce(): Promise<WalkEditSettings> {
  if (held) return Promise.resolve(held)
  reading ??= loadWalkEditSettings()
    .then((settings) => {
      if (!held) holdWalkEditSettings(settings)
      return held ?? settings
    })
    .catch((error: unknown) => {
      reading = null
      throw error
    })
  return reading
}

export function useWalkEditSettings(): WalkEditSettings {
  const [settings, setSettings] = React.useState<WalkEditSettings>(held ?? DEFAULT_WALK_EDIT_SETTINGS)
  React.useEffect(() => {
    const listener = () => setSettings(held ?? DEFAULT_WALK_EDIT_SETTINGS)
    listeners.add(listener)
    if (held) listener()
    else readWalkEditSettingsOnce().catch(() => undefined)
    return () => {
      listeners.delete(listener)
    }
  }, [])
  return settings
}
