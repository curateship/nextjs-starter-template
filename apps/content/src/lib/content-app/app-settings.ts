/**
 * Where each of Content's own settings lives (`workspace/docs/where-settings-live.md`):
 * in the left ⋮ of the dashboard it changes, never on the Settings page (Tyler,
 * 1 Jan 2027: "Move the settings to its appropriate dashboard (3 dots
 * dropdown)"). Plain data, read by the server's notices and by `src/app/options.ts`
 * too, so nothing here reaches a component.
 */

export type SettingsDashboard = "projects" | "anti-detect"

/** The fold a setting sits under in the ⋮ of Projects. Anti Detect's four stand on their own. */
export type SettingsToggle = "ai" | "research" | "accounts"

/** The ⋮'s tab a setting is on. The editors' have one of their own (Tyler, 1 Jan 2027: "move editors toggle into its own tab"). */
export type SettingsTab = "settings" | "editors"

type Place = { dashboard: SettingsDashboard; tab?: SettingsTab; toggle?: SettingsToggle; name: string }

const PLACES = {
  writer: { dashboard: "projects", toggle: "ai", name: "AI writer" },
  "ai-video": { dashboard: "projects", toggle: "ai", name: "AI video" },
  "lip-sync": { dashboard: "projects", toggle: "ai", name: "Lip sync" },
  claude: { dashboard: "projects", toggle: "ai", name: "Claude" },
  captions: { dashboard: "projects", tab: "editors", name: "Captions" },
  subtitles: { dashboard: "projects", tab: "editors", name: "Subtitles" },
  "words-to-avoid": { dashboard: "projects", tab: "editors", name: "Words to avoid" },
  scripts: { dashboard: "projects", tab: "editors", name: "Scripts" },
  ads: { dashboard: "projects", tab: "editors", name: "Ads" },
  pexels: { dashboard: "projects", tab: "editors", name: "Pexels" },
  "clip-preview": { dashboard: "projects", tab: "editors", name: "Clip preview" },
  "walk-editing": { dashboard: "projects", tab: "editors", name: "Walk editing" },
  "google-maps": { dashboard: "projects", tab: "editors", name: "Google Maps" },
  youtube: { dashboard: "projects", toggle: "research", name: "YouTube" },
  "hook-types": { dashboard: "projects", toggle: "research", name: "Hook types" },
  storage: { dashboard: "projects", toggle: "research", name: "Storage" },
  phone: { dashboard: "projects", toggle: "research", name: "Save from phone" },
  behaviour: { dashboard: "projects", toggle: "accounts", name: "Behaviour" },
  "blocked-subreddits": { dashboard: "projects", toggle: "accounts", name: "Subreddits you never see" },
  "tidy-posts": { dashboard: "projects", toggle: "accounts", name: "Tidying up old posts" },
  browsers: { dashboard: "anti-detect", name: "Browsers" },
  proxies: { dashboard: "anti-detect", name: "Proxies" },
  numbers: { dashboard: "anti-detect", name: "Numbers" },
  phones: { dashboard: "anti-detect", name: "Phones" },
} as const satisfies Record<string, Place>

export type AppSetting = keyof typeof PLACES

export const APP_SETTINGS = Object.keys(PLACES) as AppSetting[]

/** A setting's dashboard, its name, and the tab and fold it is under. No tab is Settings. */
export function settingPlace(setting: AppSetting): Place {
  return PLACES[setting]
}

/** The setting an address asks for, or undefined when this dashboard has none of that name. */
export function readAppSetting(value: unknown, dashboard: SettingsDashboard): AppSetting | undefined {
  return APP_SETTINGS.find((setting) => setting === value && PLACES[setting].dashboard === dashboard)
}

/** The address that opens the ⋮ of its dashboard at this setting, for a notice, a bookmark or a page with no such ⋮. */
export function settingHref(setting: AppSetting): `/admin/${SettingsDashboard}?settings=${AppSetting}` {
  return `/admin/${PLACES[setting].dashboard}?settings=${setting}`
}

/** The same address in two parts, the shape the shell sends an old Settings address on with. */
function settingPlaceAddress(setting: AppSetting) {
  return { to: `/admin/${PLACES[setting].dashboard}`, search: { settings: setting } }
}

const DASHBOARD_NAMES: Record<SettingsDashboard, string> = { projects: "Projects", "anti-detect": "Anti Detect" }

/** Where a setting is, in the words every message uses: "the ⋮ of Anti Detect, under Numbers". */
export function settingWords(setting: AppSetting): string {
  const { dashboard, name } = PLACES[setting]
  return `the ⋮ of ${DASHBOARD_NAMES[dashboard]}, under ${name}`
}

/**
 * The 20 rows Settings had until 1 Jan 2027, by the id each had in
 * `/admin/settings/<id>`. Notices already sent and bookmarks hold them. The
 * Reddit account page is gone: its account settings are in each account's right
 * panel, so its address opens the first setting of its own that is left.
 */
export const MOVED_SETTINGS: Readonly<Record<string, { to: string; search: Record<string, string> }>> = {
  ...Object.fromEntries(
    (
      [
        "youtube",
        "pexels",
        "lip-sync",
        "ai-video",
        "writer",
        "claude",
        "captions",
        "subtitles",
        "words-to-avoid",
        "scripts",
        "ads",
        "browsers",
        "proxies",
        "numbers",
        "phones",
        "behaviour",
        "hook-types",
        "storage",
        "phone",
      ] as const satisfies readonly AppSetting[]
    ).map((id) => [id, settingPlaceAddress(id)])
  ),
  "reddit-account": settingPlaceAddress("blocked-subreddits"),
}

/** How a trip to Google to connect a YouTube channel ended, as its codes in the address say. */
export const YOUTUBE_FAILURES = ["denied", "failed", "scopes", "no_channel", "client_missing", "forbidden"] as const
export type YoutubeFailure = (typeof YOUTUBE_FAILURES)[number]

/** Back from Google: the ⋮ of Projects at YouTube, with why it failed when it did. */
export function youtubeReturnHref(failure?: YoutubeFailure): string {
  return failure ? `${settingHref("youtube")}&youtube_error=${failure}` : settingHref("youtube")
}
