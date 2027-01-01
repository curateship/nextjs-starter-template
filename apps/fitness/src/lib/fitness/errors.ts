import { describeAuthError } from "@/lib/api/error-message"

/**
 * The sentences Fitness's server refuses with. They are thrown as the error's
 * message and shown to the person as they are, so each one says what happened
 * and, where there is one, what to do next.
 */
export const FITNESS_ERRORS = {
  programNotFound: "That program doesn't exist or you can't see it.",
  programInBin: "This program is in the Bin. Put it back to open it.",
  notInBin: "That is no longer in the Bin.",
  notYoursForGood: "Only the person whose program it is can delete it for good.",
  sampleNotNeeded: "The sample is for an account with no programs yet.",
  sampleNotActive: "The sample can't be your active program. Make a program of your own first.",
  programArchived: "This program is archived. Bring it back to change it.",
  routineTypeNotLive: "That routine type isn't ready yet. Pick Strength training or Calisthenics.",
  nameNeeded: "Give it a name.",
  wrongRoutineType: "That exercise belongs to another routine type, so this program can't use it.",
  exerciseNotFound: "That exercise doesn't exist or you can't see it.",
  builtInExercise: "Built-in exercises can't be changed. Add your own instead.",
  exerciseHasSets:
    "This exercise has logged sets, so it can't be deleted. Its history would go with it.",
  weekDayNotFound: "That workout day no longer exists.",
  templateNotFound: "That starter week no longer exists. Pick another.",
  planExerciseNotFound: "That exercise is no longer in the plan.",
  scheduledNotFound: "That workout is no longer on the calendar.",
  dayTaken: "There's already a workout on that day. Move that one first.",
  datePaused: "The program is paused on that date. End the pause first.",
  dateAfterEnd: "The program is over by that date.",
  dateNotAhead: "Plan an extra on today or a later date.",
  dateNotPast: "Pick a date before today. For today, click Start workout.",
  dayNotYet: "That day hasn't come yet.",
  dayEmpty: "Add an exercise to this day first.",
  dayAlreadyDone: "This day is already done.",
  finishOpenFirst: "You have a workout open for this day. Finish that one.",
  ideaNotFound: "That idea is no longer on the list.",
  tooManyIdeas: "You have 100 ideas on this program. Delete one to add another.",
  pageLocked: "This page is locked. Unlock it to write.",
  tooManyNotes: "You have 200 notes on this program. Delete one to add another.",
  movePast: "A workout can only move to today or a later day.",
  skipHasWorkout: "This day already has a workout on it, so it can't be skipped.",
  programNotOver: "This program hasn't reached the end of its last week yet.",
  workoutNotFound: "That workout doesn't exist or you can't see it.",
  notYourWorkout: "Only the person who trained can change a workout. A coach can read it.",
  nothingLogged: "Tick at least one set before finishing. A workout with nothing ticked is thrown away when you leave it.",
  workoutFinished: "This workout is finished. Open it from History to change it.",
  setNotFound: "That set no longer exists.",
  alreadyPaused: "This program is already paused.",
  notPaused: "This program isn't paused.",
  pauseOrder: "The pause has to end on or after the day it starts.",
  photoNotFound: "That photo doesn't exist or you can't see it.",
  photoPlaceChanged: "That place changed while the photo was uploading. Look at the day, then add it again.",
  photoDayTaken: "You already have a photo day on that date. Open it, or pick another date.",
  photoTooBig: "That photo is over 15 MB. Pick a smaller one.",
  photoType: "Pick a JPEG, PNG, WebP or HEIC photo.",
  storageOff: "Photo storage isn't set up yet. The site admin turns it on in Settings, Storage.",
  pictureNotYours: "Pick a picture from your own uploads.",
  shareOff: "This program isn't shared any more.",
  notACoach: "Only a coach can do that.",
  clientAnswered: "This client has already answered.",
  notYourClient: "That person isn't one of your clients.",
  clientIsYou: "You can't be your own client.",
  clientNotMember: "That email belongs to an account that can't be coached.",
  coachNotFound: "That coach is no longer linked to you.",
  noteNeedsFinish: "A note can only go on a finished workout.",
  noteNotFound: "That note no longer exists.",
  noteNeeded: "Write something first.",
  checkInNoCoach: "The weekly check-in is for people with a coach.",
  copyNeedsOwnProgram: "Copy one of your own programs. This one belongs to a client.",
  aiNoKey: "AI isn't set up yet. The site admin adds a key in Settings, AI.",
  aiFailed: "The AI couldn't build a plan this time. Try again.",
  viewNotFound: "That view no longer exists.",
  tooManyViews: "You have 30 views on this program. Delete one to save another.",
} as const

const KNOWN_MESSAGES = new Set<string>(Object.values(FITNESS_ERRORS))

/** What to tell the person about a failed Fitness request. */
export function getFitnessErrorMessage(error: unknown) {
  const message = error instanceof Error ? error.message : typeof error === "string" ? error : ""
  if (KNOWN_MESSAGES.has(message)) return message
  if (message.includes("RATE_LIMITED")) return "That's a lot in a short time. Wait a while, then try again."
  return describeAuthError(message) ?? firstValidationMessage(message) ?? "Something went wrong. Try again."
}

/** A refused input arrives as zod's list of issues; the first one is enough. */
function firstValidationMessage(message: string) {
  if (!message.startsWith("[")) return null
  try {
    const issues = JSON.parse(message) as { message?: string }[]
    const first = issues[0]?.message
    return first ? first : null
  } catch {
    return null
  }
}
