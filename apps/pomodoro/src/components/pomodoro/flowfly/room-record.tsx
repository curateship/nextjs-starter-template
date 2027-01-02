import { Link } from "@tanstack/react-router"
import {
  ActivityIcon,
  CalendarSyncIcon,
  CheckIcon,
  CircleDotIcon,
  DoorOpenIcon,
  EyeIcon,
  LinkIcon,
  MailXIcon,
  MessagesSquareIcon,
  Repeat2Icon,
  StarIcon,
  Trash2Icon,
  UndoIcon,
  UsersRoundIcon,
} from "lucide-react"

import { MemberName } from "@/components/pomodoro/admin-member-name"
import { useFlowflyGo } from "@/components/pomodoro/flowfly/flowfly-list"
import { DateFact, Fact, FlowflyRecord, PersonFact, RecordRows } from "@/components/pomodoro/flowfly/flowfly-record"
import { LineMenu } from "@/components/pomodoro/flowfly/line-menu"
import { ROOM_VISIBILITY } from "@/components/pomodoro/flowfly/room-forms"
import { suspendAction, warnAction } from "@/components/pomodoro/flowfly/safety-actions"
import { ActionQuestion } from "@/components/shared/action-question"
import { PanelCard } from "@/components/shared/panel-card"
import { PROPERTY_LINK, PropertyMenuRow } from "@/components/shared/property-rows"
import type { RecordAction } from "@/components/shared/record-footer"
import { RecordTabs } from "@/components/shared/record-tabs"
import { STATUS_DOT, StatusLabel, type StatusTone } from "@/components/shared/status-label"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { ScrollArea } from "@/components/ui/scroll-area"
import type { AdminRoomRow } from "@/lib/api/pomodoro/admin"
import { cancelPomodoroInvites } from "@/lib/api/pomodoro/admin-rooms"
import {
  deletePomodoroMessages,
  getSafetyErrorMessage,
  liftPomodoroSafety,
  loadPomodoroRoomChat,
  releasePomodoroMessages,
  type AdminRoomChat,
} from "@/lib/api/pomodoro/admin-safety"
import { getFlowflyErrorMessage, loadFlowflyRoom, type AdminRoomRecord } from "@/lib/api/pomodoro/flowfly"
import { formatDateTime } from "@/lib/format/format-time"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLoad } from "@/lib/hooks/use-load"
import { INVITE_STATUS_LABELS, REPORT_STATUS_LABELS } from "@/lib/pomodoro/admin-lists"
import { flowflyLink } from "@/lib/pomodoro/flowfly-search"
import { describeRoomRepeat } from "@/lib/pomodoro/room-repeats"
import { cn } from "@/lib/utils"

const PHASE_WORDS: Record<string, string> = {
  waiting: "Not started",
  focus: "Focusing",
  short: "Short break",
  long: "Long break",
  scheduled: "Booked",
  closed: "Closed",
}
export const phaseWords = (phase: string) => PHASE_WORDS[phase] ?? phase
export const phaseTone = (phase: string): StatusTone =>
  phase === "focus" || phase === "short" || phase === "long" ? "live" : phase === "scheduled" ? "coming" : "quiet"

const YES_NO = [
  { value: "yes", label: "Yes" },
  { value: "no", label: "No" },
]

/**
 * One room (Tyler's picks of 13 Nov 2026: "Room holds chat+reports" and "Room
 * bans + weekly rule"). Its chat is a card here, not a tab of its own (Tyler:
 * "we dont need this tab"). The weekly rule that books it is in Details. After
 * Details come Chat, then one block with Reports, Invites and Bans as tabs.
 */
export function RoomRecord({
  row,
  actions,
  onFeature,
  onVisibility,
  onChanged,
}: {
  row: AdminRoomRow
  actions: RecordAction[]
  onFeature: (featured: boolean) => void
  onVisibility: (visibility: "public" | "unlisted") => void
  /** Reads the list and the counts again, after something inside the room changed. */
  onChanged: () => Promise<unknown>
}) {
  const open = !row.closedAt
  const read = useLoad(
    async () => {
      const detail = await loadFlowflyRoom(row.id)
      if (!detail) throw new Error("ROOM_GONE")
      return detail
    },
    getFlowflyErrorMessage,
    { keys: [row.id] }
  )
  const afterChange = async () => {
    read.retry()
    await onChanged()
  }
  const featured = row.featuredAt ? "Yes" : "No"
  const shown = row.visibility === "public" ? "Listed" : "Invite link only"
  return (
    <FlowflyRecord
      kind="room"
      noun="room"
      avatar={<DoorOpenIcon aria-hidden />}
      title={row.name}
      line={`Hosted by ${row.hostName}`}
      status={{ label: phaseWords(row.phase), dot: STATUS_DOT[phaseTone(row.phase)] }}
      defaults={["close"]}
      actions={actions}
      cards={
        <>
          <RoomChatCard roomId={row.id} onChanged={afterChange} />
          {read.error ? (
            <ErrorRow message={read.error} onRetry={read.retry} />
          ) : !read.data ? (
            <LoadingRow label="Loading the room…" />
          ) : (
            <RoomParts detail={read.data} roomName={row.name} onChanged={afterChange} />
          )}
        </>
      }
    >
      <Fact icon={<CircleDotIcon />} label="Doing now" value={<StatusLabel tone={phaseTone(row.phase)}>{phaseWords(row.phase)}</StatusLabel>} />
      <PersonFact label="Host" id={row.hostUserId} name={row.hostName} email={row.hostEmail} />
      <Fact icon={<UsersRoundIcon />} label="In the room" value={row.memberCount.toLocaleString()} />
      <Fact icon={<LinkIcon />} label="Address" value={`/${row.slug}`} />
      {open ? (
        <PropertyMenuRow
          icon={<EyeIcon />}
          label="Who can find it"
          value={shown}
          options={ROOM_VISIBILITY}
          selected={row.visibility}
          onPick={(next) => onVisibility(next === "unlisted" ? "unlisted" : "public")}
        />
      ) : (
        <Fact icon={<EyeIcon />} label="Who can find it" value={shown} />
      )}
      <PropertyMenuRow
        icon={<StarIcon />}
        label="Featured"
        value={featured}
        options={YES_NO}
        selected={featured.toLowerCase()}
        onPick={(next) => onFeature(next === "yes")}
      />
      <DateFact value={row.createdAt} />
      {read.data ? <WeeklyLines weekly={read.data.weekly} /> : null}
    </FlowflyRecord>
  )
}

/** The weekly rule that books the room, as lines of Details. They come once the room is read. */
function WeeklyLines({ weekly }: { weekly: AdminRoomRecord["weekly"] }) {
  if (!weekly) return <Fact icon={<CalendarSyncIcon />} label="Weekly rule" value={null} />
  return (
    <>
      <Fact
        icon={<CalendarSyncIcon />}
        label="Weekly rule"
        value={`${describeRoomRepeat(weekly.weekdays, weekly.startMinute)} (${weekly.timezone})`}
      />
      <Fact icon={<Repeat2Icon />} label="Weekly booking" value={weekly.stopped ? "Stopped by the host" : "Still booking"} />
      <Link to="/admin/flowfly" search={flowflyLink("weekly", { open: weekly.id })} className={PROPERTY_LINK}>
        <CalendarSyncIcon aria-hidden />
        <span className="truncate">Open the weekly room</span>
      </Link>
    </>
  )
}

/**
 * Reports about the room, its invites and its bans: one block with a tab each
 * (Tyler, 1 Jan 2027: "Consolidate them into as one blocks with 3 tabs that
 * make sense"). Each tab says how many it holds, and a report that waits says
 * "Needs you" on its own line.
 */
function RoomParts({ detail, roomName, onChanged }: { detail: AdminRoomRecord; roomName: string; onChanged: () => Promise<void> }) {
  const go = useFlowflyGo()
  const [cancel, cancelling] = useAsyncAction(getFlowflyErrorMessage)
  const [unban, unbanning] = useAsyncAction(getSafetyErrorMessage)

  return (
    <RecordTabs
      storageId="pomodoro-flowfly-room-lists"
      icon={<ActivityIcon />}
      title="Activity"
      tabs={[
        {
          key: "reports",
          name: "Reports",
          count: detail.reports.length || undefined,
          lines: (
            <div className="grid grid-cols-[minmax(0,1fr)] gap-2">
              <RecordRows
                empty="No reports yet."
                rows={detail.reports.map((report) => ({
                  id: report.id,
                  tab: "reports",
                  search: { status: "all" },
                  main: report.reason,
                  meta: `${REPORT_STATUS_LABELS[report.status] ?? report.status} · ${report.reporterName ?? "Signed-out reader"} · ${formatDateTime(report.createdAt)}`,
                }))}
              />
              {detail.reports.length ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="justify-self-start"
                  onClick={() => go("reports", { q: roomName, status: "all" })}
                >
                  Show all its reports
                </Button>
              ) : null}
            </div>
          ),
        },
        {
          key: "invites",
          name: "Invites",
          count: detail.invites.length || undefined,
          lines: (
            <RecordRows
              empty="No invites yet."
              rows={detail.invites.map((invite) => ({
                id: invite.id,
                tab: "invites",
                main: invite.email,
                meta: `${INVITE_STATUS_LABELS[invite.status] ?? invite.status} · ${formatDateTime(invite.createdAt)}`,
                end:
                  invite.status === "queued" ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      disabled={cancelling}
                      aria-label={`Cancel the invite to ${invite.email}`}
                      onClick={() =>
                        void cancel(async () => {
                          await cancelPomodoroInvites([invite.id])
                          await onChanged()
                        })
                      }
                    >
                      <MailXIcon className="size-4" />
                    </Button>
                  ) : undefined,
              }))}
            />
          ),
        },
        {
          key: "bans",
          name: "Bans",
          count: detail.bans.length || undefined,
          lines: detail.bans.length ? (
            <ul className="grid grid-cols-[minmax(0,1fr)] gap-2">
              {detail.bans.map((ban) => (
                <li key={ban.id} className="flex min-w-0 items-center gap-2">
                  <span className="grid min-w-0 flex-1 gap-0.5">
                    <MemberName id={ban.userId} name={ban.name} className="text-sm" />
                    <span className="truncate pl-6.5 text-xs text-muted-foreground">Banned {formatDateTime(ban.createdAt)}</span>
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    disabled={unbanning}
                    aria-label={`Unban ${ban.name}`}
                    onClick={() =>
                      void unban(async () => {
                        await liftPomodoroSafety("bans", [ban.id])
                        await onChanged()
                      })
                    }
                  >
                    <UndoIcon className="size-4" />
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">No room bans yet.</p>
          ),
        },
      ]}
    />
  )
}

type ChatLine = AdminRoomChat["messages"][number]

/** Delete for one line of a room's chat, on the room and on Needs you. */
export const deleteLineAction = (line: { id: string; name: string }, onDone: () => unknown): RecordAction => ({
  tick: "delete",
  label: "Delete the message",
  short: "Delete",
  icon: Trash2Icon,
  destructive: true,
  view: (dropdown) => (
    <ActionQuestion
      {...dropdown}
      title={`Delete ${line.name}'s message?`}
      description={'The room shows "Message removed" in its place. The words stay on record for reports.'}
      confirmLabel="Delete"
      destructive
      describeError={getSafetyErrorMessage}
      work={async () => {
        await deletePomodoroMessages([line.id])
        await onDone()
      }}
    />
  ),
})

/**
 * The room's whole chat as a card (admin task 05), drawn like the room's own:
 * oldest at the top, names and times, removed lines greyed with who removed
 * them. A held line can be let through; each line can be deleted, and its
 * writer warned or suspended.
 */
function RoomChatCard({ roomId, onChanged }: { roomId: string; onChanged: () => Promise<void> }) {
  const { data: chat, error, retry } = useLoad(() => loadPomodoroRoomChat(roomId), getSafetyErrorMessage, { keys: [roomId] })
  const [run, releasing] = useAsyncAction(getSafetyErrorMessage)
  const afterChange = async () => {
    retry()
    await onChanged()
  }
  const held = chat ? chat.messages.filter((message) => message.heldAt && !message.deletedAt).length : 0
  const actionsOf = (line: ChatLine): RecordAction[] => {
    const writer = { id: line.userId, name: line.authorName }
    return [
      warnAction(writer, afterChange, `Warn ${line.authorName}`),
      suspendAction(writer, afterChange, "Suspend from rooms"),
      deleteLineAction({ id: line.id, name: line.authorName }, afterChange),
    ]
  }

  return (
    <PanelCard
      storageId="pomodoro-flowfly-room-chat"
      icon={<MessagesSquareIcon />}
      title="Chat"
      meta={chat ? (held ? `${held.toLocaleString()} held` : chat.messages.length ? chat.messages.length.toLocaleString() : undefined) : undefined}
    >
      {error ? (
        <ErrorRow message={error} onRetry={retry} />
      ) : !chat ? (
        <LoadingRow label="Loading the chat…" />
      ) : chat.messages.length === 0 ? (
        <p className="text-sm text-muted-foreground">No messages yet.</p>
      ) : (
        <ScrollArea className="max-h-[28rem]" viewportClassName="max-h-[28rem]">
          <ol className="flex flex-col gap-1 pr-2">
            {chat.capped ? <li className="pb-2 text-xs text-muted-foreground">The newest 500 messages.</li> : null}
            {chat.messages.map((message) => {
              const removed = Boolean(message.deletedAt)
              return (
                <li key={message.id} className="flex items-start gap-2 rounded-md py-1.5">
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <p className="flex flex-wrap items-baseline gap-x-2 text-xs text-muted-foreground">
                      <span className="text-sm font-semibold text-foreground">{message.broadcast ? "Flowfly" : message.authorName}</span>
                      <time dateTime={new Date(message.createdAt).toISOString()}>{formatDateTime(message.createdAt)}</time>
                      {message.broadcast ? <Badge variant="secondary">Pinned in every live room</Badge> : null}
                      {message.heldAt && !removed ? <StatusLabel tone="waiting">Held</StatusLabel> : null}
                      {removed ? <span>{message.removedBy === "admin" ? "Removed by an admin" : "Removed by the host"}</span> : null}
                    </p>
                    <p className={cn("text-sm break-words", removed && "text-muted-foreground line-through")}>{message.body}</p>
                  </div>
                  <div className="flex shrink-0 items-center">
                    {message.heldAt && !removed ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={releasing}
                        aria-label={`Let the message from ${message.authorName} through`}
                        onClick={() =>
                          void run(async () => {
                            await releasePomodoroMessages([message.id])
                            await afterChange()
                          })
                        }
                      >
                        <CheckIcon className="size-4" />
                      </Button>
                    ) : null}
                    {removed || message.broadcast ? null : <LineMenu label={`More for ${message.authorName}'s message`} actions={actionsOf(message)} />}
                  </div>
                </li>
              )
            })}
          </ol>
        </ScrollArea>
      )}
    </PanelCard>
  )
}
