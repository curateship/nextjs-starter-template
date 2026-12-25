import { countryOf, countryOfPlace } from "./chat-address"
import { appName, type ChatApp } from "./options"

/**
 * What does not fit once a lead's chat moved (part 16 of "features/12"): a
 * number from another country than their card says they live in, or another
 * name in the chat app. It only warns. Whether their photo there is the same
 * person is Tyler's to judge; the AI never compares faces.
 */

/** Who a chat app shows: what "It's them" answers, and is kept with. */
export type ShownThere = { address: string; shownName: string; shownPhotoId: string | null }

type MovedChat = ShownThere & { app: ChatApp; /** The picture is one of their card's own. */ shownPhotoSame: boolean | null; itsThem: ShownThere | null }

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

/** The member said "It's them" to all of this. A name that fits, or their card's own picture, read since then is nothing new to ask about. */
function isAnswered(theirName: string, { itsThem, ...chat }: MovedChat): boolean {
  if (!itsThem || itsThem.address !== chat.address) return false
  const sameName = itsThem.shownName === chat.shownName || namesFit(theirName, chat.shownName)
  return sameName && (itsThem.shownPhotoId === chat.shownPhotoId || chat.shownPhotoSame === true)
}

export function moveWarnings(lead: { theirName: string; livesIn: string }, chats: MovedChat[]): string[] {
  const home = countryOfPlace(lead.livesIn)
  const warnings: string[] = []
  const open = chats.filter((chat) => !isAnswered(lead.theirName, chat))
  const number = open.map((chat) => countryOf(chat.address)).find((country) => country && home && country.code !== home.code)
  if (number) warnings.push(`Their number is from ${number.name}, and their card says they live in ${lead.livesIn}.`)
  for (const chat of open) {
    if (chat.shownName && !namesFit(lead.theirName, chat.shownName)) warnings.push(`${appName(chat.app)} shows them as "${chat.shownName}", not ${lead.theirName}.`)
  }
  return warnings
}
