import { CheckIcon, CircleDotIcon, ClockIcon, DoorOpenIcon, ListChecksIcon, MessageSquareTextIcon } from "lucide-react"

import { shortName } from "@/lib/pomodoro/short-name"
import { MemberName } from "@/components/pomodoro/admin-member-name"
import { decideReports } from "@/components/pomodoro/admin-reports-dashboard"
import { useFlowflyTab } from "@/components/pomodoro/flowfly/flowfly-context"
import { deletesOf, FlowflyList, useFlowflyGo, useFlowflyList } from "@/components/pomodoro/flowfly/flowfly-list"
import { DateFact, Fact, FlowflyRecord, PersonFact } from "@/components/pomodoro/flowfly/flowfly-record"
import { decideActions, describeReportDeletion, reportActions, reportReason, ReportRecord, type Decision } from "@/components/pomodoro/flowfly/report-record"
import { deleteLineAction } from "@/components/pomodoro/flowfly/room-record"
import { suspendAction, warnAction } from "@/components/pomodoro/flowfly/safety-actions"
import { approveShares } from "@/components/pomodoro/flowfly/share-actions"
import { approveAction, describeUploadDeletion, uploadActions, UploadRecord } from "@/components/pomodoro/flowfly/upload-record"
import { OpeningRecord } from "@/components/crm/record-frame"
import { PanelCard } from "@/components/shared/panel-card"
import type { RecordAction } from "@/components/shared/record-footer"
import { STATUS_DOT } from "@/components/shared/status-label"
import { NoneCell } from "@/components/shared/table-cells"
import { WaitingLabel } from "@/components/shared/three-panel/requests-list"
import { deletePomodoroReports } from "@/lib/api/pomodoro/admin"
import { releasePomodoroMessages } from "@/lib/api/pomodoro/admin-safety"
import { deletePomodoroUploads } from "@/lib/api/pomodoro/admin-uploads-tags"
import { getFlowflyErrorMessage, type FlowflyNeed } from "@/lib/api/pomodoro/flowfly"
import type { BulkChange } from "@/lib/bulk-change"
import { useLoad } from "@/lib/hooks/use-load"
import type { NeedSortColumn } from "@/lib/pomodoro/admin-lists"
import { loadFlowflyRow, type FlowflyDataOf } from "@/lib/pomodoro/flowfly-load"

const KINDS: Record<FlowflyNeed["kind"], string> = { report: "Report", share: "File to approve", held: "Held message" }

/** What a row is called: why it was reported, the file's name, or what the held message says. */
export const needName = (need: FlowflyNeed) =>
  need.kind === "report" ? reportReason(need.topic, need.words) : need.kind === "share" ? (need.name ?? "A shared file") : need.words

/** What it is and where: "Report · Deep work". */
export const needLine = (need: FlowflyNeed) => [KINDS[need.kind], need.roomName].filter(Boolean).join(" · ")

/**
 * Safety → Needs you: reports to decide, shared files to approve and held chat
 * messages as one list, the longest wait first and orange after three days
 * (Tyler's pick "One tab in Safety", 1 Jan 2027). Answering one takes it off
 * the list and opens the next. Nothing is answered for several at once, because
 * each has to be read first.
 */
export function FlowflyNeeds({ data }: { data: FlowflyDataOf<"needs"> }) {
  const go = useFlowflyGo()
  const state = useFlowflyList<FlowflyNeed>({
    noun: { one: "item", many: "items" },
    rows: data.list.rows,
    nameOf: needName,
    read: (id) => loadFlowflyRow("needs", id),
    describeError: getFlowflyErrorMessage,
  })
  const { list, work } = state

  /** Answers one, which then leaves the list. */
  const answer = (need: FlowflyNeed, job: () => Promise<BulkChange>) =>
    void work.run(() => list.changeMany([need.id], job, { leave: true }))
  const approve = (need: FlowflyNeed) => answer(need, () => approveShares([need.id]))
  const decide = (need: FlowflyNeed, decision: Decision) => answer(need, () => decideReports([need.id], decision))
  /** After something done in a dropdown that may have taken it off the list. */
  const gone = (need: FlowflyNeed) => () => (list.openId === need.id ? list.answered() : work.refresh())

  const reports = deletesOf(state, {
    run: deletePomodoroReports,
    label: "Delete report",
    ask: () => "Delete this report?",
    describe: (_rows, count) => describeReportDeletion(count),
  })
  const files = deletesOf(state, { run: deletePomodoroUploads, describe: (_rows, count) => describeUploadDeletion([], count) })
  const common = (need: FlowflyNeed) => ({ act: (job: () => Promise<unknown>) => work.act(need.id, job), go })

  const heldActions = (need: FlowflyNeed): RecordAction[] => {
    const writer = need.personId ? { id: need.personId, name: need.personName ?? "this person" } : null
    const { roomId } = need
    return [
      {
        tick: "release",
        label: "Let through",
        icon: CheckIcon,
        // The answer a held line waits for, so it always has its button.
        pinned: true,
        primary: true,
        act: () =>
          answer(need, async () => {
            await releasePomodoroMessages([need.id])
            return { done: [need.id], same: [], kept: [] }
          }),
      },
      ...(roomId ? [{ tick: "room", label: "Open the room", short: "Room", icon: DoorOpenIcon, act: () => go("rooms", { open: roomId, phase: "all" }) }] : []),
      ...(writer
        ? [
            warnAction(writer, () => work.refresh(), `Warn ${writer.name}`),
            suspendAction(writer, () => work.refresh(), `Suspend ${writer.name}`),
          ]
        : []),
      deleteLineAction({ id: need.id, name: need.personName ?? "this person" }, gone(need)),
    ]
  }
  /** What a row offers before its whole record is read. */
  const actionsOf = (need: FlowflyNeed): RecordAction[] =>
    need.kind === "held" ? heldActions(need) : need.kind === "share" ? [approveAction(() => approve(need)), files.one(need)] : [...decideActions((decision) => decide(need, decision)), reports.one(need)]

  return (
    <FlowflyList<FlowflyNeed, NeedSortColumn>
      state={state}
      title="Needs you"
      icon={ListChecksIcon}
      total={data.list.total}
      pageSize={data.pageSize}
      searchLabel={null}
      words={["what", "who", "since"]}
      main={{ key: "what", label: "What needs you", cell: (need) => ({ name: needName(need), line: needLine(need) }) }}
      columns={[
        {
          key: "who",
          label: "From",
          className: "hidden md:hidden @2xl:table-cell",
          cell: (need) =>
            need.personName ? (
              <MemberName id={need.personId} name={need.personName} email={need.personEmail} />
            ) : need.kind === "report" ? (
              "Signed-out reader"
            ) : (
              <NoneCell />
            ),
        },
        { key: "since", label: "Waiting", className: "md:hidden @lg:table-cell", cell: (need) => <WaitingLabel since={need.since} /> },
      ]}
      actions={actionsOf}
      rowIcons={["approve", "release", "resolve", "dismiss"]}
      record={(need) =>
        need.kind === "held" ? (
          <HeldRecord key={need.id} need={need} actions={heldActions(need)} />
        ) : need.kind === "share" ? (
          <WholeRecord key={need.id} noun="upload" read={() => loadFlowflyRow("uploads", need.id)} onGone={list.skip}>
            {(row) => (
              <UploadRecord
                row={row}
                actions={uploadActions(row, {
                  ...common(need),
                  onDone: gone(need),
                  approve: () => approve(need),
                  remove: files.one(need),
                })}
              />
            )}
          </WholeRecord>
        ) : (
          <WholeRecord key={need.id} noun="report" read={() => loadFlowflyRow("reports", need.id)} onGone={list.skip}>
            {(row) => (
              <ReportRecord
                row={row}
                actions={reportActions(row, {
                  ...common(need),
                  // A warning leaves the report where it is, still to be decided.
                  onDone: () => work.refresh(),
                  decide: (decision) => decide(need, decision),
                  remove: reports.one(need),
                })}
              />
            )}
          </WholeRecord>
        )
      }
      empty="Nothing needs you right now."
    />
  )
}

/** Reads the record behind a row, which holds more than the row does. */
function WholeRecord<Row>({
  noun,
  read,
  onGone,
  children,
}: {
  noun: string
  read: () => Promise<Row | null>
  onGone: () => void
  children: (row: Row) => React.ReactNode
}) {
  const { loaded } = useFlowflyTab()
  const { data, error, retry } = useLoad(async () => ({ row: await read() }), getFlowflyErrorMessage, { keys: [loaded] })
  if (data?.row) return children(data.row)
  return (
    <OpeningRecord
      title="Needs you"
      icon={<ListChecksIcon aria-hidden />}
      noun={noun}
      error={error}
      onRetry={retry}
      gone={Boolean(data)}
      onGone={onGone}
    />
  )
}

/** A chat message held back by the filter: what it says, who wrote it and the room it waits in. */
function HeldRecord({ need, actions }: { need: FlowflyNeed; actions: RecordAction[] }) {
  return (
    <FlowflyRecord
      kind="held"
      noun="message"
      avatar={<MessageSquareTextIcon aria-hidden />}
      title={shortName(need.words, 80)}
      line={needLine(need)}
      status={{ label: "Held until you decide", dot: STATUS_DOT.waiting }}
      defaults={["release", "delete"]}
      actions={actions}
      cards={
        <PanelCard storageId="pomodoro-flowfly-held-words" icon={<MessageSquareTextIcon />} title="The message">
          <p className="text-sm whitespace-pre-wrap wrap-anywhere">{need.words}</p>
        </PanelCard>
      }
    >
      <Fact icon={<CircleDotIcon />} label="Status" value="Held until you decide" />
      <PersonFact label="Written by" id={need.personId} name={need.personName} email={need.personEmail} />
      <Fact icon={<DoorOpenIcon />} label="Room" value={need.roomName} />
      <Fact icon={<ClockIcon />} label="Waiting" value={<WaitingLabel since={need.since} />} />
      <DateFact label="Held" value={need.since} />
    </FlowflyRecord>
  )
}
