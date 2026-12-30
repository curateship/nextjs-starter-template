import { readPersonCardStyle, type PersonCardStyle } from "@/lib/directory-people/person-fields"

/**
 * How a site shows its people, in Settings → Directory → People (task
 * people/01, Parts 20, 52, 54 and 56). Browser-safe: the settings card, the
 * server and the public pages read the same answers.
 */
export type PeopleSettings = {
  /** How a list of several roles is drawn. A list of one role uses that role's own style. */
  cardStyle: PersonCardStyle
  /** Whether visitors can suggest a person at /add-person. */
  suggestions: boolean
  /** Whether somebody with a claimed page can be sent a message. Off until an admin says so. */
  messages: boolean
  /** Whether they can put a badge on their own website. Off until an admin says so. */
  badges: boolean
}

export const PEOPLE_SETTING_DEFAULTS: PeopleSettings = {
  cardStyle: "square",
  suggestions: true,
  messages: false,
  badges: false,
}

/** Saved settings read safely: anything missing or unknown is the starting answer. */
export function cleanPeopleSettings(value: unknown): PeopleSettings {
  const raw = value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {}
  const yes = (key: "suggestions" | "messages" | "badges") =>
    typeof raw[key] === "boolean" ? (raw[key] as boolean) : PEOPLE_SETTING_DEFAULTS[key]
  return {
    cardStyle: raw.cardStyle === undefined ? PEOPLE_SETTING_DEFAULTS.cardStyle : readPersonCardStyle(raw.cardStyle),
    suggestions: yes("suggestions"),
    messages: yes("messages"),
    badges: yes("badges"),
  }
}
