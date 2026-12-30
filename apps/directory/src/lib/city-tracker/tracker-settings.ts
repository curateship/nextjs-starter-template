import { readTrackerCardStyle, TRACKER_STATUSES, type TrackerCardStyle, type TrackerStatus } from "@/lib/city-tracker/tracker-fields"

/**
 * How a site shows its City tracker, in Settings → Directory → City tracker
 * (task city-tracker/01, Parts 27, 37, 39 and 42). Browser-safe: the settings
 * card, the server and the public pages read the same answers.
 */
export type TrackerSettings = {
  /** How a list of several kinds is drawn. A list of one kind uses that kind's own style. */
  cardStyle: TrackerCardStyle
  /** The newsletter box under the groups on the City tracker page. */
  newsletterBox: boolean
  /** "Toronto", for "Toronto in 2026". Empty, the site's name stands in for it. */
  cityName: string
  /** The line under the heading of each status page. */
  intros: Record<TrackerStatus, string>
}

/** Some of the answers. Each introduction is an answer of its own. */
export type TrackerSettingsPatch = Partial<Omit<TrackerSettings, "intros">> & { intros?: Partial<TrackerSettings["intros"]> }

/** The settings with only what was sent changed. */
export function withTrackerAnswers(settings: TrackerSettings, patch: TrackerSettingsPatch): TrackerSettings {
  return { ...settings, ...patch, intros: { ...settings.intros, ...patch.intros } }
}

export const TRACKER_CITY_MAX = 80
export const TRACKER_INTRO_MAX = 300

export const TRACKER_SETTING_DEFAULTS: TrackerSettings = {
  cardStyle: "photo",
  newsletterBox: true,
  cityName: "",
  intros: {
    soon: "New places with an opening on the way.",
    open: "What has opened in the last 12 months.",
    building: "What is planned, approved and going up.",
    closed: "Places in their last weeks, and places that closed in the last 12 months.",
  },
}

/** Saved settings read safely: anything missing or unknown is the starting answer. */
export function cleanTrackerSettings(value: unknown): TrackerSettings {
  const raw = value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {}
  const intros = raw.intros && typeof raw.intros === "object" ? (raw.intros as Record<string, unknown>) : {}
  const words = (typed: unknown, max: number) => (typeof typed === "string" ? typed.replace(/\s+/g, " ").trim().slice(0, max) : "")
  return {
    cardStyle: readTrackerCardStyle(raw.cardStyle),
    newsletterBox: typeof raw.newsletterBox === "boolean" ? raw.newsletterBox : TRACKER_SETTING_DEFAULTS.newsletterBox,
    cityName: words(raw.cityName, TRACKER_CITY_MAX),
    intros: Object.fromEntries(
      TRACKER_STATUSES.map((status) => [status, words(intros[status], TRACKER_INTRO_MAX) || TRACKER_SETTING_DEFAULTS.intros[status]])
    ) as TrackerSettings["intros"],
  }
}
