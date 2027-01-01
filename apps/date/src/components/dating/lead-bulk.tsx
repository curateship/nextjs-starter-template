import { ClockIcon, SendIcon, StarIcon, StarOffIcon, UserRoundXIcon } from "lucide-react"

import { ActionQuestion } from "@/components/shared/action-question"
import { DropdownView } from "@/components/shared/dropdown-view"
import type { RecordAction } from "@/components/shared/record-footer"
import type { RecordWork } from "@/components/shared/three-panel/record-actions"
import type { BulkPick, RecordsListState } from "@/components/shared/three-panel/records-list"
import { ScrollArea } from "@/components/ui/scroll-area"
import { clearDeadMatchesNow, loadDeadMatches, type DeadMatch } from "@/lib/api/dating/chats"
import { putOffLead, sendDraftsNow, setLeadStar } from "@/lib/api/dating/leads"
import { changeOneAtATime } from "@/lib/bulk-change"
import { datingErrorMessage } from "@/lib/dating/errors"
import { draftsToSend, leadHalves, type LeadListItem } from "@/lib/dating/leads"
import { appName, UNDO_SECONDS } from "@/lib/dating/options"
import { formatRecentDay } from "@/lib/format/format-time"
import { plural } from "@/lib/format/plural"
import { showErrorToast } from "@/lib/toast/error-toast"

import { recordsOf } from "./lead-actions"
import type { SentJustNow } from "./sending-line"
import type { Dating } from "./use-dating"

type Ticked = { list: RecordsListState; ticked: LeadListItem[]; dating: Dating }

/** Send drafts: each name with its draft's words, before anything goes to the phone. With none to send, the menu says so. */
function sendDrafts({ ticked, dating, onSent }: Ticked & { onSent: (sent: SentJustNow) => void }): BulkPick | RecordAction {
  const { drafts, skipped } = draftsToSend(ticked)
  const count = drafts.length
  if (!count) {
    return {
      key: "drafts",
      label: "No drafts to send",
      icon: SendIcon,
      content: () => <p className="px-1.5 py-1 text-sm text-muted-foreground">None of the ticked leads has a draft the phone may send{skipped ? `: ${skipped}` : ""}.</p>,
    }
  }
  const words = `Send ${count} ${plural(count, "draft")}`
  return {
    tick: "drafts",
    label: words,
    icon: SendIcon,
    view: (dropdown) => (
      <ActionQuestion
        {...dropdown}
        title={`${words}?`}
        description={
          <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
            <p>{`The phone types and sends ${count === 1 ? "it as it is" : "each one as it is"} here, one at a time, within your messages an hour.${skipped ? ` Left out: ${skipped}.` : ""}`}</p>
            <ScrollArea viewportClassName="max-h-60">
              <ul className="grid gap-3 pr-3">
                {drafts.map((draft) => (
                  <li key={draft.matchId} className="grid gap-0.5">
                    <span className="font-medium text-foreground">
                      {draft.name} on {appName(draft.app)}
                    </span>
                    <span className="leading-relaxed whitespace-pre-line wrap-anywhere">{draft.text}</span>
                  </li>
                ))}
              </ul>
            </ScrollArea>
          </div>
        }
        confirmLabel={words}
        destructive={false}
        describeError={datingErrorMessage}
        work={async () => {
          const result = await sendDraftsNow(drafts.map(({ matchId, text }) => ({ matchId, text })))
          // Said only when something listed here did not go: "6 sent to the phone, 2 left: 20 messages an hour."
          if (result.left || result.skipped) showErrorToast(result.words)
          if (result.sent.length) onSent({ batchId: result.batchId, sendAt: new Date(Date.now() + UNDO_SECONDS * 1_000), to: null, count: result.sent.length })
          await dating.reload().catch(() => {})
        }}
      />
    ),
  }
}

/** Unmatch dead chats: the server says which of the ticked are dead, and the question names them. */
function unmatchDead({ ticked, dating }: Ticked): RecordAction {
  const chats = ticked.flatMap((lead) => leadHalves(lead).filter((half) => half.matchId !== null))
  // Samples are left out: no phone holds them, and the server refuses the whole list for one.
  const ids = chats.flatMap((half) => (half.matchId && !half.sample ? [half.matchId] : []))
  let dead: DeadMatch[] = []
  return {
    tick: "dead",
    label: "Unmatch dead chats",
    icon: UserRoundXIcon,
    destructive: true,
    before: async () => {
      const found = ids.length ? await dating.fetchIt("clear-dead", () => loadDeadMatches(ids)) : []
      dead = found ?? []
      return found !== null
    },
    view: (dropdown) => {
      const alive = chats.length - dead.length
      if (!dead.length) {
        return (
          <DropdownView title="No dead chats" back={dropdown.back} onLeave={dropdown.onLeave}>
            <p className="text-sm text-muted-foreground">
              {chats.length === 0 ? "None of these leads has a chat" : alive === 1 ? "This chat is not dead" : `None of these ${alive} chats is dead`}. A chat is dead after 30 days with no message either way. One that is over, dated or in another app, and a sample, is never counted.
            </p>
          </DropdownView>
        )
      }
      const count = dead.length
      const one = count === 1
      const words = `Unmatch ${count} dead ${plural(count, "chat")}`
      return (
        <ActionQuestion
          {...dropdown}
          title={`${words}?`}
          description={
            <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
              <p>{`No message either way in 30 days. The phone unmatches ${one ? "it" : "each one"} through its app's own menu${one ? "" : ", one at a time"}. An unmatch cannot be undone.${alive ? ` The other ${alive === 1 ? "chat" : `${alive} chats`} you ticked ${alive === 1 ? "is" : "are"} not dead, and ${alive === 1 ? "stays" : "stay"}.` : ""}`}</p>
              <ScrollArea viewportClassName="max-h-60">
                <ul className="grid gap-1 pr-3">
                  {dead.map((chat) => (
                    <li key={chat.id} className="flex min-w-0 items-baseline gap-3">
                      <span className="min-w-0 flex-1 truncate font-medium text-foreground">{chat.theirName}</span>
                      <span className="shrink-0">{chat.noMessages ? `Matched ${formatRecentDay(chat.lastAt)}, no messages` : `Last message ${formatRecentDay(chat.lastAt)}`}</span>
                    </li>
                  ))}
                </ul>
              </ScrollArea>
            </div>
          }
          confirmLabel={words}
          destructive
          describeError={datingErrorMessage}
          work={async () => {
            const { skipped } = await clearDeadMatchesNow(dead.map((chat) => chat.id))
            if (skipped.length) showErrorToast(`${skipped.length} ${plural(skipped.length, "chat")} left as ${skipped.length === 1 ? "it is" : "they are"}: not dead any more.`)
            await dating.reload().catch(() => {})
          }}
        />
      )
    },
  }
}

const NOT_WAITING = "nothing on it waits for you that can be put off"

/**
 * What the "N selected" menu offers (parts 12 and 32 of "Polish/01"). Cards
 * are never liked or passed together: an app swipes only the card on the
 * phone's screen.
 */
export function leadBulk({ leaves, onSent, run, ...on }: Ticked & { run: RecordWork["run"]; /** Later takes a lead out of the list it is in: Needs you. */ leaves: boolean; onSent: (sent: SentJustNow) => void }) {
  const { list, ticked } = on
  const of = (id: string) => ticked.find((lead) => lead.id === id) as LeadListItem
  const ids = ticked.map((lead) => lead.id)
  const unstar = ticked.length > 0 && ticked.every((lead) => lead.starred)
  return {
    picks: [sendDrafts({ ...on, onSent })],
    actions: [
      {
        tick: "star",
        label: unstar ? "Take the star off" : "Star",
        icon: unstar ? StarOffIcon : StarIcon,
        act: () => list.change(() => changeOneAtATime(ids, (id) => setLeadStar(recordsOf(of(id)), !unstar), datingErrorMessage)),
      },
      {
        tick: "later",
        label: "Later",
        icon: ClockIcon,
        act: () =>
          void run(() =>
            list.changeMany(
              ids,
              () =>
                changeOneAtATime(
                  ids,
                  async (id) => {
                    if (!of(id).canPutOff) throw new Error(NOT_WAITING)
                    await putOffLead(recordsOf(of(id)), true)
                  },
                  datingErrorMessage
                ),
              { leave: leaves, could: "could not be put off" }
            )
          ),
      },
      unmatchDead(on),
    ] satisfies RecordAction[],
  }
}
