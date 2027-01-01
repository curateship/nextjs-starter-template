import { APP_SETTINGS, settingPlace, settingWords, type AppSetting } from "@/lib/content-app/app-settings"

/**
 * Finds the setting a message names, so the screen can draw the name as a
 * link to it (`src/components/content-app/settings-words.tsx`).
 *
 * Content's own settings are in the left ⋮ of Projects and Anti Detect. Until
 * 1 Jan 2027 they were on the Settings page, and errors kept from before then
 * still say "Settings → Behaviour", so those words link to the same place.
 */

export type SettingsMention = {
  /** The words before the setting's name. */
  before: string
  /** The name as written, "Settings → AI". */
  name: string
  /** One of Content's own settings, or "ai" for the shell's AI keys on the Settings page. */
  setting: AppSetting | "ai"
  /** The words after it. */
  after: string
}

/** The longer names first, so "Settings → AI video" is not read as "Settings → AI". */
const NAMES: ReadonlyArray<readonly [name: string, setting: AppSetting | "ai"]> = [
  ...APP_SETTINGS.flatMap((setting) => [[settingWords(setting), setting] as const, [`Settings → ${settingPlace(setting).name}`, setting] as const]),
  ["Settings → AI", "ai"] as const,
].sort(([a], [b]) => b.length - a.length)

/** The first setting the words name, or null when they name none. */
export function settingsMention(words: string): SettingsMention | null {
  for (const [name, setting] of NAMES) {
    const at = words.indexOf(name)
    if (at >= 0) return { before: words.slice(0, at), name, setting, after: words.slice(at + name.length) }
  }
  return null
}
