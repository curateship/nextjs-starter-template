import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { EQUIPMENT } from "@/lib/fitness/exercise-catalog"
import { ROUTINE_TYPE_IDS } from "@/lib/fitness/routine-types"
import { EXPERIENCE, GOALS, PLAN_TEMPLATES } from "@/lib/fitness/templates"
import { createSampleProgram, loadNewProgramStart, loadProgramsOverview } from "@/server/fitness/programs-dashboard"
import { userGet, userPost } from "@/server/guards"
import { personName, programFor } from "@/server/fitness/access"
import { applyAiPlan, buildAiPlan } from "@/server/fitness/ai-plan"
import {
  currentPause,
  loadCalendar,
  loadScheduledDay,
  moveScheduled,
  pauseProgram,
  planExtra,
  removeExtra,
  resumeProgram,
  skipScheduled,
  todayFor,
} from "@/server/fitness/calendar"
import {
  addDayExercises,
  addIdeas,
  changeDayExercises,
  copyDayToDays,
  copyExerciseToDays,
  listIdeas,
  moveDayExercises,
  moveIdeas,
  moveToIdeas,
  removeDayExercises,
  removeIdeas,
  saveDayNote,
  swapWeekDays,
  updateIdea,
} from "@/server/fitness/board"
import { listProgramBin } from "@/server/fitness/bin"
import { checkInDue, listCheckIns } from "@/server/fitness/check-ins"
import { COACH_ROLE, listClients, listMyCoaches } from "@/server/fitness/coach"
import { listExercises } from "@/server/fitness/exercises"
import { screenPreferencesFor } from "@/server/fitness/profile"
import {
  createProgram,
  listPrograms,
  openProgramWorkout,
  renameProgram,
  runProgramAgain,
  setActiveProgram,
  setProgramArchived,
  setProgramPicture,
  setProgramWeeks,
} from "@/server/fitness/programs"
import { loadWeeklyGoal } from "@/server/fitness/progress"
import { setProgramShared } from "@/server/fitness/sharing"
import {
  applyTemplate,
  loadBaseline,
  loadCalisthenicsSettings,
  loadStrengthSettings,
  loadWeek,
  removeBaselineLift,
  removeDayExercise,
  reorderDayExercises,
  restWeekDay,
  saveBaseline,
  saveBaselineLift,
  saveCalisthenicsSettings,
  saveStrengthSettings,
  setSuperset,
  setWeekDay,
  updateDayExercise,
} from "@/server/fitness/week"
import { discardUntouchedWorkouts, lastTimesFor, openWorkout, setsDoneThisWeek } from "@/server/fitness/workouts"

export type { ProgramSummary } from "@/server/fitness/programs"
export type { Baseline, CalisthenicsSettings, DayExercise, StrengthSettings, WeekDay } from "@/server/fitness/week"
export type { CalendarDay } from "@/server/fitness/calendar"
export type { Idea } from "@/server/fitness/board"
export type { PlanDraft } from "@/server/fitness/ai-plan"

const id = z.string().min(1).max(36)
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const weekday = z.number().int().min(0).max(6)
const kg = z.number().min(0).max(1000)
const cm = z.number().min(0).max(400).nullable()

const baselineFields = z.object({
  bodyweightKg: kg.nullable(),
  heightCm: cm,
  chestCm: cm,
  waistCm: cm,
  hipsCm: cm,
  armCm: cm,
  thighCm: cm,
  goal: z.enum(GOALS.map((goal) => goal.id) as [string, ...string[]]).nullable(),
  experience: z.enum(EXPERIENCE.map((entry) => entry.id) as [string, ...string[]]).nullable(),
  equipment: z.array(z.enum(EQUIPMENT)).max(EQUIPMENT.length),
})

/** How many weeks a program runs; null runs for good. */
const programWeeks = z.number().int().min(1).max(104).nullable()

const liftFields = z.object({ exerciseId: id, weightKg: kg, reps: z.number().int().min(1).max(50) })

/**
 * The Programs dashboard: a person's programs, an unfinished workout to pick
 * up, the week's goal, coach requests, a coach's clients, and the weekly
 * check-in a coached person owes.
 */
const loadProgramsPageFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .inputValidator(z.object({ personId: id.optional() }))
  .handler(async ({ data, context }) => {
    const personId = data.personId ?? context.user.id
    const isCoach = context.user.role === COACH_ROLE
    const own = personId === context.user.id
    if (own) await discardUntouchedWorkouts(personId)
    return {
      personId,
      isCoach,
      today: await todayFor(context.user.id),
      programs: await listPrograms(context.user.id, personId),
      bin: await listProgramBin(context.user.id, personId),
      openWorkout: own ? await openWorkout(personId) : null,
      weeklyGoal: await loadWeeklyGoal(personId),
      preferences: await screenPreferencesFor(context.user.id, personId),
      coaches: own ? await listMyCoaches(personId) : [],
      clients: isCoach && own ? await listClients(context.user.id) : null,
      checkInDue: own ? await checkInDue(personId) : null,
      // A coach reads a client's here, and a person the ones they sent (pick 85).
      checkIns: await listCheckIns(context.user.id, personId),
    }
  })

export function loadProgramsPage(personId?: string) {
  return loadProgramsPageFn({ data: { personId } })
}

const overviewFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .handler(async ({ context }) => loadProgramsOverview(context.user.id))

/** Overview's figures: today, this week, records, bodyweight and the last four weeks. */
export function loadOverviewFigures() {
  return overviewFn()
}

const newProgramStartFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .inputValidator(z.object({ personId: id.optional() }))
  .handler(async ({ data, context }) => loadNewProgramStart(context.user.id, data.personId ?? context.user.id))

/** The answers a new program starts from, off that person's last one. */
export function loadProgramStart(personId?: string) {
  return newProgramStartFn({ data: { personId } })
}

const sampleFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .handler(async ({ context }) => createSampleProgram(context.user.id))

export function makeSampleProgram() {
  return sampleFn()
}

/** The New program window: name, routine type and starting data, saved together. */
const createProgramFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(
    z.object({
      name: z.string().max(80),
      routineType: z.enum(ROUTINE_TYPE_IDS),
      weeks: programWeeks.optional(),
      personId: id.optional(),
      baseline: baselineFields.partial().optional(),
      lifts: z.array(liftFields).max(30).optional(),
    })
  )
  .handler(async ({ data, context }) =>
    createProgram(context.user.id, data.personId ?? context.user.id, {
      ...data,
      baseline: data.baseline as Parameters<typeof createProgram>[2]["baseline"],
    })
  )

export function saveNewProgram(data: Parameters<typeof createProgramFn>[0]["data"]) {
  return createProgramFn({ data })
}

/**
 * One program's dashboard: its week, rules, starting data, and the lifts of
 * its own routine type, which are the only ones it offers.
 */
const loadProgramFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .inputValidator(z.object({ programId: id }))
  .handler(async ({ data, context }) => {
    const program = await programFor(context.user.id, data.programId)
    if (program.userId === context.user.id) await discardUntouchedWorkouts(program.userId)
    const today = await todayFor(program.userId)
    const pause = await currentPause(program.id, today)
    const week = await loadWeek(program.id)
    return {
      today,
      /** A coach copies their own programs to clients from the three dots. */
      viewerIsCoach: context.user.role === COACH_ROLE,
      pause: pause ? { fromDay: pause.fromDay, untilDay: pause.untilDay, reason: pause.reason } : null,
      program: {
        id: program.id,
        userId: program.userId,
        name: program.name,
        routineType: program.routineType,
        isActive: program.isActive,
        archived: Boolean(program.archivedAt),
        mine: program.userId === context.user.id,
        /** Named for a coach, so a client's program never reads as their own. */
        ownerName: program.userId === context.user.id ? null : await personName(program.userId),
        bannerUrl: program.bannerUrl,
        avatarUrl: program.avatarUrl,
        weeks: program.weeks,
      },
      strength: await loadStrengthSettings(program.id),
      calisthenics: await loadCalisthenicsSettings(program.id),
      week,
      ideas: await listIdeas(program.id),
      baseline: await loadBaseline(program.id),
      exercises: await listExercises(program.userId, undefined, program.routineType),
      preferences: await screenPreferencesFor(context.user.id, program.userId),
      weeklyGoal: await loadWeeklyGoal(program.userId, undefined, program.id),
      lastTimes: await lastTimesFor(
        program.userId,
        week.flatMap((day) => day.exercises.map((exercise) => exercise.exerciseId))
      ),
      weekSets: await setsDoneThisWeek(program.id, today),
      openWorkout: program.userId === context.user.id ? await openProgramWorkout(program.id) : null,
      templates: PLAN_TEMPLATES.filter((template) => template.routineType === program.routineType).map(
        ({ id: templateId, label, description }) => ({ id: templateId, label, description })
      ),
    }
  })

export function loadProgram(programId: string) {
  return loadProgramFn({ data: { programId } })
}

const loadCalendarFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .inputValidator(z.object({ programId: id, from: day, to: day }))
  .handler(async ({ data, context }) =>
    loadCalendar(context.user.id, data.programId, { from: data.from, to: data.to })
  )

export function loadProgramCalendar(programId: string, from: string, to: string) {
  return loadCalendarFn({ data: { programId, from, to } })
}

const loadScheduledDayFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .inputValidator(z.object({ scheduledId: id }))
  .handler(async ({ data, context }) => loadScheduledDay(context.user.id, data.scheduledId))

export function loadCalendarDay(scheduledId: string) {
  return loadScheduledDayFn({ data: { scheduledId } })
}

const programChangeFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(
    z.discriminatedUnion("action", [
      z.object({ action: z.literal("rename"), programId: id, name: z.string().max(80) }),
      z.object({ action: z.literal("activate"), programId: id }),
      z.object({ action: z.literal("archive"), programId: id, archived: z.boolean() }),
      z.object({ action: z.literal("share"), programId: id, shared: z.boolean() }),
      z.object({
        action: z.literal("picture"),
        programId: id,
        // An empty address clears the picture, the same as null.
        avatarUrl: z.string().trim().max(2048).nullable().transform((value) => value || null),
      }),
      z.object({
        action: z.literal("pause"),
        programId: id,
        fromDay: day,
        untilDay: day.nullable(),
        reason: z.enum(["holiday", "injury", "other"]),
      }),
      z.object({ action: z.literal("resume"), programId: id }),
      z.object({ action: z.literal("weeks"), programId: id, weeks: programWeeks }),
      z.object({ action: z.literal("runAgain"), programId: id }),
      z.object({ action: z.literal("move"), scheduledId: id, toDay: day }),
      z.object({ action: z.literal("planExtra"), programId: id, day, dayId: id.nullable().optional(), name: z.string().max(80).optional() }),
      z.object({ action: z.literal("removeExtra"), scheduledId: id }),
      z.object({ action: z.literal("skip"), scheduledId: id, skipped: z.boolean() }),
      z.object({ action: z.literal("template"), programId: id, templateId: z.string().max(40) }),
    ])
  )
  .handler(async ({ data, context }): Promise<{ shareCode?: string | null; done?: string[]; kept?: string[] }> => {
    const actor = context.user.id
    switch (data.action) {
      case "rename":
        await renameProgram(actor, data.programId, data.name)
        return {}
      case "activate":
        await setActiveProgram(actor, data.programId)
        return {}
      case "archive":
        await setProgramArchived(actor, data.programId, data.archived)
        return {}
      case "picture":
        await setProgramPicture(actor, data.programId, data.avatarUrl)
        return {}
      case "share":
        return setProgramShared(actor, data.programId, data.shared)
      case "pause":
        await pauseProgram(actor, data.programId, data)
        return {}
      case "resume":
        await resumeProgram(actor, data.programId)
        return {}
      case "weeks":
        await setProgramWeeks(actor, data.programId, data.weeks)
        return {}
      case "runAgain":
        await runProgramAgain(actor, data.programId)
        return {}
      case "move":
        await moveScheduled(actor, data.scheduledId, data.toDay)
        return {}
      case "planExtra":
        await planExtra(actor, data.programId, data)
        return {}
      case "removeExtra":
        await removeExtra(actor, data.scheduledId)
        return {}
      case "skip":
        await skipScheduled(actor, data.scheduledId, data.skipped)
        return {}
      case "template":
        await applyTemplate(actor, data.programId, data.templateId)
        return {}
    }
  })

export function changeProgram(data: Parameters<typeof programChangeFn>[0]["data"]) {
  return programChangeFn({ data })
}

/** The weight rules and training blocks. Which weekdays are workouts lives in the week itself. */
const strengthSettingsFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(
    z.object({
      programId: id,
      change: z
        .object({
          autoIncrease: z.boolean(),
          increaseKg: z.number().min(0).max(50),
          missesBeforeDrop: z.number().int().min(1).max(10),
          dropPercent: z.number().int().min(0).max(50),
          blockWeeks: z.number().int().min(0).max(12),
          lightWeekPercent: z.number().int().min(30).max(100),
        })
        .partial(),
    })
  )
  .handler(async ({ data, context }) => saveStrengthSettings(context.user.id, data.programId, data.change))

export function saveStrengthRules(data: Parameters<typeof strengthSettingsFn>[0]["data"]) {
  return strengthSettingsFn({ data })
}

/** Calisthenics' step-up rules: whether moves step up by themselves, and after how many good sessions in a row. */
const calisthenicsSettingsFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(
    z.object({
      programId: id,
      change: z.object({ autoStepUp: z.boolean(), sessionsToStep: z.number().int().min(1).max(5) }).partial(),
    })
  )
  .handler(async ({ data, context }) => saveCalisthenicsSettings(context.user.id, data.programId, data.change))

export function saveStepUpRules(data: Parameters<typeof calisthenicsSettingsFn>[0]["data"]) {
  return calisthenicsSettingsFn({ data })
}

const baselineFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ programId: id, change: baselineFields.partial() }))
  .handler(async ({ data, context }) =>
    saveBaseline(context.user.id, data.programId, data.change as Parameters<typeof saveBaseline>[2])
  )

export function saveProgramBaseline(data: Parameters<typeof baselineFn>[0]["data"]) {
  return baselineFn({ data })
}

const baselineLiftFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(
    z.discriminatedUnion("action", [
      liftFields.extend({ action: z.literal("save"), programId: id }),
      z.object({ action: z.literal("remove"), programId: id, exerciseId: id }),
    ])
  )
  .handler(async ({ data, context }) =>
    data.action === "save"
      ? saveBaselineLift(context.user.id, data.programId, data)
      : removeBaselineLift(context.user.id, data.programId, data.exerciseId)
  )

export function changeBaselineLift(data: Parameters<typeof baselineLiftFn>[0]["data"]) {
  return baselineLiftFn({ data })
}

const dayExerciseFields = {
  sets: z.number().int().min(1).max(20),
  reps: z.number().int().min(1).max(100),
  weightKg: kg,
  restSeconds: z.number().int().min(0).max(900),
  /** Calisthenics only: the move's rep range. */
  repsMin: z.number().int().min(1).max(100).nullable().optional(),
  repsMax: z.number().int().min(1).max(100).nullable().optional(),
}

const ids = z.array(id).min(1).max(100)
const weekdays = z.array(weekday).min(1).max(7)
const beforeId = id.nullable().optional()
const newExercises = z.array(z.object({ exerciseId: id, ...dayExerciseFields })).min(1).max(40)

/** What a Board change answers with: the day it landed on, and whether that day was made for it. */
type BoardAnswer = {
  dayId?: string | null
  madeDay?: boolean
  ids?: string[]
  done?: number[]
  kept?: number[]
  held?: number
}

/** The Board: moving, copying and changing exercises and days, one or several at a time, and Ideas. */
const boardChangeFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(
    z.discriminatedUnion("action", [
      z.object({ action: z.literal("move"), ids, weekday, beforeId }),
      z.object({ action: z.literal("swapDays"), programId: id, from: weekday, to: weekday }),
      z.object({ action: z.literal("copyDay"), dayId: id, weekdays }),
      z.object({ action: z.literal("copyExercise"), dayExerciseId: id, weekdays }),
      z.object({
        action: z.literal("change"),
        ids,
        change: z
          .object({ sets: dayExerciseFields.sets, reps: dayExerciseFields.reps, restSeconds: dayExerciseFields.restSeconds })
          .partial(),
      }),
      z.object({ action: z.literal("add"), programId: id, weekday, items: newExercises }),
      z.object({ action: z.literal("remove"), ids }),
      z.object({ action: z.literal("dayNote"), dayId: id, note: z.string().max(300) }),
      z.object({ action: z.literal("toIdeas"), ids, beforeId }),
      z.object({ action: z.literal("addIdeas"), programId: id, items: newExercises }),
      z.object({ action: z.literal("changeIdea"), ideaId: id, change: z.object(dayExerciseFields).partial() }),
      z.object({ action: z.literal("removeIdeas"), ids }),
      z.object({ action: z.literal("moveIdeas"), ids, weekday: weekday.nullable(), beforeId }),
    ])
  )
  .handler(async ({ data, context }): Promise<BoardAnswer> => {
    const actor = context.user.id
    switch (data.action) {
      case "move":
        return moveDayExercises(actor, data.ids, data)
      case "swapDays":
        await swapWeekDays(actor, data.programId, [data.from, data.to])
        return {}
      case "copyDay":
        await copyDayToDays(actor, data.dayId, data.weekdays)
        return {}
      case "copyExercise":
        return copyExerciseToDays(actor, data.dayExerciseId, data.weekdays)
      case "change":
        return changeDayExercises(actor, data.ids, data.change)
      case "add":
        return addDayExercises(actor, data.programId, data.weekday, data.items)
      case "remove":
        await removeDayExercises(actor, data.ids)
        return {}
      case "dayNote":
        await saveDayNote(actor, data.dayId, data.note)
        return {}
      case "toIdeas":
        return moveToIdeas(actor, data.ids, data.beforeId)
      case "addIdeas":
        return addIdeas(actor, data.programId, data.items)
      case "changeIdea":
        await updateIdea(actor, data.ideaId, data.change)
        return {}
      case "removeIdeas":
        await removeIdeas(actor, data.ids)
        return {}
      case "moveIdeas":
        return moveIdeas(
          actor,
          data.ids,
          data.weekday === null ? { ideas: true, beforeId: data.beforeId } : { weekday: data.weekday, beforeId: data.beforeId }
        )
    }
  })

export function changeBoard(data: Parameters<typeof boardChangeFn>[0]["data"]) {
  return boardChangeFn({ data })
}

/** The week: which weekdays are workouts, and each workout's exercises. */
const weekChangeFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(
    z.discriminatedUnion("action", [
      z.object({ action: z.literal("setDay"), programId: id, weekday, name: z.string().max(60) }),
      z.object({ action: z.literal("restDay"), dayId: id }),
      z.object({
        action: z.literal("updateExercise"),
        dayExerciseId: id,
        change: z.object({ ...dayExerciseFields, exerciseId: id }).partial(),
      }),
      z.object({ action: z.literal("removeExercise"), dayExerciseId: id }),
      z.object({ action: z.literal("reorderExercises"), dayId: id, ids: z.array(id).max(40) }),
      z.object({ action: z.literal("superset"), dayExerciseId: id, joined: z.boolean() }),
    ])
  )
  .handler(async ({ data, context }): Promise<{ id?: string }> => {
    const actor = context.user.id
    switch (data.action) {
      case "setDay":
        return setWeekDay(actor, data.programId, data.weekday, data.name)
      case "restDay":
        await restWeekDay(actor, data.dayId)
        return {}
      case "updateExercise":
        await updateDayExercise(actor, data.dayExerciseId, data.change)
        return {}
      case "removeExercise":
        await removeDayExercise(actor, data.dayExerciseId)
        return {}
      case "reorderExercises":
        await reorderDayExercises(actor, data.dayId, data.ids)
        return {}
      case "superset":
        await setSuperset(actor, data.dayExerciseId, data.joined)
        return {}
    }
  })

export function changeWeek(data: Parameters<typeof weekChangeFn>[0]["data"]) {
  return weekChangeFn({ data })
}

const aiPlanFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ programId: id, daysPerWeek: z.number().int().min(1).max(6) }))
  .handler(async ({ data, context }) => buildAiPlan(context.user.id, data.programId, data))

export function askForAiPlan(programId: string, daysPerWeek: number) {
  return aiPlanFn({ data: { programId, daysPerWeek } })
}

const saveAiPlanFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(
    z.object({
      programId: id,
      draft: z.object({
        days: z
          .array(
            z.object({
              weekday,
              name: z.string().min(1).max(60),
              exercises: z.array(z.object({ exerciseId: id, name: z.string().max(80), ...dayExerciseFields })).max(10),
            })
          )
          .min(1)
          .max(7),
      }),
    })
  )
  .handler(async ({ data, context }) => applyAiPlan(context.user.id, data.programId, data.draft))

export function saveAiPlan(programId: string, draft: Parameters<typeof saveAiPlanFn>[0]["data"]["draft"]) {
  return saveAiPlanFn({ data: { programId, draft } })
}
