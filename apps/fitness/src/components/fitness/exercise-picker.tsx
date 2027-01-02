import * as React from "react"
import { useRouter } from "@tanstack/react-router"
import { ArrowLeftIcon, CheckIcon, Loader2Icon, PlusIcon, SearchIcon, TriangleAlertIcon } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { changeExercise, type Exercise } from "@/lib/api/fitness/exercises"
import { getFitnessErrorMessage } from "@/lib/fitness/errors"
import { EQUIPMENT_LABELS, MUSCLES, MUSCLE_LABELS, type Muscle } from "@/lib/fitness/exercise-catalog"
import type { RoutineTypeId } from "@/lib/fitness/routine-types"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { focusRingInset } from "@/lib/layout/focus-ring"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

const NAME_MAX = 80

/**
 * The one way to pick an exercise (Tyler, 1 Jan 2027, picks 26, 53 and 87):
 * the Board, List, Day, the live workout and starting data all draw it, each
 * in the dropdown of its own button.
 *
 * - Search by name and narrow by muscle.
 * - `first` is the short list a swap opens on: what works the same muscle with
 *   the person's equipment. "Show all" under it lists the rest, and a search
 *   always looks through everything.
 * - A search nothing matches ends in `Add "Cable fly"`, which asks for the
 *   muscle and makes it the person's own (`routineType`).
 * - A painful exercise is marked, never hidden, so it can still be picked on
 *   purpose.
 */
export function ExerciseList({
  exercises,
  first,
  picked,
  ticks = false,
  muscles = MUSCLES,
  routineType,
  autoFocus = true,
  onPick,
}: {
  exercises: readonly Exercise[]
  first?: readonly Exercise[]
  picked?: ReadonlySet<string>
  /** Tick boxes, for picking several. */
  ticks?: boolean
  /** The muscles the muscle choice offers, every one when left out. */
  muscles?: readonly Muscle[]
  /** Lets somebody add their own exercise of this routine type while picking. Left out for a coach. */
  routineType?: string
  autoFocus?: boolean
  onPick: (exercise: Exercise) => void
}) {
  const [query, setQuery] = React.useState("")
  const [muscle, setMuscle] = React.useState<Muscle | "all">("all")
  const [all, setAll] = React.useState(false)
  const [adding, setAdding] = React.useState<string | null>(null)
  const typed = query.trim().replace(/\s+/g, " ")
  const short = first !== undefined && !all && !typed && muscle === "all"

  const shown = React.useMemo(() => {
    if (short) return first
    const words = typed.toLowerCase().split(" ").filter(Boolean)
    return exercises.filter(
      (exercise) =>
        (muscle === "all" || exercise.muscles.includes(muscle)) &&
        words.every((word) => exercise.name.toLowerCase().includes(word))
    )
  }, [exercises, first, muscle, short, typed])

  if (adding !== null && routineType) {
    return (
      <AddOwn
        name={adding}
        routineType={routineType}
        muscles={muscles}
        muscle={muscle === "all" ? undefined : muscle}
        onBack={() => setAdding(null)}
        onAdded={(exercise) => {
          setAdding(null)
          setQuery("")
          onPick(exercise)
        }}
      />
    )
  }

  const addRow =
    routineType && typed ? (
      <Button
        type="button"
        variant="ghost"
        className="h-auto min-h-8 w-full justify-start py-1.5 text-left whitespace-normal"
        onClick={() => setAdding(typed.slice(0, NAME_MAX))}
      >
        <PlusIcon />
        Add &quot;{typed.slice(0, NAME_MAX)}&quot;
      </Button>
    ) : null

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-2">
      <div className="relative">
        <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          aria-label="Search exercises"
          placeholder="Search exercises"
          className="pl-8"
          value={query}
          maxLength={NAME_MAX}
          autoFocus={autoFocus}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            // In a form, Enter in the search would send the form.
            if (event.key === "Enter") event.preventDefault()
          }}
        />
      </div>
      <Select value={muscle} onValueChange={(value) => setMuscle(value as Muscle | "all")}>
        <SelectTrigger aria-label="Muscle" className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">Every muscle</SelectItem>
          {muscles.map((entry) => (
            <SelectItem key={entry} value={entry}>
              {MUSCLE_LABELS[entry]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <ScrollArea className="rounded-lg border" viewportClassName="max-h-56">
        {shown.length === 0 ? (
          <p className="p-3 text-sm text-muted-foreground">
            {short ? "Nothing else works that muscle with your equipment." : "No exercise matches."}
          </p>
        ) : (
          <ul className="divide-y" aria-label="Exercises">
            {shown.map((exercise) => (
              <li key={exercise.id}>
                <PickRow
                  exercise={exercise}
                  on={picked?.has(exercise.id) ?? false}
                  ticks={ticks}
                  pressable={picked !== undefined}
                  onPick={() => onPick(exercise)}
                />
              </li>
            ))}
          </ul>
        )}
      </ScrollArea>
      {short ? (
        <Button type="button" variant="outline" size="sm" className="justify-self-start" onClick={() => setAll(true)}>
          Show all {exercises.length.toLocaleString()}
        </Button>
      ) : null}
      {shown.length === 0 ? addRow : null}
    </div>
  )
}

function PickRow({
  exercise,
  on,
  ticks,
  pressable,
  onPick,
}: {
  exercise: Exercise
  on: boolean
  ticks: boolean
  pressable: boolean
  onPick: () => void
}) {
  return (
    <button
      type="button"
      aria-pressed={pressable ? on : undefined}
      className={cn(
        "flex w-full cursor-pointer items-center gap-2.5 px-3 py-2 text-left hover:bg-muted",
        focusRingInset,
        on && "bg-muted"
      )}
      onClick={onPick}
    >
      {ticks ? <Checkbox checked={on} tabIndex={-1} aria-hidden className="pointer-events-none" /> : null}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{exercise.name}</span>
        <span className="block truncate text-xs text-muted-foreground">
          {exercise.muscles.map((entry) => MUSCLE_LABELS[entry]).join(", ") || "No muscle set"}
          {exercise.equipment.length ? ` · ${exercise.equipment.map((entry) => EQUIPMENT_LABELS[entry]).join(", ")}` : ""}
        </span>
      </span>
      {on && !ticks ? <CheckIcon className="size-4 shrink-0" aria-hidden /> : null}
      {exercise.avoided ? <PainfulMark /> : null}
      {!exercise.builtIn ? <Badge variant="secondary">Yours</Badge> : null}
    </button>
  )
}

/** Marks an exercise on the person's pain list, wherever exercises are listed. */
function PainfulMark() {
  return (
    <Badge variant="outline" className="shrink-0 gap-1">
      <TriangleAlertIcon className="size-3" aria-hidden />
      Painful
    </Badge>
  )
}

/** Makes an exercise of one's own from the name that was searched for. Everything but its muscle can be set later on Exercises. */
function AddOwn({
  name,
  routineType,
  muscles,
  muscle: start,
  onBack,
  onAdded,
}: {
  name: string
  routineType: string
  muscles: readonly Muscle[]
  muscle: Muscle | undefined
  onBack: () => void
  onAdded: (exercise: Exercise) => void
}) {
  const router = useRouter()
  const id = React.useId()
  const [muscle, setMuscle] = React.useState<Muscle | undefined>(start)
  const [run, busy] = useAsyncAction(getFitnessErrorMessage)

  function add() {
    if (!muscle) return showErrorToast("Pick the muscle it works first.")
    const input = {
      name,
      routineType: routineType as RoutineTypeId,
      muscles: [muscle],
      equipment: [],
      movement: "isolation" as const,
      isBodyweight: false,
      isTimed: false,
      pictureUrl: null,
    }
    return run(async () => {
      const { id: made } = await changeExercise({ action: "create", input })
      if (!made) return
      await router.invalidate({ sync: true })
      onAdded({ ...input, id: made, slug: null, builtIn: false, avoided: false, avoidNote: "" })
    })
  }

  return (
    <div className="grid gap-3">
      <div className="flex min-w-0 items-center gap-1">
        <Button type="button" variant="ghost" size="icon-sm" aria-label="Back to the list" disabled={busy} onClick={onBack}>
          <ArrowLeftIcon />
        </Button>
        <p className="min-w-0 text-sm font-medium wrap-break-word">{name}</p>
      </div>
      <div className="grid gap-2">
        <Label htmlFor={id}>Muscle it works</Label>
        <Select value={muscle ?? ""} onValueChange={(value) => setMuscle(value as Muscle)}>
          <SelectTrigger id={id} className="w-full">
            <SelectValue placeholder="Pick a muscle" />
          </SelectTrigger>
          <SelectContent>
            {muscles.map((entry) => (
              <SelectItem key={entry} value={entry}>
                {MUSCLE_LABELS[entry]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <p className="text-[13px] text-muted-foreground">It becomes your own exercise. Change its equipment and picture on Exercises.</p>
      <Button type="button" className="justify-self-end" disabled={busy} onClick={() => void add()}>
        {busy ? <Loader2Icon className="animate-spin" /> : null}
        Add exercise
      </Button>
    </div>
  )
}
