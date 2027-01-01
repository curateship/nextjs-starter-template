import type { DatingDashboard, MatchDetail } from "@/lib/api/dating/dashboard"
import { checkedAddress, ownNumberOf } from "@/lib/dating/chat-address"
import { datingErrorMessage } from "@/lib/dating/errors"
import { appName, CHAT_APP_WORDS, type ChatApp } from "@/lib/dating/options"

/** What the screens say and work out about a chat app: its test, and the number or username that opens a chat in it. */

/** A chat app the member set up. */
export type ChatAppRow = DatingDashboard["chatApps"][number]

/** The chat apps set up, in the member's own order. */
export function chatAppsInOrder(data: Pick<DatingDashboard, "chatApps" | "chatAppOrder">): ChatAppRow[] {
  return data.chatAppOrder.flatMap((app) => data.chatApps.find((item) => item.app === app) ?? [])
}

/** A chat that ended, or never moved, can go on in a chat app. One they are blocked in stays shut, and so does a lead with no spark. */
export function canMove(match: MatchDetail): boolean {
  return match.dateOutcome !== "no_spark" && !match.chats.some((each) => each.blocked)
}

/** What a chat app opens a chat with, in a placeholder. */
export function addressHint(app: ChatApp): string {
  return CHAT_APP_WORDS[app].by === "number" ? "+1 416 555 0134" : "noor.reads"
}

/** "Their number" or "Their Instagram username". */
export function addressLabel(app: ChatApp, whose = "Their"): string {
  return CHAT_APP_WORDS[app].by === "number" ? `${whose} number` : `${whose} ${appName(app)} username`
}

/** The test message is on the phone's list, or being sent. */
export function isTesting(app: ChatAppRow): boolean {
  return app.test?.status === "waiting" || app.test?.status === "running"
}

/** Where an app's test stands, in a line, or null once it passed. */
export function testWords(app: ChatAppRow): string | null {
  if (app.testedAt) return null
  const name = appName(app.app)
  if (isTesting(app)) return `The phone is sending your own ${name} a test message and reading it back.`
  if (app.test?.status === "failed") return `The last test did not work. ${app.test.error}`
  return `${name} has not been tested. Test it sends one message to your own ${name} and reads it back, and until then nobody is written to there.`
}

/** The number or username the test goes to, when Date has none yet. */
export function needsOwnAddress(app: ChatAppRow): boolean {
  return !app.testAddress && !app.giveAddress
}

/** What is wrong with a number or username, in the server's own words, or null. */
export function addressProblem(app: ChatAppRow, text: string): string | null {
  try {
    checkedAddress(app.app, text, ownNumberOf(app))
    return null
  } catch (error) {
    return datingErrorMessage(error)
  }
}
