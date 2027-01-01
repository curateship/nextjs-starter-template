import { db as defaultDb, type CustomShellDb } from "@/server/db"

import { checkedPlan, setDatePlan, type DatePlan } from "./chats"
import { sayYes, yesLetsMeet } from "./dates"
import type { DatingMember } from "./members"
import { ownMatch } from "./owned"

/**
 * Date set, picked as the lead's Status (part 61 of "Polish/01"): the day, and
 * the yes with it when the chat has none. Saving the form is the member's word
 * that they said yes. When they asked the member out it is "Yes, let's meet"
 * and all that does. Otherwise the yes is marked as the member's own
 * (`yesByHand`), so it opens no chat in another app and offers no move.
 */
export async function setDateWithYes(member: DatingMember, matchId: string, plan: DatePlan, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  const match = await ownMatch(member, matchId, db)
  if (!plan.dateAt) throw new Error("Pick the day and the time first.")
  // Checked before the yes is kept, so a place that is too long never leaves a yes with no day.
  checkedPlan(plan)
  if (!match.dateAcceptedAt || match.dateOutcome) {
    if (match.endedAt || match.dateOutcome === "no_spark" || match.movedToTextAt) throw new Error(`${match.theirName}'s chat is over, so no date was set.`)
    if (match.askedOutAt && !match.sample) await yesLetsMeet(member, matchId, db, now)
    else await sayYes(match, { line: "", byHand: true }, db, now)
  }
  await setDatePlan(member, matchId, plan, db, now)
}
