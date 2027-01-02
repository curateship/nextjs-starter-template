import * as React from "react"

import { DueDayPicker } from "@/components/project/due-day-picker"
import { DayOffNote, ProjectDot } from "@/components/project/task-bits"
import { FormButtons } from "@/components/shared/clicked-dropdown"
import { DropdownView } from "@/components/shared/dropdown-view"
import type { ActionView } from "@/components/shared/record-footer"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  answerMoreTaskTime,
  askForMoreTaskTime,
  assignProjectTask,
  handBackProjectTask,
  reviewProjectTask,
  setStatus,
  type TaskCard,
  type TaskDetail,
} from "@/lib/api/project/tasks"
import { shortDayLabel } from "@/lib/project/days"
import { dayOffNote } from "@/lib/project/days-off"
import { PROJECT_ERRORS } from "@/lib/project/errors"
import { LIMITS } from "@/lib/project/rules"
import { assigneePatch, statusPatch } from "@/lib/project/shown-changes"
import { useDaysOff } from "@/lib/project/use-days-off"
import type { Change } from "@/lib/project/use-task-change"
import { showErrorToast } from "@/lib/toast/error-toast"

/**
 * What a task asks before it changes, each one view of the dropdown that was
 * clicked: a line of Details, the footer, a table's cell or a right-click.
 */

type Asked = ActionView & { task: TaskCard; change: Change }

/** One line of why, or with `optional` a note that may stay empty. */
export function ReasonView({
  back,
  onLeave,
  onClose,
  title,
  description,
  label,
  confirmLabel,
  optional = false,
  maxLength = LIMITS.reason,
  placeholder,
  missing = "Say in a line why.",
  save,
  children,
}: ActionView & {
  title: string
  description?: React.ReactNode
  label: string
  confirmLabel: string
  optional?: boolean
  maxLength?: number
  placeholder?: string
  /** Said when the line is needed and empty. */
  missing?: string
  /** Says itself why it was refused, and answers false. */
  save: (reason: string) => Promise<boolean>
  /** Above the line to type in. */
  children?: React.ReactNode
}) {
  const id = React.useId()
  const box = React.useRef<HTMLInputElement>(null)
  const [reason, setReason] = React.useState("")
  const [invalid, setInvalid] = React.useState(false)
  const [busy, setBusy] = React.useState(false)
  // After the back arrow has taken the keyboard, which it does as the view opens.
  React.useEffect(() => box.current?.focus(), [])

  async function confirm() {
    if (busy) return
    if (!optional && !reason.trim()) {
      setInvalid(true)
      box.current?.focus()
      return
    }
    setBusy(true)
    const ok = await save(reason.trim())
    setBusy(false)
    if (ok) onClose()
  }

  return (
    <DropdownView
      title={title}
      back={back}
      dirty={Boolean(reason.trim())}
      busy={busy}
      onLeave={onLeave}
      onSubmit={() => void confirm()}
      footer={<FormButtons submitLabel={confirmLabel} busy={busy} onCancel={onLeave} />}
    >
      {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
      {children}
      <div className="grid gap-2">
        <Label htmlFor={id}>{label}</Label>
        <Input
          ref={box}
          id={id}
          value={reason}
          maxLength={maxLength}
          placeholder={placeholder}
          aria-required={!optional || undefined}
          aria-invalid={invalid || undefined}
          onChange={(event) => {
            setReason(event.target.value)
            setInvalid(false)
          }}
        />
        {invalid ? (
          <p role="alert" className="text-sm text-destructive">
            {missing}
          </p>
        ) : null}
      </div>
    </DropdownView>
  )
}

export function StuckView({ task, change, ...dropdown }: Asked) {
  return (
    <ReasonView
      {...dropdown}
      title="Why is it stuck?"
      description="Whoever handed it out is told."
      label="Reason"
      confirmLabel="Mark Stuck"
      missing="Say in a line why the task is stuck."
      save={(reason) =>
        change(() => setStatus({ taskId: task.id, status: "stuck", stuckReason: reason }), statusPatch("stuck", reason), true)
      }
    />
  )
}

/** A note for the person a task goes to, and whether its due date is a day they have off. */
export function HandOverView({
  task,
  change,
  person,
  myUserId,
  ...dropdown
}: Asked & { person: { id: string; name: string; avatarUrl?: string }; myUserId: string | undefined }) {
  const daysOff = useDaysOff()
  return (
    <ReasonView
      {...dropdown}
      optional
      title={`Hand it to ${person.name}`}
      description="They are asked to accept it."
      label="Note"
      maxLength={LIMITS.handoverNote}
      placeholder="Client wants it by Thursday"
      confirmLabel="Hand over"
      save={(note) =>
        change(
          () => assignProjectTask({ taskId: task.id, assigneeUserId: person.id, note: note || null }),
          assigneePatch(person, myUserId, note || null),
          true
        )
      }
    >
      <DayOffNote note={dayOffNote(daysOff, task.dueDate, person)} />
    </ReasonView>
  )
}

export function HandBackView({ task, change, ...dropdown }: Asked) {
  return (
    <ReasonView
      {...dropdown}
      title={`Hand it back to ${task.assignedBy?.name ?? "them"}`}
      label="Why?"
      confirmLabel="Hand back"
      missing="Say in a line why you're handing it back."
      save={(reason) => change(() => handBackProjectTask(task.id, reason))}
    />
  )
}

export function SendBackView({ task, change, ...dropdown }: Asked) {
  return (
    <ReasonView
      {...dropdown}
      title="Send it back"
      description="It goes back to Doing."
      label="What still needs doing?"
      confirmLabel="Send back"
      missing="Say in a line what still needs doing."
      save={(reason) => change(() => reviewProjectTask({ taskId: task.id, action: "send_back", reason }))}
    />
  )
}

/** No to an ask for more time. */
export function KeepDateView({ task, change, askedBy, ...dropdown }: Asked & { askedBy: string }) {
  return (
    <ReasonView
      {...dropdown}
      optional
      title="Keep the date"
      description={`${askedBy} is told no, and it stays due${task.dueDate ? ` ${shortDayLabel(task.dueDate)}` : " as it is"}.`}
      label="Why not?"
      confirmLabel="Keep the date"
      save={(reason) => change(() => answerMoreTaskTime({ taskId: task.id, answer: "no", reason: reason || null }))}
    />
  )
}

/** A later day and one line of why, sent to whoever handed the task out, or the site admin when nobody did. */
export function AskTimeView({ back, onLeave, onClose, detail, change }: ActionView & { detail: TaskDetail; change: Change }) {
  const { task } = detail
  const id = React.useId()
  const first = detail.moreTime?.day ?? null
  const [day, setDay] = React.useState<string | null>(first)
  const [reason, setReason] = React.useState("")
  const [invalid, setInvalid] = React.useState<"day" | "reason" | null>(null)
  const [busy, setBusy] = React.useState(false)
  const answerer =
    task.assignedBy && task.assignedBy.id !== task.assignee?.id ? task.assignedBy.name : "The site admin"

  async function ask() {
    if (busy) return
    if (!day || (task.dueDate && day <= task.dueDate)) {
      setInvalid("day")
      return
    }
    if (!reason.trim()) {
      setInvalid("reason")
      return
    }
    setBusy(true)
    const ok = await change(() => askForMoreTaskTime({ taskId: task.id, day, reason: reason.trim() }))
    setBusy(false)
    if (ok) onClose()
  }

  return (
    <DropdownView
      title="Ask for more time"
      back={back}
      dirty={day !== first || Boolean(reason.trim())}
      busy={busy}
      onLeave={onLeave}
      onSubmit={() => void ask()}
      footer={<FormButtons submitLabel="Ask for more time" busy={busy} onCancel={onLeave} />}
    >
      <p className="text-sm text-muted-foreground">
        {task.dueDate ? `It's due ${shortDayLabel(task.dueDate)}. ` : ""}
        {answerer} gets a notice and says yes or no. The date only moves on a yes.
      </p>
      <div className="grid gap-2">
        <Label htmlFor={`${id}-day`}>New due date</Label>
        <DueDayPicker
          id={`${id}-day`}
          value={day}
          placeholder="Pick a later day"
          aria-invalid={invalid === "day"}
          onChange={(next) => {
            setDay(next)
            setInvalid(null)
          }}
        />
        {invalid === "day" ? (
          <p role="alert" className="text-sm text-destructive">
            {PROJECT_ERRORS.askForLaterDay}
          </p>
        ) : null}
      </div>
      <div className="grid gap-2">
        <Label htmlFor={`${id}-why`}>Why</Label>
        <Input
          id={`${id}-why`}
          value={reason}
          maxLength={LIMITS.reason}
          placeholder="Waiting on the client's photos"
          aria-invalid={invalid === "reason" || undefined}
          onChange={(event) => {
            setReason(event.target.value)
            setInvalid(null)
          }}
        />
        {invalid === "reason" ? (
          <p role="alert" className="text-sm text-destructive">
            Say in a line why it needs more time.
          </p>
        ) : null}
      </div>
    </DropdownView>
  )
}

/** The project a task moves to. `move` answers false when it was refused. */
export function MoveView({
  back,
  onLeave,
  onClose,
  detail,
  move,
}: ActionView & { detail: TaskDetail; move: (projectId: string) => Promise<boolean> }) {
  const { task, moveTargets } = detail
  const id = React.useId()
  const [target, setTarget] = React.useState(moveTargets[0]?.id ?? "")
  const [busy, setBusy] = React.useState(false)
  const chosen = moveTargets.find((project) => project.id === target)

  async function confirm() {
    if (busy) return
    // The button stays clickable, and a click with nothing picked says what is missing.
    if (!chosen) return showErrorToast("Pick a project to move it to.")
    setBusy(true)
    const ok = await move(chosen.id)
    setBusy(false)
    if (ok) onClose()
  }

  return (
    <DropdownView
      title="Move to project"
      back={back}
      busy={busy}
      onLeave={onLeave}
      onSubmit={() => void confirm()}
      footer={<FormButtons submitLabel="Move task" busy={busy} onCancel={onLeave} />}
    >
      <p className="text-sm text-muted-foreground">Its chat, files and history go with it.</p>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-2">
        <Label htmlFor={id}>Project</Label>
        <Select value={target} onValueChange={setTarget}>
          <SelectTrigger id={id} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {moveTargets.map((project) => (
              <SelectItem key={project.id} value={project.id}>
                <ProjectDot color={project.color} />
                {project.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {chosen && !chosen.keepsAssignee && task.assignee ? (
        <p className="text-sm text-muted-foreground">
          {task.assignee.name} isn't on {chosen.name}, so the task moves with nobody assigned.
        </p>
      ) : null}
    </DropdownView>
  )
}
