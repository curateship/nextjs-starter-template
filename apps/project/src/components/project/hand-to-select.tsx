import * as React from "react"

import { RoomNote } from "@/components/project/task-bits"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import type { HandToPerson } from "@/lib/api/project/admin-dashboard"
import type { TaskCard } from "@/lib/api/project/tasks"
import { usePeopleRoom } from "@/lib/project/use-people-room"

/** Hand to on one row. Who has room is asked of the task's own team, as the list opens. */
export function HandToSelect({
  task,
  people,
  teamId,
  disabled,
  onPick,
}: {
  task: TaskCard
  people: HandToPerson[]
  teamId: string | undefined
  disabled: boolean
  onPick: (userId: string) => void
}) {
  const [open, setOpen] = React.useState(false)
  const room = usePeopleRoom(open, teamId)
  return (
    <Select value="" disabled={disabled} open={open} onOpenChange={setOpen} onValueChange={onPick}>
      <SelectTrigger aria-label={`Hand "${task.title}" to`} className="w-32">
        <SelectValue placeholder="Hand to" />
      </SelectTrigger>
      <SelectContent>
        {people.map((person) => (
          <SelectItem key={person.userId} value={person.userId}>
            {person.name}
            <RoomNote room={room[person.userId]} />
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
