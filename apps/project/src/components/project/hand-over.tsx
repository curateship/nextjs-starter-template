import * as React from "react"
import { useRouter } from "@tanstack/react-router"

import { PersonAvatar, RoomNote } from "@/components/project/task-bits"
import { FormButtons } from "@/components/shared/clicked-dropdown"
import { DropdownView } from "@/components/shared/dropdown-view"
import type { ActionView } from "@/components/shared/record-footer"
import { Button } from "@/components/ui/button"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { handOverAll, type HandOverOutcome } from "@/lib/api/project/team-running"
import type { TeamMemberRow } from "@/lib/api/project/teams"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { getProjectErrorMessage } from "@/lib/project/errors"
import { LIMITS } from "@/lib/project/rules"
import { useTeamId } from "@/lib/project/team-scope"
import { usePeopleRoom } from "@/lib/project/use-people-room"

/**
 * Hands every open task of one person to someone else, for when they leave
 * or go away. Tasks in projects the receiver isn't on are left with nobody
 * assigned (Tyler's choice: nobody is added to a project), and the dropdown
 * lists them with the reason. The receiver gets one notice with the count.
 */
export function HandOverView({
  from,
  members,
  back,
  onLeave,
  onClose,
}: ActionView & { from: Pick<TeamMemberRow, "userId" | "name">; members: TeamMemberRow[] }) {
  const teamId = useTeamId()
  const router = useRouter()
  const [to, setTo] = React.useState("")
  const [note, setNote] = React.useState("")
  const [missing, setMissing] = React.useState(false)
  const [outcome, setOutcome] = React.useState<HandOverOutcome | null>(null)
  const room = usePeopleRoom(true)
  const [run, busy] = useAsyncAction(getProjectErrorMessage)
  const others = members.filter((member) => member.userId !== from.userId)
  const receiver = others.find((member) => member.userId === to)

  async function handOver() {
    if (!receiver) return setMissing(true)
    const ok = await run(async () => {
      setOutcome(await handOverAll(from.userId, receiver.userId, note.trim() || null, teamId))
    })
    if (ok) await router.invalidate()
  }

  if (outcome) {
    const leftProjects = new Set(outcome.left.map((task) => task.projectName)).size
    return (
      <DropdownView
        back={back}
        title="Handed over"
        onLeave={onLeave}
        footer={
          <Button type="button" size="sm" onClick={onClose}>
            Done
          </Button>
        }
      >
        <div className="grid gap-3 text-sm">
          <p>
            {outcome.handed.length === 0
              ? "No tasks were handed over."
              : `${outcome.handed.length} ${outcome.handed.length === 1 ? "task" : "tasks"} handed to ${receiver?.name ?? "them"}. They got one notice.`}
          </p>
          {outcome.left.length ? (
            <div className="grid gap-1">
              <p className="font-medium">
                Left with nobody assigned, because {receiver?.name ?? "they"} isn't on{" "}
                {leftProjects > 1 ? "these projects" : "the project"}:
              </p>
              <ul className="grid gap-1 text-muted-foreground">
                {outcome.left.map((task) => (
                  <li key={task.id} className="break-words">
                    {task.title} · {task.projectName}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </DropdownView>
    )
  }
  return (
    <DropdownView
      back={back}
      title={`Hand over ${from.name}'s tasks`}
      tip="Every task of theirs that isn't Done goes to the person you pick, who has to accept each one. Tasks in projects they aren't on are left with nobody assigned."
      dirty={Boolean(to || note.trim())}
      busy={busy}
      onLeave={onLeave}
      onSubmit={() => void handOver()}
      footer={<FormButtons submitLabel="Hand over tasks" busy={busy} onCancel={onLeave} />}
    >
      <div className="grid gap-2">
        <FieldLabel htmlFor="hand-over-to">Hand them to</FieldLabel>
        <Select
          value={to}
          onValueChange={(next) => {
            setTo(next)
            setMissing(false)
          }}
        >
          <SelectTrigger
            id="hand-over-to"
            className="w-full"
            aria-invalid={missing || undefined}
            aria-describedby={missing ? "hand-over-wrong" : undefined}
          >
            <SelectValue placeholder="Pick a teammate" />
          </SelectTrigger>
          <SelectContent>
            {others.map((member) => (
              <SelectItem key={member.userId} value={member.userId}>
                <PersonAvatar name={member.name} avatarUrl={member.avatarUrl} />
                {member.name}
                {member.title ? ` · ${member.title}` : ""}
                <RoomNote room={room[member.userId]} />
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {missing ? (
          <p id="hand-over-wrong" role="alert" className="text-sm text-destructive">
            Pick who gets the tasks.
          </p>
        ) : null}
      </div>
      <div className="grid gap-2">
        <FieldLabel htmlFor="hand-over-note" hint="It goes with every task.">
          Note (optional)
        </FieldLabel>
        <Input
          id="hand-over-note"
          value={note}
          maxLength={LIMITS.handoverNote}
          placeholder="Ben is away until December"
          onChange={(event) => setNote(event.target.value)}
        />
      </div>
    </DropdownView>
  )
}
