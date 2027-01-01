/**
 * Finds the Settings tab a message names, so the screen can draw the name as
 * a link to it (`src/components/content-app/settings-words.tsx`).
 */

/** Each Settings tab a message can name, the longer names first so "Settings → AI video" is not read as "Settings → AI". */
const TABS: ReadonlyArray<readonly [name: string, tab: string]> = [
  ["Settings → AI video", "ai-video"],
  ["Settings → AI writer", "writer"],
  ["Settings → AI", "ai"],
  ["Settings → YouTube", "youtube"],
  ["Settings → Behaviour", "behaviour"],
  ["Settings → Captions", "captions"],
  ["Settings → Phones", "phones"],
  ["Settings → Proxies", "proxies"],
  ["Settings → Pexels", "pexels"],
  ["Settings → Lip sync", "lip-sync"],
]

export type SettingsMention = {
  /** The words before the tab's name. */
  before: string
  /** The name as written, "Settings → AI". */
  name: string
  /** The tab's id in `/admin/settings/<tab>`. */
  tab: string
  /** The words after it. */
  after: string
}

/** The first Settings tab the words name, or null when they name none. */
export function settingsMention(words: string): SettingsMention | null {
  for (const [name, tab] of TABS) {
    const at = words.indexOf(name)
    if (at >= 0) return { before: words.slice(0, at), name, tab, after: words.slice(at + name.length) }
  }
  return null
}
