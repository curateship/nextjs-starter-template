import { AtSignIcon, ClockIcon, FileTextIcon, GlobeIcon, MessageSquareIcon, SkipForwardIcon } from "lucide-react"

import { RecordFrame } from "@/components/crm/record-frame"
import { PropertyDate, PropertyFact, PropertyRows } from "@/components/shared/property-rows"
import { RecordDetails } from "@/components/shared/record-details"
import { type RecordAction, RecordFooter } from "@/components/shared/record-footer"
import { RecordNotice } from "@/components/shared/record-status"
import { STATUS_DOT, type StatusTone } from "@/components/shared/status-label"
import type { RecordWork } from "@/components/shared/three-panel/record-actions"
import type { RecordsListState } from "@/components/shared/three-panel/records-list"
import { NetworkIcon } from "@/components/social/network-icon"
import { skipInboxItems, type InboxRow } from "@/lib/api/social/phone-apps"
import { forgetKept, keptKey } from "@/lib/content-app/kept-in-browser"
import { handleWords, isNetwork, NETWORK_NAMES } from "@/lib/social/networks"
import { INBOX_STATUS_WORDS } from "@/lib/social/phone-apps"

import { InboxAnswer } from "./inbox-answer"

/** How a conversation or a comment stands, in its row and in its dot. */
export function inboxStatus(row: InboxRow): { label: string; tone: StatusTone } {
  if (row.lastError) return { label: "Failed", tone: "wrong" }
  const tone = { open: "waiting", sending: "coming", answered: "live", skipped: "quiet" } as const
  return { label: INBOX_STATUS_WORDS[row.status], tone: tone[row.status] }
}

/** Only one still waiting for an answer can be skipped. */
export const canSkip = (row: InboxRow) => row.status === "open"

/** Skip puts these away without a word. An answer typed for one goes with it. */
export function skipAction({ ids, leave, list, work, owner }: { ids: readonly string[]; leave: boolean; list: RecordsListState; work: RecordWork; owner: string }): RecordAction {
  return {
    tick: "skip",
    label: "Skip",
    icon: SkipForwardIcon,
    primary: true,
    act: () =>
      void work.run(() =>
        list.changeMany(
          ids,
          async () => {
            const { completed, skipped } = await skipInboxItems([...ids])
            for (const id of completed) forgetKept(keptKey("inbox-reply", owner, id))
            return { done: completed, same: [], kept: skipped.map((id) => ({ id, reason: "its answer is on its way, or it is gone" })) }
          },
          { leave, could: "could not be skipped" }
        )
      ),
  }
}

/**
 * One conversation or comment on the right: who it is to, its lines with the
 * account's own on the right, and the answer box (`InboxAnswer`). Skip is in
 * the footer, and a failed answer's reason is behind the dot. Messages uses it,
 * and the Comments tab of Instagram, TikTok, Threads and YouTube.
 */
export function InboxRecord({ row, actions, onChanged }: { row: InboxRow; actions: RecordAction[]; onChanged: () => Promise<void> }) {
  const status = inboxStatus(row)
  const comment = row.kind === "comment"
  const one = comment ? "comment" : "conversation"
  return (
    <RecordFrame
      avatar={isNetwork(row.platform) ? <NetworkIcon network={row.platform} /> : <MessageSquareIcon aria-hidden />}
      title={comment ? row.author : row.thread}
      status={{ label: status.label, dot: STATUS_DOT[status.tone] }}
      hideLabel={`Hide the ${one}`}
      body={
        <>
          {row.lastError ? <RecordNotice>The last answer did not go out: {row.lastError}</RecordNotice> : null}
          <RecordDetails storageId={`content-${comment ? "comment" : "message"}-details`}>
            <PropertyRows>
              {comment ? <PropertyFact icon={<FileTextIcon />} label="On the post" value={row.thread || "One of its posts"} /> : null}
              <PropertyFact icon={<AtSignIcon />} label={comment ? "Posted by" : "To"} value={handleWords(row.platform, row.account.handle) || "An account not signed in"} />
              <PropertyFact icon={<GlobeIcon />} label="Network" value={isNetwork(row.platform) ? NETWORK_NAMES[row.platform] : row.platform} />
              <PropertyFact icon={<ClockIcon />} label={comment ? "Read" : "Last message"} value={<PropertyDate value={row.updatedAt} time />} />
            </PropertyRows>
          </RecordDetails>
          <InboxAnswer key={row.id} item={row} onChanged={onChanged} />
        </>
      }
      footer={actions.length ? <RecordFooter kind="content-message" defaults={["skip"]} label={`More for this ${one}`} actions={actions} /> : undefined}
    />
  )
}
