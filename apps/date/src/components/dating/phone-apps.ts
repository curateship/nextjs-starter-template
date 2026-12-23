import type { DatingDashboard } from "@/lib/api/dating/dashboard"
import type { PhoneView } from "@/lib/api/dating/phone"
import { DATING_APPS, DATING_APP_WORDS, type DatingApp } from "@/lib/dating/options"

/** What the screens work out about the member's apps and the phones they run on. */

export type AppOnDashboard = DatingDashboard["apps"][number]

/** "Tinder · Facebook Dating", in the apps' own order. */
export function appNames(apps: readonly DatingApp[]): string {
  return apps.map((app) => DATING_APP_WORDS[app].name).join(" · ")
}

/** "Tinder and Facebook Dating", inside a sentence. */
export function appList(apps: readonly DatingApp[]): string {
  const names = apps.map((app) => DATING_APP_WORDS[app].name)
  return names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`
}

/** The apps Date can run that are not set up yet, for Add an app. */
export function appsToAdd(data: Pick<DatingDashboard, "apps">): DatingApp[] {
  return DATING_APPS.filter((app) => DATING_APP_WORDS[app].ready && !data.apps.some((item) => item.app === app))
}

/** The paired phone an app runs on, or null. */
export function phoneOf(data: Pick<DatingDashboard, "phones">, app: AppOnDashboard): PhoneView | null {
  return data.phones.find((phone) => phone.id === app.phoneId && phone.paired) ?? null
}

/** Why an app cannot work now, in a word or two, or null. */
export function appWhyNot(data: DatingDashboard, app: AppOnDashboard): string | null {
  if (!phoneOf(data, app)) return "No phone"
  if (data.everythingPaused || app.paused) return "Paused"
  return app.stopped ? "Stopped" : null
}

/** The apps that run on one phone. */
export function appsOnPhone(data: Pick<DatingDashboard, "apps">, phoneId: string): AppOnDashboard[] {
  return data.apps.filter((app) => app.phoneId === phoneId)
}
