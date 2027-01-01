import * as React from "react"

import { sendFromPhone, undoSend, type MatchDetail } from "@/lib/api/dating/dashboard"
import type { LeadListItem } from "@/lib/dating/leads"
import { PHOTO_NOT_BACK, photoBack } from "@/lib/dating/photo-to-send"
import { bringBack, type Unsent } from "@/lib/dating/unsent-words"
import { showErrorToast } from "@/lib/toast/error-toast"

import type { SendWith } from "./reply-box"
import type { SentJustNow } from "./sending-line"
import type { Dating } from "./use-dating"
import type { OpenLead } from "./use-open-lead"

/**
 * Send, and the Undo that follows it to the next lead (part 29 of
 * "features/12"). It is kept above the list and the open lead, so a Send can
 * still be taken back after another row on the left was opened.
 */
export function useSending({ dating, lead, open, shown }: { dating: Dating; lead: LeadListItem | null; open: OpenLead; /** The leads as the list has them. */ shown: LeadListItem[] }) {
  const { reload, fetchIt, openLead } = dating
  const [sentNow, setSentNow] = React.useState<SentJustNow[]>([])
  // The lead Send went on to, whose reply box takes the cursor.
  const [sentOnTo, setSentOnTo] = React.useState<string | null>(null)
  const openNow = React.useRef<string | undefined>(undefined)
  React.useEffect(() => {
    openNow.current = lead?.id
  })

  const addSent = (sent: SentJustNow) => setSentNow((now) => [...now.filter((each) => new Date(each.sendAt) > new Date()), sent])

  /** Takes a Send back, or cancels one that waits: its words and its photo, or null when it could not. */
  const takeBack = async (batchId: string, matchId: string | null): Promise<Unsent | null> => {
    const taken = await fetchIt(`undo:${batchId}`, () => undoSend(batchId, matchId))
    setSentNow((now) => now.filter((each) => each.batchId !== batchId))
    if (!taken) return null
    if (taken.some((each) => each.photo === null)) showErrorToast(PHOTO_NOT_BACK)
    const photo = taken.find((each) => each.photo)?.photo
    return { text: taken.flatMap((each) => each.text || []).join("\n\n"), photo: photo ? photoBack(photo) : null }
  }

  /**
   * Send, then the next lead that waits on the member, as the list has them
   * (part 11 of "features/10"): the one after this lead, or the first when
   * this was the last. The next one is worked out before the send takes this
   * lead out of the list, and left alone when another lead was opened
   * meanwhile. A sample sends nothing and moves on, down the list only, since
   * it goes on waiting. With none left the lead stays open. A Second Look card
   * has nobody to write to, so Send goes past it.
   */
  const send = async (match: MatchDetail, text: string, { at: goesAt, english, photo }: SendWith): Promise<boolean> => {
    if (!lead) return false
    const { sample } = match
    const from = lead.id
    const waiting = shown.filter((item) => item.waiting !== null && item.waiting !== "second-look" && item.status !== "over")
    const at = waiting.findIndex((item) => item.id === from)
    const next = at < 0 ? undefined : (waiting[at + 1] ?? (sample ? undefined : waiting.find((item) => item.id !== from)))
    if (!sample) {
      const went = await fetchIt("send", () => sendFromPhone(match.id, open.chatId, text, { at: goesAt, english, photo }))
      if (!went) return false
      if (!goesAt) addSent({ batchId: went.batchId, sendAt: went.sendAt, to: { leadId: from, matchId: match.id, chatId: open.chatId, name: lead.name }, count: 1 })
      await reload().catch(() => {})
    }
    if (next && openNow.current === from) {
      setSentOnTo(next.id)
      openLead(next.id, true)
    }
    return !sample
  }

  /** Undo on a Send to a lead before this one: they open again with the message in their box. Send drafts gives each lead its draft back. */
  const undo = async (sent: SentJustNow) => {
    const back = await takeBack(sent.batchId, sent.to?.matchId ?? null)
    if (back && sent.to) {
      const { leadId, matchId, chatId } = sent.to
      bringBack(matchId, chatId, back)
      open.setPick({ leadId, matchId, chatId, jumpTo: null })
      setSentOnTo(leadId)
      openLead(leadId, true)
    }
    await reload().catch(() => {})
  }

  return {
    sentNow,
    addSent,
    send,
    undo,
    /** Undo inside the open chat: what comes back goes in its own box. */
    undoHere: async (batchId: string, matchId: string) => {
      const back = await takeBack(batchId, matchId)
      await reload().catch(() => {})
      return back
    },
    /** The open lead is the one Send went on to, so its box takes the cursor. */
    typeHere: lead !== null && lead.id === sentOnTo,
  }
}

export type Sending = ReturnType<typeof useSending>
