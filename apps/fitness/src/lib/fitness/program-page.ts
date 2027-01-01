import { loadPhotoSessions } from "@/lib/api/fitness/photos"
import { loadProgramLeftPage } from "@/lib/api/fitness/pages"
import { loadProgram } from "@/lib/api/fitness/programs"
import { loadProgressPage } from "@/lib/api/fitness/progress"
import { loadSavedViews } from "@/lib/api/fitness/saved-views"
import { loadWorkoutHistory, loadWorkoutPage } from "@/lib/api/fitness/workouts"
import { FITNESS_ERRORS } from "@/lib/fitness/errors"
import { loadSavedViews as loadBoardViews } from "@/lib/api/saved-views"
import { BOARD_VIEW_KIND, type ProgramView } from "@/lib/fitness/program-search"
import type { RoutineTypeId } from "@/lib/fitness/routine-types"
import { savedViewScreen } from "@/lib/saved-views"

/**
 * Everything one program's dashboard draws, gathered by its route's loader.
 *
 * The program itself (its week, rules, starting data and its routine type's
 * lifts) and its left page always load. History, Progress and Photos load their own data only
 * while they are open, and a workout being logged loads while it is open.
 * Picking an exercise or a weekday never reloads the page.
 */
export async function loadProgramPage(input: { programId: string; view: ProgramView; workout?: string }) {
  const [program, left] = await Promise.all([loadProgram(input.programId), loadProgramLeftPage(input.programId)])
  const person = program.program.mine ? undefined : program.program.userId
  const [viewData, workout] = await Promise.all([
    loadViewData(input.view, input.programId, person, program.program.routineType as RoutineTypeId),
    input.workout ? loadWorkoutPage(input.workout).catch(missingWorkout) : null,
  ])
  return { ...program, left, viewData, workout }
}

async function loadViewData(view: ProgramView, programId: string, person: string | undefined, routineType: RoutineTypeId) {
  switch (view) {
    case "history":
      return {
        view,
        ...(await loadHistoryAndViews(programId, person)),
      } as const
    case "progress":
      return { view, progress: await loadProgressPage(person, routineType) } as const
    case "photos":
      return { view, photos: await loadPhotoSessions(person) } as const
    case "board":
    case "list":
      return { view, views: await loadBoardViews(savedViewScreen(BOARD_VIEW_KIND, programId)) } as const
    case "day":
    case "calendar":
      return { view } as const
  }
}

/**
 * A workout address that no longer opens, such as one thrown away after
 * nothing was ticked, shows the program as usual rather than an error page.
 * Any other failure still reaches the error page.
 */
function missingWorkout(error: unknown): null {
  if (error instanceof Error && error.message === FITNESS_ERRORS.workoutNotFound) return null
  throw error
}

export type ProgramPage = Awaited<ReturnType<typeof loadProgramPage>>

/**
 * History's workouts and the signed-in person's own saved views on this
 * program, both at once. A coach gets their own views, never the client's.
 */
async function loadHistoryAndViews(programId: string, person: string | undefined) {
  const [history, views] = await Promise.all([loadWorkoutHistory(person), loadSavedViews(programId)])
  return { history, views }
}
