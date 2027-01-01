import * as React from "react"
import { ChevronRightIcon, Loader2Icon, SparklesIcon } from "lucide-react"

import type { ProgramViewProps } from "@/components/fitness/dashboard/view-props"
import { NumberLine } from "@/components/fitness/number-box"
import { calendarChanged } from "@/components/fitness/program/calendar-version"
import { useProgramAction } from "@/components/fitness/program/use-program-action"
import { DropdownView } from "@/components/shared/dropdown-view"
import type { ActionView } from "@/components/shared/record-footer"
import { Button } from "@/components/ui/button"
import { askForAiPlan, changeProgram, saveAiPlan, type PlanDraft } from "@/lib/api/fitness/programs"
import { measureOf } from "@/lib/fitness/calisthenics"
import { WEEKDAY_NAMES } from "@/lib/fitness/dates"
import { getFitnessErrorMessage } from "@/lib/fitness/errors"
import { PLAN_TEMPLATES } from "@/lib/fitness/templates"
import { planWords } from "@/lib/fitness/words"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { focusRingInset } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"

type Page = ProgramViewProps["page"]

/** One day of a week that isn't saved yet: its weekday and name, and what it asks for. */
function DraftDay({ title, rows }: { title: string; rows: { key: string; name: string; words: string }[] }) {
  return (
    <section className="grid grid-cols-[minmax(0,1fr)] gap-1.5 rounded-lg border p-3">
      <h3 className="text-sm font-medium">{title}</h3>
      <ul className="grid grid-cols-[minmax(0,1fr)] gap-1 text-[13px]">
        {rows.map((row) => (
          <li key={row.key} className="flex gap-2">
            <span className="min-w-0 flex-1 truncate">{row.name}</span>
            <span className="shrink-0 text-muted-foreground tabular-nums">{row.words}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

/**
 * Picks one of the starter weeks. A click on one shows its days and exercises
 * first (Tyler, 1 Jan 2027, pick 64), and the button under them says what it
 * replaces.
 */
export function TemplateView({ page, ...dropdown }: ActionView & { page: Page }) {
  const [picked, setPicked] = React.useState<string | null>(null)
  const [act, busy] = useProgramAction()
  const hasPlan = page.week.length > 0
  const template = PLAN_TEMPLATES.find((entry) => entry.id === picked)
  const bySlug = new Map(page.exercises.map((exercise) => [exercise.slug, exercise]))

  if (template) {
    return (
      <DropdownView
        title={template.label}
        busy={busy}
        onLeave={() => setPicked(null)}
        footer={
          <Button
            type="button"
            size="sm"
            disabled={busy}
            onClick={() =>
              void act(() => changeProgram({ action: "template", programId: page.program.id, templateId: template.id })).then(
                (done) => done && dropdown.onClose()
              )
            }
          >
            {busy ? <Loader2Icon className="animate-spin" /> : null}
            {hasPlan ? "Replace my week" : "Use this week"}
          </Button>
        }
      >
        <p className="text-sm text-muted-foreground">
          {hasPlan
            ? "It replaces the whole week you have now. Workouts you already logged stay in History."
            : "Each exercise starts at 75 out of 100 of its best in your starting data, or empty when you gave none."}
        </p>
        {template.days.map((day) => (
          <DraftDay
            key={day.weekday}
            title={`${WEEKDAY_NAMES[day.weekday]} · ${day.name}`}
            rows={day.exercises.map((row, index) => {
              const exercise = bySlug.get(row.slug)
              return {
                key: `${row.slug}-${index}`,
                name: exercise?.name ?? row.slug,
                words: planWords(
                  { ...row, repsMin: row.repsMax ? row.reps : null, repsMax: row.repsMax ?? null },
                  page.preferences.unit,
                  false,
                  measureOf(exercise)
                ),
              }
            })}
          />
        ))}
      </DropdownView>
    )
  }
  return (
    <DropdownView title="Use a template" back={dropdown.back} onLeave={dropdown.onLeave}>
      <ul className="-mx-1 grid grid-cols-[minmax(0,1fr)] gap-0.5">
        {page.templates.map((entry) => (
          <li key={entry.id}>
            <button
              type="button"
              className={cn("flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-2 text-left hover:bg-muted", focusRingInset)}
              onClick={() => setPicked(entry.id)}
            >
              <span className="grid min-w-0 flex-1 gap-0.5">
                <span className="text-sm font-medium">{entry.label}</span>
                <span className="text-[13px] text-muted-foreground">{entry.description}</span>
              </span>
              <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
    </DropdownView>
  )
}

/**
 * "Build the week with AI": the AI writes a week from the starting data, each
 * workout on its own weekday. The draft is shown here to read first; nothing
 * changes until Use this week. A click outside keeps it open, both while the
 * AI works and once there is a draft to read.
 */
export function AiWeekView({ page, ...dropdown }: ActionView & { page: Page }) {
  const programId = page.program.id
  const [days, setDays] = React.useState(() => Math.min(Math.max(page.week.length, 3), 6))
  const [draft, setDraft] = React.useState<PlanDraft | null>(null)
  const [build, building] = useAsyncAction(getFitnessErrorMessage)
  const [act, saving] = useProgramAction()
  const busy = building || saving
  const library = new Map(page.exercises.map((exercise) => [exercise.id, exercise]))
  return (
    <DropdownView
      title="Build the week with AI"
      tip="The AI uses your goal, experience and equipment from Starting data, and only exercises in the library. A beginner gets at most four days and five exercises a day."
      back={dropdown.back}
      dirty={draft !== null}
      busy={busy}
      onLeave={dropdown.onLeave}
      footer={
        draft ? (
          <Button
            type="button"
            size="sm"
            disabled={busy}
            onClick={() =>
              void act(async () => {
                await saveAiPlan(programId, draft)
                calendarChanged()
              }).then((done) => done && dropdown.onClose())
            }
          >
            {saving ? <Loader2Icon className="animate-spin" /> : null}
            Use this week
          </Button>
        ) : undefined
      }
    >
      <NumberLine id="ai-plan-days" label="Days a week" value={days} min={1} max={6} disabled={busy} onCommit={setDays} />
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="justify-self-start"
        disabled={busy}
        onClick={() => void build(async () => setDraft(await askForAiPlan(programId, days)))}
      >
        {building ? <Loader2Icon className="animate-spin" /> : <SparklesIcon />}
        {draft ? "Build another" : "Build the week"}
      </Button>
      {draft ? (
        <>
          <p className="text-sm text-muted-foreground">
            Every other weekday is a rest day.{page.week.length > 0 ? " Using it replaces your current week." : ""}
          </p>
          {draft.days.map((day, index) => (
            <DraftDay
              key={`${day.name}-${index}`}
              title={`${WEEKDAY_NAMES[day.weekday]} · ${day.name}`}
              rows={day.exercises.map((row, position) => {
                const exercise = library.get(row.exerciseId)
                return {
                  key: `${row.exerciseId}-${position}`,
                  name: row.name,
                  words: planWords(
                    { ...row, repsMin: row.repsMin ?? null, repsMax: row.repsMax ?? null },
                    page.preferences.unit,
                    exercise?.isBodyweight,
                    measureOf(exercise)
                  ),
                }
              })}
            />
          ))}
        </>
      ) : null}
    </DropdownView>
  )
}
