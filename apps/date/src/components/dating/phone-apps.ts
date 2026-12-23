import type { DatingDashboard } from "@/lib/api/dating/dashboard"

/** The dating apps a phone reports its version of, as the Phone card names them. */
export const PHONE_APP_ROWS = { tinder: "Tinder", facebook: "Facebook" } as const

export type PhoneApp = keyof typeof PHONE_APP_ROWS

/**
 * The apps whose line the Phone card shows: the open profile's, then any
 * other app a profile of the member's runs on this same phone. A Tinder
 * profile on a phone of its own no longer reads "Facebook: Not installed".
 */
export function appsOnPhone(data: Pick<DatingDashboard, "profile" | "profiles">, phoneId: string): PhoneApp[] {
  const used = new Set<string>([data.profile.app, ...data.profiles.filter((profile) => profile.phone?.id === phoneId).map((profile) => profile.app)])
  return (Object.keys(PHONE_APP_ROWS) as PhoneApp[]).filter((app) => used.has(app))
}
