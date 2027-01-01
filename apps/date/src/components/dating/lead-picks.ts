import type { RecordAction } from "@/components/shared/record-footer"
import { setLeadScore } from "@/lib/api/dating/leads"
import { moveLeadBack } from "@/lib/api/dating/moves"
import { leadHalves, statusChoices, type LeadListItem } from "@/lib/dating/leads"
import { appName } from "@/lib/dating/options"
import { showErrorToast } from "@/lib/toast/error-toast"

import { canMoveChat, moveAction, recordsOf, statusAction, statusChoiceWords, type LeadActionTools } from "./lead-actions"
import type { Dating } from "./use-dating"

/** What can be picked for a lead's Status and App, the same in the table's cell and in Details (part 61 of "Polish/01"). `start` opens what a pick asks. */
type LeadPick = { value: string; label: string; pick: () => void }

type Start = (action: RecordAction) => void

export function statusPicks(tools: LeadActionTools, lead: LeadListItem, start: Start): LeadPick[] {
  return statusChoices(lead).map((choice) => ({ value: choice.to, label: statusChoiceWords(choice), pick: () => start(statusAction(tools, lead, choice)) }))
}

export function appPicks(tools: LeadActionTools, lead: LeadListItem, start: Start): LeadPick[] {
  const chat = leadHalves(lead).find((half) => half.matchId !== null && half.matchId === lead.matchId)
  const matchId = chat?.matchId
  if (!chat || !matchId) return []
  const own = chat.places.find((place) => place.chatId === null)
  return [
    ...(canMoveChat(chat) ? [{ value: "move", label: "Move to another app", pick: () => start(moveAction(tools, lead, chat)) }] : []),
    ...(chat.movedToText && own?.open
      ? [{ value: "back", label: `Back on ${appName(own.app)}`, pick: () => void tools.dating.act(`back:${matchId}`, () => moveLeadBack(matchId)).then((ok) => ok && tools.moved(lead)) }]
      : []),
  ]
}

/** Does the one picked. */
export const pickOne = (picks: LeadPick[]) => (value: string) => picks.find((each) => each.value === value)?.pick()

/** Said beside a typed score. */
export const SCORE_TIP = "From 0 to 100. It changes what the list shows, sorts and filters by, and nothing the AI learns. Empty the box to go back to the AI's."

/** A typed score, or what is wrong with it. Empty is the AI's own. */
function readScore(text: string): { score: number | null } | { problem: string } {
  if (!text.trim()) return { score: null }
  const score = Number(text)
  return Number.isInteger(score) && score >= 0 && score <= 100 ? { score } : { problem: "A score is a whole number from 0 to 100." }
}

/** Saves a typed score. False puts the old one back in the box. */
export function commitScore(dating: Dating, lead: LeadListItem, text: string): boolean {
  const typed = readScore(text)
  if ("problem" in typed) {
    showErrorToast(typed.problem)
    return false
  }
  void dating.act(`score:${lead.id}`, () => setLeadScore(recordsOf(lead), typed.score))
  return true
}

/** Names are kept this long. */
export const LEAD_NAME_MAX = 120

export const nameTip = (lead: LeadListItem) => `Only you see it. Date finds the chat by ${lead.nameOnApp}, so the phone and the AI keep that. Empty the box to go back to it.`
