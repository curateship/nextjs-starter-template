import * as React from "react"

import { ChoiceViews } from "@/components/project/choice-views"
import { PersonAvatar, RoomNote, StatusDot } from "@/components/project/task-bits"
import { HandOverView, StuckView } from "@/components/project/task-questions"
import type { ActionView } from "@/components/shared/record-footer"
import { assignProjectTask, setStatus, type TaskCard } from "@/lib/api/project/tasks"
import { TASK_STATUSES, TASK_STATUS_LABEL, type TaskStatus } from "@/lib/project/rules"
import { assigneePatch, statusPatch } from "@/lib/project/shown-changes"
import { usePeopleRoom } from "@/lib/project/use-people-room"
import type { Change } from "@/lib/project/use-task-change"

/**
 * A task's status and who it is for, picked the same way from its Details and
 * from a table's cell. Stuck asks why, and handing it to somebody else asks
 * for a note, in the same dropdown.
 */

type Picker = {
  task: TaskCard
  change: Change
  busy?: boolean
  align?: "start" | "end"
  children: (open: boolean) => React.ReactElement
}

export function StatusChoices({ task, change, busy, align, children }: Picker) {
  return (
    <ChoiceViews
      label="Status"
      busy={busy}
      align={align}
      selected={task.status}
      options={TASK_STATUSES.map((status) => ({
        value: status,
        label: (
          <>
            <StatusDot status={status} />
            {TASK_STATUS_LABEL[status]}
          </>
        ),
        ask: status === "stuck" ? (dropdown) => <StuckView {...dropdown} task={task} change={change} /> : undefined,
      }))}
      onPick={(value) => {
        const status = value as TaskStatus
        void change(() => setStatus({ taskId: task.id, status, stuckReason: null }), statusPatch(status))
      }}
    >
      {children}
    </ChoiceViews>
  )
}

const NOBODY = "nobody"

export function AssigneeChoices({
  task,
  change,
  busy,
  align,
  people,
  myUserId,
  children,
}: Picker & {
  /** The project's members. */
  people: { id: string; name: string; avatarUrl?: string; title?: string | null }[]
  myUserId: string | undefined
}) {
  const [opened, setOpened] = React.useState(false)
  // Read as the list opens, never once per row of a table.
  const room = usePeopleRoom(opened)
  return (
    <ChoiceViews
      label="Assigned to"
      busy={busy}
      align={align}
      onOpen={() => setOpened(true)}
      selected={task.assignee?.id ?? NOBODY}
      options={[
        { value: NOBODY, label: "Nobody" },
        ...people.map((person) => ({
          value: person.id,
          label: (
            <>
              <PersonAvatar name={person.name} avatarUrl={person.avatarUrl} size="sm" />
              <span className="truncate">
                {person.id === myUserId ? `${person.name} (you)` : person.name}
                {person.title ? <span className="text-muted-foreground"> · {person.title}</span> : null}
                <RoomNote room={room[person.id]} />
              </span>
            </>
          ),
          ask:
            person.id === myUserId
              ? undefined
              : (dropdown: ActionView) => (
                  <HandOverView {...dropdown} task={task} change={change} person={person} myUserId={myUserId} />
                ),
        })),
      ]}
      // Taking it myself, or giving it to nobody, asks nothing.
      onPick={(value) => {
        const person = people.find((one) => one.id === value) ?? null
        void change(() => assignProjectTask({ taskId: task.id, assigneeUserId: person?.id ?? null }), assigneePatch(person, myUserId))
      }}
    >
      {children}
    </ChoiceViews>
  )
}
