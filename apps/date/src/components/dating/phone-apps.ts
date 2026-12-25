import type { DatingDashboard } from "@/lib/api/dating/dashboard"
import type { PhoneView } from "@/lib/api/dating/phone"
import { appName, DATING_APP_WORDS, DATING_APPS, type AnyApp, type DatingApp } from "@/lib/dating/options"

/** What the screens work out about the member's apps and the phones they run on. */

export type AppOnDashboard = DatingDashboard["apps"][number]
type ChatAppOnDashboard = DatingDashboard["chatApps"][number]

/** "Tinder · Facebook Dating", in the apps' own order. */
export function appNames(apps: readonly AnyApp[]): string {
  return apps.map((app) => appName(app)).join(" · ")
}

/** "Tinder and Facebook Dating", inside a sentence. */
export function appList(apps: readonly AnyApp[]): string {
  const names = apps.map((app) => appName(app))
  return names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`
}

/** The apps Date can run that are not set up yet, for Add an app. */
export function appsToAdd(data: Pick<DatingDashboard, "apps">): DatingApp[] {
  return DATING_APPS.filter((app) => DATING_APP_WORDS[app].ready && !data.apps.some((item) => item.app === app))
}

/** The paired phone an app runs on, or null. */
export function phoneOf(data: Pick<DatingDashboard, "phones">, app: Pick<AppOnDashboard, "phoneId">): PhoneView | null {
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

/** The chat apps that run on one phone (task "features/12"). */
export function chatAppsOnPhone(data: Pick<DatingDashboard, "chatApps">, phoneId: string): ChatAppOnDashboard[] {
  return data.chatApps.filter((app) => app.phoneId === phoneId)
}

/**
 * Why a message in a chat app takes up to half an hour to show, or null when
 * the phone tells Date about it at once (part 19 of "features/12").
 */
export function slowerWords(phone: Pick<PhoneView, "can">, apps: readonly ChatAppOnDashboard[]): string | null {
  if (!apps.length || phone.can.includes("notifications")) return null
  const reads = `Date reads the chats on ${appList(apps.map((app) => app.app))} every 30 minutes, because the phone does not tell it when somebody writes.`
  // An app from before the chat apps reports nothing it can do.
  return phone.can.length ? `${reads} In the Date app on the phone, tap Allow beside Notifications to hear them at once.` : `${reads} Update the Date app on the phone to hear them at once.`
}
