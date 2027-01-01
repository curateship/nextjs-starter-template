import * as React from "react"

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { shortDayLabel } from "@/lib/project/days"
import { PROJECT_PACE_LABEL, type ProjectPace } from "@/lib/project/project-pace"
import { cn } from "@/lib/utils"

const PACE_DOT: Record<ProjectPace, string> = {
  on_track: "bg-green-600",
  slowing: "bg-amber-500",
  behind: "bg-red-500",
}

/**
 * "● Behind · 3 late": the project's status from its late tasks, its dot and
 * its word, never the colour alone. The count is left off while none are late.
 */
export function ProjectPaceMark({ pace, late, className }: { pace: ProjectPace; late: number; className?: string }) {
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-1.5", className)}>
      <span aria-hidden className={cn("inline-block size-2 shrink-0 rounded-full", PACE_DOT[pace])} />
      <span className="font-medium">{PROJECT_PACE_LABEL[pace]}</span>
      {late ? <span className="text-muted-foreground">· {late} late</span> : null}
    </span>
  )
}

/**
 * The status as its dot alone, beside the project's name in the left panel's
 * header (Tyler, 5 Nov 2026: "Remove the status and just place the dot
 * indicator here"). A click says it in words and lists the late tasks, each
 * opening on a click, so a phone reads it too (Shell look, part 66).
 */
export function ProjectPaceDot({
  pace,
  late,
  onOpenTask,
}: {
  pace: ProjectPace
  late: readonly { id: string; title: string; dueDate: string | null }[]
  onOpenTask: (taskId: string) => void
}) {
  const [open, setOpen] = React.useState(false)
  const words = late.length ? `${PROJECT_PACE_LABEL[pace]} · ${late.length} late` : PROJECT_PACE_LABEL[pace]
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <button
              type="button"
              aria-label={`Status: ${words}`}
              className="inline-flex size-6 shrink-0 items-center justify-center rounded-md outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span aria-hidden className={cn("size-2 rounded-full", PACE_DOT[pace])} />
            </button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent>{words}</TooltipContent>
      </Tooltip>
      <PopoverContent align="start" collisionPadding={8} className="grid w-[20.4rem] gap-0 p-0 text-sm">
        <p className="flex min-h-12 items-center border-b px-3">
          <ProjectPaceMark pace={pace} late={late.length} />
        </p>
        {late.length ? (
          <ScrollArea viewportClassName="max-h-72">
            <ul className="grid p-1.5">
              {late.map((task) => (
                <li key={task.id}>
                  <button
                    type="button"
                    className="flex min-h-9 w-full items-center gap-3 rounded-md px-1.5 text-left outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
                    onClick={() => {
                      setOpen(false)
                      onOpenTask(task.id)
                    }}
                  >
                    <span className="min-w-0 flex-1 truncate">{task.title}</span>
                    {task.dueDate ? <span className="shrink-0 text-destructive">{shortDayLabel(task.dueDate)}</span> : null}
                  </button>
                </li>
              ))}
            </ul>
          </ScrollArea>
        ) : (
          <p className="p-3 text-muted-foreground">No task is late.</p>
        )}
      </PopoverContent>
    </Popover>
  )
}
