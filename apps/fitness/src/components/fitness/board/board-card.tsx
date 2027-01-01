import type * as React from "react"
import { useDraggable } from "@dnd-kit/core"
import { CheckIcon, Link2Icon, TriangleAlertIcon } from "lucide-react"

import { useCardLook } from "@/components/fitness/board/board-layout"
import { CARD_CLASS } from "@/components/fitness/board/part-cards"
import type { ProgramViewProps } from "@/components/fitness/dashboard/view-props"
import { useLongPress } from "@/components/fitness/use-long-press"
import { Checkbox } from "@/components/ui/checkbox"
import type { Exercise } from "@/lib/api/fitness/exercises"
import type { DayExercise, Idea } from "@/lib/api/fitness/programs"
import { measureOf } from "@/lib/fitness/calisthenics"
import { lightWeekWeight } from "@/lib/fitness/light-week"
import { formatWeight } from "@/lib/fitness/weights"
import { planWords, restWords, setWords } from "@/lib/fitness/words"
import { cn } from "@/lib/utils"

/** The open card: a stronger shadow and a small lift. In dark, where a shadow barely shows, a lighter grey too. */
export const OPEN_CARD_CLASS =
  "-translate-y-0.5 shadow-lg dark:bg-[color-mix(in_oklab,var(--foreground)_18%,var(--card))] dark:shadow-black/60"

/** What one exercise says on the Board: its name, the sets done, the plan, and last time's best set. */
export function CardWords({
  row,
  exercise,
  page,
  done,
  superset = false,
}: {
  row: DayExercise | Idea
  exercise: Exercise | undefined
  page: ProgramViewProps["page"]
  /** Sets ticked this week. Null on an idea, which has none to do. */
  done: number | null
  superset?: boolean
}) {
  const look = useCardLook()
  const unit = page.preferences.unit
  const measure = measureOf(exercise)
  const bodyweight = exercise?.isBodyweight ?? false
  const last = page.lastTimes[row.exerciseId]
  const light = done === null ? null : lightWeekWeight(page, row.weightKg, bodyweight)
  const picture = exercise && !exercise.builtIn && look.shows("picture") ? exercise.pictureUrl : null
  return (
    <>
      {picture ? <img src={picture} alt="" loading="lazy" className="-mx-2.5 -mt-2.5 mb-1 h-24 w-[calc(100%+1.25rem)] max-w-none object-cover" /> : null}
      <span className="flex min-w-0 items-start gap-1.5">
        <span className={cn("min-w-0 flex-1 font-medium", look.compact ? "truncate" : "line-clamp-2")}>{exercise?.name ?? "Exercise"}</span>
        {exercise?.avoided ? <TriangleAlertIcon aria-label="Painful" className="mt-0.5 size-3.5 shrink-0 text-amber-600 dark:text-amber-400" /> : null}
        {superset ? <Link2Icon aria-label="Superset" className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" /> : null}
        {done === null ? null : (
          <span className={cn("flex shrink-0 items-center gap-1 text-xs leading-5 tabular-nums", done >= row.sets ? "text-emerald-700 dark:text-emerald-400" : "text-muted-foreground")}>
            {done >= row.sets ? <CheckIcon className="size-3.5" aria-hidden /> : null}
            {done}/{row.sets} sets
          </span>
        )}
      </span>
      {look.compact ? null : (
        <>
          <span className="text-xs text-muted-foreground tabular-nums">
            {planWords(row, unit, bodyweight, measure)}
            {look.shows("rest") ? ` · Rest ${restWords(row.restSeconds)}` : ""}
          </span>
          {light === null ? null : <span className="text-xs font-medium tabular-nums">{formatWeight(light, unit)} this week</span>}
          {last && look.shows("last") ? (
            <span className="text-xs text-muted-foreground tabular-nums">Last: {setWords(last, unit, bodyweight, measure)}</span>
          ) : null}
        </>
      )}
    </>
  )
}

/**
 * One exercise on the Board. A click opens it on the right, dragging moves it,
 * and a right-click or a press and hold opens what can be done to it.
 */
export function BoardCard({
  id,
  name,
  open,
  still,
  moving,
  line,
  ticked,
  onTick,
  onOpen,
  onMenu,
  children,
}: {
  id: string
  name: string
  open: boolean
  /** It opens but doesn't drag: the program is archived. */
  still: boolean
  /** One of the cards being dragged: faint where it was. */
  moving: boolean
  /** The dragged card would land right before or after this one. */
  line?: "before" | "after"
  /** Left off while Select is off, and on an idea. */
  ticked?: boolean
  onTick: () => void
  onOpen: () => void
  onMenu: (at: { x: number; y: number }) => void
  children: React.ReactNode
}) {
  const { attributes, listeners, setNodeRef } = useDraggable({ id, disabled: still })
  const hold = useLongPress(onMenu)
  return (
    <li
      ref={setNodeRef}
      data-card={id}
      className={cn(
        "relative min-w-0",
        moving && "opacity-40",
        line && "after:pointer-events-none after:absolute after:inset-x-0 after:h-0.5 after:rounded-full after:bg-ring",
        line === "after" ? "after:-bottom-[5px]" : line && "after:-top-[5px]"
      )}
      onContextMenu={(event) => {
        event.preventDefault()
        onMenu({ x: event.clientX, y: event.clientY })
      }}
      {...hold}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        // It still opens when it can't be dragged, so it isn't called disabled.
        aria-disabled={undefined}
        aria-roledescription={still ? undefined : "draggable exercise"}
        aria-current={open ? "true" : undefined}
        className={cn(
          CARD_CLASS,
          "cursor-pointer focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
          ticked !== undefined && "pl-8",
          open && OPEN_CARD_CLASS,
          ticked && "bg-accent"
        )}
        onClick={onOpen}
      >
        {children}
      </button>
      {ticked === undefined ? null : (
        // Beside the card's button rather than in it: a button can't hold another.
        <Checkbox checked={ticked} aria-label={`Select ${name}`} className="absolute top-3 left-2.5 bg-card" onCheckedChange={onTick} />
      )}
    </li>
  )
}
