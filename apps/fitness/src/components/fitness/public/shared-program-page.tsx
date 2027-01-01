import * as React from "react"
import { Link, useNavigate } from "@tanstack/react-router"
import { CopyIcon, Link2Icon, Loader2Icon } from "lucide-react"

import { CARD_CLASS, PartCards } from "@/components/fitness/board/part-cards"
import { PublicPageFrame } from "@/components/shell/public-page-frame"
import { Button } from "@/components/ui/button"
import { copyShared, type SharedProgram } from "@/lib/api/fitness/sharing"
import { WEEK_MONDAY_FIRST, WEEKDAY_NAMES } from "@/lib/fitness/dates"
import { restWords } from "@/lib/fitness/words"
import { reportFitnessError } from "@/lib/fitness/report-error"
import { cn } from "@/lib/utils"

/**
 * The public page for a shared program: its week laid out as the Board is, to
 * read only. It shows no weights and no owner. A button copies it into the visitor's own account. Signed out, the button goes to sign in
 * and comes back here.
 */
export function SharedProgramPage({ program, signedIn }: { program: SharedProgram; signedIn: boolean }) {
  const navigate = useNavigate()
  const [copying, setCopying] = React.useState(false)

  async function copy() {
    setCopying(true)
    try {
      const { id } = await copyShared(program.code)
      await navigate({ to: "/programs/$programId", params: { programId: id } })
    } catch (error) {
      reportFitnessError(error)
      setCopying(false)
    }
  }

  return (
    <PublicPageFrame layout="marketing">
      <div className="flex w-full flex-col gap-2 md:gap-3">
        <header className="flex flex-col gap-2">
          <p className="text-sm text-muted-foreground">A shared program · {program.routineLabel}</p>
          <h1 className="text-2xl font-semibold">{program.name}</h1>
          <p className="text-sm text-muted-foreground">
            {program.days.length} workout {program.days.length === 1 ? "day" : "days"} a week. Weights start empty
            when you copy it, so you set your own.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {signedIn ? (
              <Button type="button" disabled={copying} onClick={() => void copy()}>
                {copying ? <Loader2Icon className="size-4 animate-spin" /> : <CopyIcon className="size-4" />}
                Copy to my account
              </Button>
            ) : (
              <>
                <Button asChild>
                  <Link to="/login" search={{ redirect: `/r/${program.code}` }}>
                    <CopyIcon className="size-4" />
                    Sign in to copy it
                  </Link>
                </Button>
                <Button asChild variant="outline">
                  <Link to="/register">Make an account</Link>
                </Button>
              </>
            )}
          </div>
        </header>

        <SharedWeek program={program} />
      </div>
    </PublicPageFrame>
  )
}

/**
 * The week as the Board draws it, to read only (Tyler, 1 Jan 2027, pick 46):
 * a column a day, Monday to Sunday, with each body part's exercises under its
 * heading. On a phone the days stand one under another.
 */
function SharedWeek({ program }: { program: SharedProgram }) {
  const [folded, setFolded] = React.useState<readonly string[]>([])
  const toggle = (key: string) => setFolded((was) => (was.includes(key) ? was.filter((each) => each !== key) : [...was, key]))
  return (
    <div className="grid gap-3 md:flex md:items-start md:overflow-x-auto md:pb-3" tabIndex={0} role="group" aria-label="The week">
      {WEEK_MONDAY_FIRST.map((weekday) => {
        const day = program.days.find((entry) => entry.weekday === weekday)
        return (
          <section
            key={weekday}
            aria-labelledby={`shared-day-${weekday}`}
            className={cn(
              "flex shrink-0 flex-col gap-2 rounded-lg border p-2 md:min-h-56 md:w-64",
              "bg-(--column) [--column:color-mix(in_oklab,var(--muted)_40%,var(--card))]",
              day && "not-dark:[--column:var(--card)] not-dark:[--day-card:color-mix(in_oklab,var(--foreground)_1.5%,var(--card))]"
            )}
          >
            <h2 id={`shared-day-${weekday}`} className="flex min-h-7 flex-wrap items-center gap-x-1.5 px-1 text-sm font-medium">
              <span className={cn("min-w-0 wrap-break-word", !day && "text-muted-foreground")}>{day ? day.name : "Rest day"}</span>
              <span className="text-xs font-normal text-muted-foreground">{WEEKDAY_NAMES[weekday]}</span>
            </h2>
            {day && day.exercises.length === 0 ? <p className="px-1 text-xs text-muted-foreground">No exercises on this day yet.</p> : null}
            {day
              ? inParts(day.exercises).map(({ part, rows }) => (
                  <PartCards
                    key={part}
                    part={part}
                    count={rows.length}
                    folded={folded.includes(`${weekday}-${part}`)}
                    onFold={() => toggle(`${weekday}-${part}`)}
                  >
                    {rows.map((exercise, position) => (
                      <li key={`${exercise.name}-${position}`} className={CARD_CLASS}>
                        <span className="flex min-w-0 items-start gap-1.5">
                          <span className="min-w-0 flex-1 font-medium wrap-break-word">{exercise.name}</span>
                          {exercise.superset ? <Link2Icon aria-label="Superset" role="img" className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" /> : null}
                        </span>
                        <span className="text-xs text-muted-foreground tabular-nums">
                          {exercise.sets} × {exercise.reps} · Rest {restWords(exercise.restSeconds)}
                        </span>
                      </li>
                    ))}
                  </PartCards>
                ))
              : null}
          </section>
        )
      })}
    </div>
  )
}

type SharedExercise = SharedProgram["days"][number]["exercises"][number]

/** The server sends a day in body part order, so each part is one run. */
function inParts(exercises: readonly SharedExercise[]) {
  const parts: { part: SharedExercise["part"]; rows: SharedExercise[] }[] = []
  for (const exercise of exercises) {
    const last = parts.at(-1)
    if (last?.part === exercise.part) last.rows.push(exercise)
    else parts.push({ part: exercise.part, rows: [exercise] })
  }
  return parts
}
