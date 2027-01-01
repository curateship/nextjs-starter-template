import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import { ChevronDownIcon, Loader2Icon, PlusIcon, Trash2Icon } from "lucide-react"

import { LengthBox, NumberLine, WeightBox } from "@/components/fitness/number-box"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import {
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { FieldLabel } from "@/components/ui/field-label"
import { FormDialog } from "@/components/ui/form-dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { loadExercises, type Exercise } from "@/lib/api/fitness/exercises"
import { loadProgramStart, saveNewProgram } from "@/lib/api/fitness/programs"
import { FITNESS_ERRORS } from "@/lib/fitness/errors"
import { EQUIPMENT, EQUIPMENT_LABELS, type Equipment } from "@/lib/fitness/exercise-catalog"
import { reportFitnessError } from "@/lib/fitness/report-error"
import { ROUTINE_TYPES, type RoutineTypeId } from "@/lib/fitness/routine-types"
import { EXPERIENCE, GOALS, MEASUREMENTS, type ExperienceId, type GoalId, type MeasurementKey } from "@/lib/fitness/templates"
import { estimateOneRepMax, formatWeight, type WeightUnit } from "@/lib/fitness/weights"
import { showErrorToast } from "@/lib/toast/error-toast"
import { setWords } from "@/lib/fitness/words"
import { formatLength } from "@/lib/fitness/lengths"
import { focusRing } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"

type Lift = { exerciseId: string; name: string; weightKg: number | null; reps: number }

const EMPTY_MEASUREMENTS: Record<MeasurementKey, number | null> = {
  chestCm: null,
  waistCm: null,
  hipsCm: null,
  armCm: null,
  thighCm: null,
}

type Start = NonNullable<Awaited<ReturnType<typeof loadProgramStart>>>
type Folding = "starting" | "equipment" | "lifts"

/** The last program's best lifts that belong to this routine type. A Calisthenics program has none. */
const startLifts = (from: Start, type: RoutineTypeId): Lift[] =>
  type === "calisthenics"
    ? []
    : from.lifts
        .filter((lift) => lift.routineType === type)
        .map(({ exerciseId, name, weightKg, reps }) => ({ exerciseId, name, weightKg, reps }))

/** The last list read, shown straight away while each opening reads it again. */
let heldExercises: Exercise[] | null = null

/**
 * Makes a program in one go: its name, its routine type and the starting data
 * the person brings on day one. Tyler, 18 Oct 2026: "I create a program via
 * modal, choose a routine, input my starting data then create. Only then I get
 * to the 3 panel dashboard." Strength training and Calisthenics can be picked
 * today; the other types are shown so people know they are coming. Best lifts
 * are picked from the chosen routine type's exercises only, and a Calisthenics
 * program has none, because its moves count no weight. A coach looking at a client
 * passes `personId`, and the program is the client's.
 *
 * It starts from the answers on that person's last program: height, goal,
 * experience, equipment and best lifts (Tyler, 1 Jan 2027, pick 35). Bodyweight
 * and the tape measurements change, so they are asked again. A card that came
 * in filled starts folded with a line saying what is in it (pick 107), and one
 * with something wrong in it opens.
 */
export function NewProgramDialog({
  open,
  onOpenChange,
  personId,
  unit,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  personId?: string
  unit: WeightUnit
}) {
  const navigate = useNavigate()
  const ids = {
    name: React.useId(),
    weeks: React.useId(),
    bodyweight: React.useId(),
    height: React.useId(),
    goal: React.useId(),
    experience: React.useId(),
  }
  const [name, setName] = React.useState("")
  const [routineType, setRoutineType] = React.useState<RoutineTypeId>("strength")
  const [weeks, setWeeks] = React.useState("")
  const [bodyweightKg, setBodyweightKg] = React.useState<number | null>(null)
  const [heightCm, setHeightCm] = React.useState<number | null>(null)
  const [measurements, setMeasurements] = React.useState(EMPTY_MEASUREMENTS)
  const [goal, setGoal] = React.useState<GoalId | null>(null)
  const [experience, setExperience] = React.useState<ExperienceId | null>(null)
  const [equipment, setEquipment] = React.useState<Equipment[]>([])
  const [lifts, setLifts] = React.useState<Lift[]>([])
  const [invalid, setInvalid] = React.useState<Set<string>>(new Set())
  const [busy, setBusy] = React.useState(false)
  const [exercises, setExercises] = React.useState<Exercise[] | null>(() => heldExercises)
  /** The answers brought over from the last program. Only these are not "typed". */
  const [start, setStart] = React.useState<Start | null>(null)
  const [folded, setFolded] = React.useState<ReadonlySet<Folding>>(new Set())
  const fold = (card: Folding, shut: boolean) =>
    setFolded((was) => {
      const next = new Set(was)
      if (shut) next.add(card)
      else next.delete(card)
      return next
    })

  // The library is read from the server, an outside system, each time the
  // window opens, so a lift made on Exercises a minute ago is offered.
  React.useEffect(() => {
    if (!open) return
    let live = true
    loadExercises().then(
      (list) => {
        heldExercises = list
        if (live) setExercises(list)
      },
      (error) => reportFitnessError(error)
    )
    return () => {
      live = false
    }
  }, [open])

  // The last program's answers, read as the window opens. Anything typed before they land stays as typed.
  const [fillFrom, setFillFrom] = React.useState<Start | null>(null)
  React.useEffect(() => {
    if (!open) return
    let live = true
    loadProgramStart(personId).then(
      (found) => {
        if (live && found) setFillFrom(found)
      },
      // A new program can be made without them, so the window just starts empty.
      () => undefined
    )
    return () => {
      live = false
    }
  }, [open, personId])
  if (fillFrom) {
    setFillFrom(null)
    if (open && !dirtyAgainst(null)) {
      setStart(fillFrom)
      setHeightCm(fillFrom.heightCm)
      setGoal(fillFrom.goal)
      setExperience(fillFrom.experience)
      setEquipment(fillFrom.equipment as Equipment[])
      const own = startLifts(fillFrom, routineType)
      setLifts(own)
      setFolded(
        new Set<Folding>([
          ...(fillFrom.heightCm !== null || fillFrom.goal || fillFrom.experience ? ["starting" as const] : []),
          ...(fillFrom.equipment.length ? ["equipment" as const] : []),
          ...(own.length ? ["lifts" as const] : []),
        ])
      )
    }
  }

  const typeExercises = (exercises ?? []).filter(
    (exercise) => exercise.routineType === routineType && !lifts.some((lift) => lift.exerciseId === exercise.id)
  )
  const dirty = dirtyAgainst(start)

  /** Whether anything differs from the answers the window opened with. */
  function dirtyAgainst(from: Start | null) {
    return (
      name.trim() !== "" ||
      weeks !== "" ||
      bodyweightKg !== null ||
      heightCm !== (from?.heightCm ?? null) ||
      Object.values(measurements).some((value) => value !== null) ||
      goal !== (from?.goal ?? null) ||
      experience !== (from?.experience ?? null) ||
      equipment.join() !== (from?.equipment ?? []).join() ||
      JSON.stringify(lifts) !== JSON.stringify(from ? startLifts(from, routineType) : [])
    )
  }

  function reset() {
    setName("")
    setRoutineType("strength")
    setWeeks("")
    setBodyweightKg(null)
    setHeightCm(null)
    setMeasurements(EMPTY_MEASUREMENTS)
    setGoal(null)
    setExperience(null)
    setEquipment([])
    setLifts([])
    setInvalid(new Set())
    setStart(null)
    setFolded(new Set())
  }

  function close() {
    onOpenChange(false)
    reset()
  }

  async function create() {
    const problems = new Set<string>()
    let message: string | null = null
    if (!name.trim()) {
      problems.add("name")
      message = FITNESS_ERRORS.nameNeeded
    }
    const weekCount = weeks.trim() === "" ? null : Number(weeks.trim())
    if (weekCount !== null && (!Number.isInteger(weekCount) || weekCount < 1 || weekCount > 104)) {
      problems.add("weeks")
      message ??= "Type between 1 and 104 weeks, or leave it empty so the program runs for good."
    }
    const savedLifts: { exerciseId: string; weightKg: number; reps: number }[] = []
    for (const lift of lifts) {
      if (lift.weightKg === null || lift.weightKg <= 0) {
        problems.add(`lift-${lift.exerciseId}`)
        message ??= `Give ${lift.name} a weight, or remove it.`
        continue
      }
      savedLifts.push({ exerciseId: lift.exerciseId, weightKg: lift.weightKg, reps: lift.reps })
    }
    setInvalid(problems)
    if ([...problems].some((problem) => problem.startsWith("lift-"))) fold("lifts", false)
    if (message) {
      showErrorToast(message)
      return
    }
    setBusy(true)
    try {
      const { id } = await saveNewProgram({
        name,
        routineType,
        weeks: weekCount,
        personId,
        baseline: {
          bodyweightKg,
          heightCm,
          ...measurements,
          goal,
          experience,
          equipment,
        },
        lifts: savedLifts,
      })
      onOpenChange(false)
      reset()
      await navigate({ to: "/programs/$programId", params: { programId: id } })
    } catch (error) {
      reportFitnessError(error)
    } finally {
      setBusy(false)
    }
  }

  return (
    <FormDialog open={open} dirty={dirty} busy={busy} onClose={close}>
      {(requestClose) => (
        <DialogContent variant="admin">
          <form
            className="contents"
            onSubmit={(event) => {
              event.preventDefault()
              void create()
            }}
          >
            <DialogHeader>
              <DialogTitle>New program</DialogTitle>
              <DialogDescription>
                A program is one week of training, Monday to Sunday. Name it, pick its routine type and say where
                you're starting from. You plan the week next.
              </DialogDescription>
            </DialogHeader>
            <DialogBody className="grid gap-6">
              <Card size="sm">
                <CardHeader>
                  <CardTitle>Program</CardTitle>
                </CardHeader>
                <CardContent className="grid gap-4">
                  <div className="grid gap-2">
                    <Label htmlFor={ids.name}>Name</Label>
                    <Input
                      id={ids.name}
                      value={name}
                      maxLength={80}
                      placeholder="Summer strength"
                      aria-invalid={invalid.has("name") || undefined}
                      autoFocus
                      onChange={(event) => setName(event.target.value)}
                    />
                  </div>
                  <div className="grid gap-2">
                    <FieldLabel
                      htmlFor={ids.weeks}
                      hint="Counted from today. After the last week nothing more is planned, and you pick between running it again and ending it. Leave it empty to run for good."
                    >
                      Weeks it runs
                    </FieldLabel>
                    <Input
                      id={ids.weeks}
                      inputMode="numeric"
                      value={weeks}
                      placeholder="No end"
                      aria-invalid={invalid.has("weeks") || undefined}
                      onChange={(event) => setWeeks(event.target.value)}
                    />
                  </div>
                  <div className="grid gap-2" role="radiogroup" aria-label="Routine type">
                    <span className="text-sm font-medium">Routine type</span>
                    {ROUTINE_TYPES.map((type) => {
                      const picked = routineType === type.id
                      return (
                        <button
                          key={type.id}
                          type="button"
                          role="radio"
                          aria-checked={picked}
                          aria-disabled={!type.live || undefined}
                          className={cn(
                            "flex items-start justify-between gap-3 rounded-lg border p-3 text-left",
                            picked && "ring-2 ring-primary",
                            type.live ? "hover:bg-muted" : "cursor-not-allowed opacity-60"
                          )}
                          onClick={() => {
                            if (!type.live) return
                            if (type.id !== routineType) setLifts(start ? startLifts(start, type.id) : [])
                            setRoutineType(type.id)
                          }}
                        >
                          <span>
                            <span className="block font-medium">{type.label}</span>
                            <span className="block text-xs text-muted-foreground">{type.description}</span>
                          </span>
                          {type.live ? null : <Badge variant="outline">Coming soon</Badge>}
                        </button>
                      )
                    })}
                  </div>
                </CardContent>
              </Card>

              <FoldingCard
                title="Starting data"
                folded={folded.has("starting")}
                summary={[
                  heightCm === null ? null : formatLength(heightCm, unit, "height"),
                  GOALS.find((entry) => entry.id === goal)?.label,
                  EXPERIENCE.find((entry) => entry.id === experience)?.label,
                ]}
                onFold={(shut) => fold("starting", shut)}
              >
                  <p className="text-sm text-muted-foreground">
                    Everything here can be left empty and filled in later. Progress compares against it.
                  </p>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="grid gap-2">
                      <Label htmlFor={ids.bodyweight}>Bodyweight</Label>
                      <WeightBox id={ids.bodyweight} label="Bodyweight" labelled body valueKg={bodyweightKg} unit={unit} onCommit={setBodyweightKg} />
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor={ids.height}>Height</Label>
                      <LengthBox id={ids.height} label="Height" labelled kind="height" unit={unit} valueCm={heightCm} onCommit={setHeightCm} />
                    </div>
                    {MEASUREMENTS.map(({ key, label }) => (
                      <div key={key} className="grid gap-2">
                        <Label htmlFor={`${ids.height}-${key}`}>{label}</Label>
                        <LengthBox
                          id={`${ids.height}-${key}`}
                          label={label}
                          labelled
                          unit={unit}
                          valueCm={measurements[key]}
                          onCommit={(value) => setMeasurements((current) => ({ ...current, [key]: value }))}
                        />
                      </div>
                    ))}
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="grid gap-2">
                      <Label htmlFor={ids.goal}>What you want most</Label>
                      <Select value={goal ?? ""} onValueChange={(value) => setGoal(value as GoalId)}>
                        <SelectTrigger id={ids.goal}>
                          <SelectValue placeholder="Pick a goal" />
                        </SelectTrigger>
                        <SelectContent>
                          {GOALS.map((entry) => (
                            <SelectItem key={entry.id} value={entry.id}>
                              {entry.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor={ids.experience}>How long you've lifted</Label>
                      <Select value={experience ?? ""} onValueChange={(value) => setExperience(value as ExperienceId)}>
                        <SelectTrigger id={ids.experience}>
                          <SelectValue placeholder="Pick one" />
                        </SelectTrigger>
                        <SelectContent>
                          {EXPERIENCE.map((entry) => (
                            <SelectItem key={entry.id} value={entry.id}>
                              {entry.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
              </FoldingCard>

              <FoldingCard
                title="Equipment you have"
                folded={folded.has("equipment")}
                summary={equipment.map((item) => EQUIPMENT_LABELS[item])}
                className="gap-2"
                onFold={(shut) => fold("equipment", shut)}
              >
                  <p className="text-sm text-muted-foreground">
                    Swaps and the AI plan only offer exercises you can do with these. Leave all empty to allow everything.
                  </p>
                  {EQUIPMENT.map((item) => {
                    const checkboxId = `new-program-equipment-${item}`
                    return (
                      <div key={item} className="flex items-center gap-2">
                        <Checkbox
                          id={checkboxId}
                          checked={equipment.includes(item)}
                          onCheckedChange={(checked) =>
                            setEquipment((current) =>
                              checked === true ? [...current, item] : current.filter((entry) => entry !== item)
                            )
                          }
                        />
                        <Label htmlFor={checkboxId} className="font-normal">
                          {EQUIPMENT_LABELS[item]}
                        </Label>
                      </div>
                    )
                  })}
              </FoldingCard>

              {/* A Calisthenics move counts no weight, so there are no best lifts to start from. */}
              {routineType === "calisthenics" ? null : (
                <FoldingCard
                  title="Best exercises"
                  folded={folded.has("lifts")}
                  summary={lifts.map((lift) => `${lift.name} ${setWords(lift, unit)}`)}
                  onFold={(shut) => fold("lifts", shut)}
                >
                    <p className="text-sm text-muted-foreground">
                      Your best recent set of an exercise, such as 80 {unit === "kg" ? "kg" : "lb"} for 5. Only this routine
                      type's exercises are listed, and templates start from it.
                    </p>
                    {lifts.map((lift) => (
                      <LiftRow
                        key={lift.exerciseId}
                        lift={lift}
                        unit={unit}
                        invalid={invalid.has(`lift-${lift.exerciseId}`)}
                        onChange={(next) =>
                          setLifts((current) => current.map((entry) => (entry.exerciseId === lift.exerciseId ? next : entry)))
                        }
                        onRemove={() => setLifts((current) => current.filter((entry) => entry.exerciseId !== lift.exerciseId))}
                      />
                    ))}
                    {/* A dropdown rather than the exercise picker's own window: a window never opens over another. */}
                    <Select
                      value=""
                      onValueChange={(exerciseId) => {
                        const exercise = typeExercises.find((entry) => entry.id === exerciseId)
                        if (!exercise) return
                        setLifts((current) => [
                          ...current,
                          { exerciseId: exercise.id, name: exercise.name, weightKg: null, reps: 1 },
                        ])
                      }}
                    >
                      <SelectTrigger aria-label="Add a best exercise" className="w-fit">
                        <PlusIcon className="size-4" />
                        <SelectValue placeholder={exercises ? "Add a best exercise" : "Loading exercises…"} />
                      </SelectTrigger>
                      <SelectContent>
                        {typeExercises.map((exercise) => (
                          <SelectItem key={exercise.id} value={exercise.id}>
                            {exercise.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                </FoldingCard>
              )}
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="outline" size="lg" onClick={requestClose}>
                Cancel
              </Button>
              <Button type="submit" size="lg" disabled={busy}>
                {busy ? <Loader2Icon className="size-4 animate-spin" /> : null}
                Create program
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      )}
    </FormDialog>
  )
}

/**
 * A card of the window that folds to its heading and one line of what is in
 * it. Empty, it has nothing to fold to and is always open.
 */
function FoldingCard({
  title,
  folded,
  summary,
  className,
  onFold,
  children,
}: {
  title: string
  folded: boolean
  summary: readonly (string | null | undefined)[]
  className?: string
  onFold: (shut: boolean) => void
  children: React.ReactNode
}) {
  const words = summary.filter(Boolean)
  const shut = folded && words.length > 0
  const line = words.length > 3 ? `${words.slice(0, 3).join(", ")} and ${words.length - 3} more` : words.join(", ")
  const heading = (
    <>
      <span className="grid min-w-0 flex-1">
        <span>{title}</span>
        {shut ? <span className="truncate text-sm font-normal text-muted-foreground">{line}</span> : null}
      </span>
      {words.length ? <ChevronDownIcon aria-hidden className={cn("size-4 shrink-0 text-muted-foreground transition-transform", shut && "-rotate-90")} /> : null}
    </>
  )
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>
          {words.length ? (
            <button
              type="button"
              aria-expanded={!shut}
              className={cn("flex w-full min-w-0 cursor-pointer items-center gap-2 rounded-md text-left", focusRing)}
              onClick={() => onFold(!shut)}
            >
              {heading}
            </button>
          ) : (
            <span className="flex items-center gap-2">{heading}</span>
          )}
        </CardTitle>
      </CardHeader>
      {shut ? null : <CardContent className={cn("grid gap-4", className)}>{children}</CardContent>}
    </Card>
  )
}

/** One best lift: weight and reps, with the one-rep max it works out to as it is typed. */
function LiftRow({
  lift,
  unit,
  invalid,
  onChange,
  onRemove,
}: {
  lift: Lift
  unit: WeightUnit
  invalid: boolean
  onChange: (lift: Lift) => void
  onRemove: () => void
}) {
  const ids = { weight: React.useId(), reps: React.useId() }
  const estimate = lift.weightKg ? estimateOneRepMax(lift.weightKg, lift.reps) : null
  return (
    <div className={cn("grid gap-2 rounded-lg border p-3", invalid && "border-destructive")}>
      <div className="flex items-center justify-between gap-2">
        <span className="font-medium">{lift.name}</span>
        <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove ${lift.name}`} onClick={onRemove}>
          <Trash2Icon className="size-4" />
        </Button>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div className="grid gap-2">
          <Label htmlFor={ids.weight}>Weight</Label>
          <WeightBox
            id={ids.weight}
            label="Weight"
            labelled
            valueKg={lift.weightKg}
            unit={unit}
            onCommit={(weightKg) => onChange({ ...lift, weightKg })}
          />
        </div>
        <NumberLine id={ids.reps} label="Reps" value={lift.reps} min={1} max={50} onCommit={(reps) => onChange({ ...lift, reps })} />
      </div>
      <p className="text-xs text-muted-foreground">
        {estimate ? `About ${formatWeight(estimate, unit)} once.` : "Type a weight and reps to see your one-rep max."}
      </p>
    </div>
  )
}
