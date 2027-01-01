import * as React from "react"
import { Link } from "@tanstack/react-router"
import {
  AlarmClockIcon,
  BellRingIcon,
  CalendarIcon,
  CircleDotIcon,
  ClipboardCheckIcon,
  FlagIcon,
  HourglassIcon,
  LinkIcon,
  MoonIcon,
  PlayIcon,
  Repeat2Icon,
  SignalIcon,
  UserIcon,
  UsersIcon,
} from "lucide-react"

import { DayLine, LineNote, TickLine } from "@/components/project/record-lines"
import { DayOffNote, DueMovesMark, PersonAvatar, StatusDot } from "@/components/project/task-bits"
import { AssigneeChoices, StatusChoices } from "@/components/project/task-choices"
import { TaskLinkField } from "@/components/project/task-link"
import { RepeatField, WaitingOnField } from "@/components/project/task-plan-fields"
import {
  PROPERTY_LINK,
  PropertyBoxRow,
  PropertyButton,
  PropertyFact,
  PropertyLong,
  PropertyMenuRow,
  PropertyRows,
} from "@/components/shared/property-rows"
import { RecordDetails } from "@/components/shared/record-details"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { setProjectTaskLink } from "@/lib/api/project/linked-records"
import { setReminder } from "@/lib/api/project/planning"
import { saveTaskMilestone } from "@/lib/api/project/projects"
import { saveTask, setTaskNeedsReview, type TaskCard, type TaskDetail } from "@/lib/api/project/tasks"
import { plural } from "@/lib/format/plural"
import { useSyncedDraft } from "@/lib/hooks/use-synced-draft"
import { isOverdue, localTimeOf, momentOnDay } from "@/lib/project/dates"
import { clockLabel, dayLabel } from "@/lib/project/days"
import { dayOffNote } from "@/lib/project/days-off"
import { LINKED_APP_INFO } from "@/lib/project/linked-records"
import { DUE_MOVED_MANY, TASK_PRIORITIES, TASK_PRIORITY_LABEL, TASK_STATUS_LABEL, type TaskPriority, isOpenStatus } from "@/lib/project/rules"
import { REPEAT_LABEL } from "@/lib/project/task-words"
import { useDaysOff } from "@/lib/project/use-days-off"
import type { Change } from "@/lib/project/use-task-change"

/** The Milestone line's "No milestone". */
const NO_MILESTONE = "none"

/**
 * An open task's first card: every field it has, one line each, in Tyler's
 * order of 1 Jan 2027 (Shell look, part 1). A click on a line changes it, and
 * each saves by itself. They were behind the ⋮ in the header before.
 */
export function TaskDetails({
  detail,
  myUserId,
  change,
  busy,
}: {
  detail: TaskDetail
  myUserId: string
  change: Change
  busy: boolean
}) {
  const { task } = detail
  const readOnly = detail.archived
  const daysOff = useDaysOff()
  const open = isOpenStatus(task.status)
  const dayOff = open ? dayOffNote(daysOff, task.dueDate, task.assignee) : null
  const overdue = isOverdue(task.dueDate, task.status, task.dueAt)
  const milestone = detail.milestones.find((one) => one.id === detail.milestoneId)
  const waits = detail.waitingOn.length
  const holding = detail.holdingUp

  const status = {
    icon: <CircleDotIcon />,
    label: "Status",
    value: (
      <span className="inline-flex min-w-0 items-center gap-2">
        {/* At the narrowest the word needs the dot's room. */}
        <span className="contents @max-[5.5rem]/details:hidden">
          <StatusDot status={task.status} />
        </span>
        <span className="truncate">{TASK_STATUS_LABEL[task.status]}</span>
      </span>
    ),
  }
  const assignee = {
    icon: <UserIcon />,
    label: "Assigned to",
    tone: task.assignee ? undefined : ("empty" as const),
    value: task.assignee ? (
      <span className="inline-flex min-w-0 items-center gap-2">
        <PersonAvatar name={task.assignee.name} avatarUrl={task.assignee.avatarUrl} className="size-5 shrink-0" />
        <span className="truncate">
          {task.assignee.name}
          {task.assignee.id === myUserId ? " (you)" : ""}
        </span>
      </span>
    ) : (
      "Nobody"
    ),
  }
  const repeat = {
    icon: <Repeat2Icon />,
    label: "Repeat",
    tone: task.repeat ? undefined : ("empty" as const),
    value: task.repeat ? REPEAT_LABEL[task.repeat.every] : "Doesn't repeat",
  }

  return (
    <RecordDetails storageId="project-task-details">
      <PropertyRows>
        {readOnly ? (
          <PropertyFact {...status} />
        ) : (
          <StatusChoices task={task} change={change} busy={busy} align="end">
            {(shown) => <PropertyButton {...status} busy={busy} open={shown} />}
          </StatusChoices>
        )}
        {readOnly ? <LineNote>The project is archived, so this task can't change.</LineNote> : null}
        {task.review.waiting && !detail.canReview ? (
          <LineNote>{task.review.reviewer?.name ?? "The reviewer"} checks it before it's confirmed.</LineNote>
        ) : null}
        {detail.thanked && task.assignee ? <LineNote>You thanked {task.assignee.name}.</LineNote> : null}

        {readOnly ? (
          <PropertyFact {...assignee} />
        ) : (
          <AssigneeChoices task={task} people={detail.assignable} myUserId={myUserId} change={change} busy={busy} align="end">
            {(shown) => <PropertyButton {...assignee} busy={busy} open={shown} />}
          </AssigneeChoices>
        )}
        {task.waiting && task.assignee?.id !== myUserId ? (
          <LineNote>
            Hasn't accepted it yet.
            {task.handoverNote ? ` Note from ${task.assignedBy?.name ?? "whoever handed it out"}: ${task.handoverNote}` : ""}
          </LineNote>
        ) : null}
        {!task.assignee && task.formerAssigneeName ? (
          <LineNote>Was assigned to {task.formerAssigneeName}, who is no longer on the project.</LineNote>
        ) : null}

        {readOnly ? (
          <PropertyFact icon={<SignalIcon />} label="Priority" value={TASK_PRIORITY_LABEL[task.priority]} />
        ) : (
          <PropertyMenuRow
            icon={<SignalIcon />}
            label="Priority"
            value={TASK_PRIORITY_LABEL[task.priority]}
            busy={busy}
            selected={task.priority}
            options={TASK_PRIORITIES.map((priority) => ({ value: priority, label: TASK_PRIORITY_LABEL[priority] }))}
            onPick={(value) => {
              const priority = value as TaskPriority
              void change(() => saveTask({ taskId: task.id, priority }), { priority })
            }}
          />
        )}

        <DayLine
          icon={<PlayIcon />}
          label="Start day"
          day={task.startDate}
          clearLabel="Clear the start day"
          readOnly={readOnly}
          busy={busy}
          onPick={(startDate) => void change(() => saveTask({ taskId: task.id, startDate }), { startDate })}
        />
        <DayLine
          icon={<CalendarIcon />}
          label="Due date"
          day={task.dueDate}
          tone={overdue ? "wrong" : undefined}
          clearLabel="Clear the due date"
          readOnly={readOnly}
          busy={busy}
          // A new date drops the "Due by" time, as the server does.
          onPick={(dueDate) => void change(() => saveTask({ taskId: task.id, dueDate }), { dueDate, dueAt: null })}
        />
        {dayOff || (open && task.dueMoves >= DUE_MOVED_MANY) ? (
          <LineNote>
            <div className="grid justify-items-start gap-1.5">
              <DueMovesMark moves={task.dueMoves} status={task.status} />
              <DayOffNote note={dayOff} />
            </div>
          </LineNote>
        ) : null}
        {task.dueDate ? <DueByLine task={task} readOnly={readOnly} busy={busy} change={change} /> : null}
        {readOnly ? null : (
          <DayLine
            icon={<BellRingIcon />}
            label="Remind me"
            day={detail.myReminder}
            clearLabel="No reminder"
            tip="On the day you pick, at your check-in time, you get a notice in the bell. Only you see it."
            busy={busy}
            onPick={(day) => void change(() => setReminder(task.id, day))}
          />
        )}

        {detail.milestones.length === 0 ? null : readOnly ? (
          <PropertyFact icon={<FlagIcon />} label="Milestone" value={milestone?.name ?? "None"} tone={milestone ? undefined : "empty"} />
        ) : (
          <PropertyMenuRow
            icon={<FlagIcon />}
            label="Milestone"
            value={milestone?.name ?? "None"}
            tone={milestone ? undefined : "empty"}
            busy={busy}
            selected={detail.milestoneId ?? NO_MILESTONE}
            options={[
              { value: NO_MILESTONE, label: "No milestone" },
              ...detail.milestones.map((one) => ({
                value: one.id,
                label: one.dueDate ? `${one.name} · ${dayLabel(one.dueDate)}` : one.name,
              })),
            ]}
            onPick={(value) => void change(() => saveTaskMilestone(task.id, value === NO_MILESTONE ? null : value))}
          />
        )}

        {readOnly ? (
          <PropertyFact {...repeat} />
        ) : (
          <PropertyBoxRow {...repeat}>
            <RepeatField taskId={task.id} repeat={task.repeat} dueDate={task.dueDate} disabled={busy} change={change} />
          </PropertyBoxRow>
        )}
        <DayLine
          icon={<MoonIcon />}
          label="Snooze until"
          day={task.snoozedUntil}
          clearLabel="Wake it now"
          tip="Out of the check-in and My tasks until the morning of that day."
          readOnly={readOnly}
          busy={busy}
          onPick={(snoozedUntil) => void change(() => saveTask({ taskId: task.id, snoozedUntil }))}
        />
        <PropertyBoxRow
          icon={<HourglassIcon />}
          label="Waiting on"
          value={waits ? `${waits} ${plural(waits, "task")}` : "Nothing"}
          tone={waits ? undefined : "empty"}
        >
          <WaitingOnField detail={detail} disabled={readOnly || busy} change={change} />
        </PropertyBoxRow>
        {holding.tasks.length || holding.elsewhere ? (
          <PropertyLong icon={<UsersIcon />} label="Holding up" tip="Tasks that wait for this one.">
            {holding.tasks.map((other) => (
              <Link
                key={other.id}
                to="/projects/$projectId"
                params={{ projectId: other.projectId }}
                search={{ task: other.id }}
                className={PROPERTY_LINK}
              >
                {other.title}
              </Link>
            ))}
            {holding.elsewhere ? (
              <span className="text-muted-foreground">
                {holding.elsewhere} {plural(holding.elsewhere, "task")} in another project
              </span>
            ) : null}
          </PropertyLong>
        ) : null}

        {detail.canAskForReview ? (
          <TickLine
            icon={<ClipboardCheckIcon />}
            label="Needs review"
            tip="When it's marked Done, you get a notice and check it. It still counts as Done meanwhile."
            checked={task.review.needed}
            disabled={readOnly || busy}
            onChange={(needed) =>
              void change(() => setTaskNeedsReview(task.id, needed), { review: { ...task.review, needed } })
            }
          />
        ) : task.review.needed && task.review.reviewer ? (
          <PropertyFact
            icon={<ClipboardCheckIcon />}
            label="Needs review"
            value={task.review.reviewer.name}
            tip={`${task.review.reviewer.name} checks it once it's Done.`}
          />
        ) : null}
        {detail.canSetLink ? (
          <PropertyBoxRow
            icon={<LinkIcon />}
            label="Video or Promo"
            value={detail.link ? LINKED_APP_INFO[detail.link.app].record : "None"}
            tone={detail.link ? undefined : "empty"}
          >
            <TaskLinkField detail={detail} onSave={(address) => change(() => setProjectTaskLink(task.id, address))} />
          </PropertyBoxRow>
        ) : null}
      </PropertyRows>
    </RecordDetails>
  )
}

/**
 * The optional time a task is due by on its due date, on the reader's own
 * clock. It saves when the box is left or Enter is pressed, and Clear makes the
 * task due all day again.
 */
function DueByLine({ task, readOnly, busy, change }: { task: TaskCard; readOnly: boolean; busy: boolean; change: Change }) {
  const id = React.useId()
  const saved = task.dueAt ? localTimeOf(task.dueAt) : ""
  const [time, setTime] = useSyncedDraft(saved)
  const look = {
    icon: <AlarmClockIcon />,
    label: "Due by",
    value: task.dueAt ? clockLabel(saved) : "None",
    tone: task.dueAt ? undefined : ("empty" as const),
  }
  if (readOnly) return <PropertyFact {...look} />
  const save = (dueAt: string | null) => void change(() => saveTask({ taskId: task.id, dueAt }), { dueAt })
  function leave() {
    if (time !== saved) save(time ? momentOnDay(task.dueDate!, time) : null)
  }
  return (
    <PropertyBoxRow {...look}>
      <div className="grid gap-2">
        <Label htmlFor={id}>Due by</Label>
        <div className="flex flex-wrap items-center gap-2">
          <Input
            id={id}
            type="time"
            className="w-32"
            value={time}
            disabled={busy}
            onChange={(event) => setTime(event.target.value)}
            onBlur={leave}
            onKeyDown={(event) => {
              if (event.key === "Enter") leave()
            }}
          />
          {task.dueAt ? (
            <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => save(null)}>
              Clear
            </Button>
          ) : null}
        </div>
      </div>
    </PropertyBoxRow>
  )
}
