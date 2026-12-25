import { countryOf, countryOfPlace } from "./chat-address"
import { appName, type ChatApp } from "./options"

/**
 * What does not fit once a lead's chat moved (part 16 of "features/12"): a
 * number from another country than their card says they live in, or another
 * name in the chat app. It only warns. Whether their photo there is the same
 * person is Tyler's to judge; the AI never compares faces.
 */

type MovedChat = { app: ChatApp; address: string; shownName: string }

const plain = (name: string) =>
  name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .trim()

/** Whether two names could be one person's: a word of one starts a word of the other, so "Nor" fits "Nora" and "Noor K" fits "Noor". */
function namesFit(a: string, b: string): boolean {
  const [ones, others] = [plain(a).split(/\s+/).filter(Boolean), plain(b).split(/\s+/).filter(Boolean)]
  // A name in another script, or only an emoji, says nothing either way.
  if (!ones.length || !others.length) return true
  return ones.some((one) => others.some((other) => one.startsWith(other) || other.startsWith(one)))
}

export function moveWarnings(lead: { theirName: string; livesIn: string }, chats: MovedChat[]): string[] {
  const home = countryOfPlace(lead.livesIn)
  const warnings: string[] = []
  const number = chats.map((chat) => countryOf(chat.address)).find((country) => country && home && country.code !== home.code)
  if (number) warnings.push(`Their number is from ${number.name}, and their card says they live in ${lead.livesIn}.`)
  for (const chat of chats) {
    if (chat.shownName && !namesFit(lead.theirName, chat.shownName)) warnings.push(`${appName(chat.app)} shows them as "${chat.shownName}", not ${lead.theirName}.`)
  }
  return warnings
}
