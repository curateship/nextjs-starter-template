import { describeAuthError } from "@/lib/api/error-message"
import { googleCountStartsAt } from "@/lib/travel/google-day"
import { MAX_TRIP_DAYS } from "@/lib/travel/rules"

/**
 * The sentences Travel's server refuses with. They are thrown as the error's
 * message and shown to the person as they are, so each one says what happened
 * and, where there is one, what to do next.
 */
export const TRAVEL_ERRORS = {
  tripNotFound: "That trip doesn't exist or you can't see it.",
  activityNotFound: "That activity doesn't exist or you can't see it.",
  activityInBin: "That activity is in the trip's bin. Put it back from the Bin to open it.",
  dayOutOfRange: "That day isn't on this trip. Add a day first.",
  tripsPageLocked: "The page is locked. Unlock it from the ⋮ at the top first.",
  tripsPageTooLong: "The page is too long to save. Take something off it first.",
  tooManyDays: `A trip can have at most ${MAX_TRIP_DAYS} days.`,
  lastDay: "A trip needs at least one day.",
  noStartDate: "Give the trip a start date first.",
  endBeforeStart: "A trip can't end before it starts.",
  hoursEndFirst: "A day has to end after it starts, by 6:00 AM the next morning at the latest.",
  tooManyActivities: "A trip can hold at most 500 activities.",
  repeatNotFound: "That repeat doesn't exist or you can't see it.",
  tooManyRepeats: "A trip can hold at most 50 repeats. Delete one to add another.",
  repeatNoWeekday: "Pick at least one weekday for the repeat.",
  repeatEndsFirst: "The repeat's last day can't be before its first day.",
  repeatTimesTwice: "That repeat has the same time twice.",
  noDaysPicked: "Tick the days to change first.",
  stayCantRepeat: "A stay can't repeat. Take its nights off first.",
  notCopies: "Only copies of one activity can be joined: the same name, each on a day.",
  typeNotFound: "That activity type no longer exists.",
  otherTypeStays: "Other can't be removed. It is where a removed type's activities go unless you pick another.",
  targetTypeGone: "The type you picked to move them to was removed. Pick another one.",
  tooManyTypes: "You can have at most 30 activity types. Remove one to add another.",
  savedPlaceNotFound: "That saved place no longer exists.",
  blocksLocked: "The trip's blocks are locked. Unlock them from the trip's ⋮ first.",
  tooManySavedPlaces: "You can keep at most 500 saved places.",
  needsStartDate: "Add a start date to the trip first.",
  googleOff: "Google Maps isn't set up on this server yet. Add GOOGLE_MAPS_API_KEY to the app's settings.",
  googleFailed: "Google Maps didn't answer. Try again in a minute.",
  googleLimit: "You've used today's 100 Google lookups. Try again tomorrow.",
  linkNotAddress: "That isn't a web address. Type one like example.com.",
  linkNotHttps: "That isn't a web page's address. Type one like example.com.",
  linkTooLong: "That address is too long to keep in a note.",
  linkPrivate: "That address points inside a private network, so it can't be shown.",
  linkNotFound: "That website couldn't be found. Check the address.",
  unsplashOff: "Unsplash isn't set up on this server yet. Add UNSPLASH_ACCESS_KEY to the app's settings.",
  unsplashFailed: "Unsplash didn't answer. Try again in a minute.",
  unsplashBadLink: "That photo didn't come from Unsplash's search. Pick it again from the search.",
  aiOff: "AI isn't set up on this server yet. Add an AI key in Settings → AI.",
  aiFailed: "The booking email couldn't be read. Check it's the whole email, then try again.",
  aiLimit: "This month's AI allowance is used up, so AI can't be used again until the 1st.",
  draftFailed: "The AI didn't send back a plan it could use. Try again in a minute.",
  fillNoFreeTime: "That day has no free time of 45 minutes or more in its hours to fill.",
  fillNothingFits: "None of the AI's ideas fit the free time on that day. Try again in a minute.",
  fillNoGaps: "No day with plans has free time of 45 minutes or more in its hours. Draft a plan fills the empty days.",
  fillTooManyDays: "AI plans at most 14 days at a time. Untick some first.",
  timeTaken: "Something is on at that time now. Pick another one.",
  fillNothingFitsAnywhere: "None of the AI's ideas fit the free time on those days. Try again in a minute.",
  tipsNotesFull: "These notes are too long to add tips to. Shorten them, then try again.",
  tipsFailed: "The AI didn't send back tips it could use. Try again in a minute.",
  draftNeedsDestination: "Give the trip a destination first, in Trip settings, so the AI knows where to plan.",
  draftNoEmptyDays: "Every day already has something on it. A drafted plan only fills days with nothing planned.",
  bookingEmailEmpty: "Paste the booking email first.",
  bookingEmailTooLong: "A booking email can be at most 20,000 characters. Paste just the booking part.",
  pictureNeedsCredit: "An Unsplash photo needs its photographer's credit. Pick it again from the search.",
  pictureNotYours: "That picture isn't in your media library. Upload it again.",
  unknownTimeZone: "The server doesn't know that time zone. Pick a nearby city in the same zone.",
  tagNotFound: "No trip has that tag any more.",
  unknownCountry: "Travel doesn't know that country. Pick one from the list.",
  tooManySearches: "That's a lot of searches in a short while. Wait a few minutes, then try again.",
  noteNotFound: "That note no longer exists.",
  tooManyNotes: "A trip can hold at most 200 notes. Delete one to write another.",
  notMapsLink: "That isn't a Google Maps link. Copy the link from Share in Google Maps, then paste it.",
  mapsLinkNoPlace: "Google couldn't find a place from that link. Open the place itself in Google Maps and copy its link.",
  tooManyPhotos: "A card can hold at most 30 photos. Remove one to add another.",
  ideasFailed: "The AI didn't send back places it could use. Try again in a minute.",
  suggestedNoneNew: "You already have every place the AI suggested. Try again for others.",
  ideasNoneNew: "Every place the AI suggested is already on the trip. Try again for others.",
} as const

/** What the AI windows can be told that asking again can't change: the trip, or the server's setup, has to change first. */
const ASKING_AGAIN_WONT_HELP = new Set<string>([
  TRAVEL_ERRORS.draftNeedsDestination,
  TRAVEL_ERRORS.draftNoEmptyDays,
  TRAVEL_ERRORS.fillNoFreeTime,
  TRAVEL_ERRORS.fillNoGaps,
  TRAVEL_ERRORS.fillTooManyDays,
  TRAVEL_ERRORS.timeTaken,
  TRAVEL_ERRORS.dayOutOfRange,
  TRAVEL_ERRORS.tripNotFound,
  TRAVEL_ERRORS.aiOff,
  TRAVEL_ERRORS.aiLimit,
])

/** Whether Try again belongs under an error in an AI window (Travel polish 2, part 10). */
export function canAskAgain(message: string) {
  return !ASKING_AGAIN_WONT_HELP.has(message)
}

const KNOWN_MESSAGES = new Set<string>(Object.values(TRAVEL_ERRORS))

/**
 * A place added a second time is skipped, and the person is told where the
 * first one is (More Travel features part 3; Tyler: "Skip it, say where"),
 * such as "Kinkaku-ji is already on Day 2." or "Kinkaku-ji is already in Ideas."
 */
export function alreadyOnTripMessage(title: string, day: number | null) {
  return `${title.slice(0, 200)} is already ${day === null ? "in Ideas" : `on Day ${day}`}.`
}

// A trip runs to 365 days, so the day has up to three figures.
const ALREADY_ON_TRIP = /^[\s\S]{1,200} is already (in Ideas|on Day \d{1,3})\.$/

/** True for the message `alreadyOnTripMessage` writes, so a paste can list the place as skipped, not failed. */
export function isAlreadyOnTrip(message: string) {
  return ALREADY_ON_TRIP.test(message)
}

/** A saved place made or changed into one already kept is refused, naming it (Travel features 7, parts 1 and 3). */
export function alreadySavedMessage(title: string) {
  return `${title.slice(0, 200)} is already in Places.`
}

/** The place named in the message `alreadySavedMessage` writes, or null for any other message. */
export function alreadySavedName(message: string) {
  return /^([\s\S]{1,200}) is already in Places\.$/.exec(message)?.[1] ?? null
}

/** What a failure with no sentence of the app's own shows. */
export const UNKNOWN_ERROR = "Something went wrong. Try again."

/**
 * The day's 100 Google lookups are used, as the person reads it. The server's own sentence ends "Try again
 * tomorrow", because it can't know their clock; the browser says the time instead (Travel polish 4, part 30).
 */
export function googleLimitLine(now?: Date) {
  return `You've used today's 100 Google lookups. They start again at ${googleCountStartsAt(now)}.`
}

/** What a member reads in place of a line that says which key to add, since only an admin can (Travel polish 8, part 28). */
const MEMBER_LINES = new Map<string, string>([
  [TRAVEL_ERRORS.googleOff, "Google Maps isn't available yet."],
  [TRAVEL_ERRORS.unsplashOff, "Unsplash isn't available yet."],
])
let keysNamed = false

/** Travel's pages say whether an admin is reading. Only ever in the browser: a server has many readers at once. */
export function nameMissingKeys(named: boolean) {
  keysNamed = named
}

/** What to tell the person about a failed Travel request. */
export function getTravelErrorMessage(error: unknown) {
  const message = error instanceof Error ? error.message : ""
  const memberLine = keysNamed ? undefined : MEMBER_LINES.get(message)
  if (memberLine) return memberLine
  if (message === TRAVEL_ERRORS.googleLimit) return googleLimitLine()
  if (KNOWN_MESSAGES.has(message) || isAlreadyOnTrip(message) || alreadySavedName(message)) return message
  return describeAuthError(message) ?? firstValidationMessage(message) ?? UNKNOWN_ERROR
}

/**
 * A refused input arrives as the checker's list of issues written out as JSON.
 * The first issue's sentence is shown when it is one of ours.
 */
function firstValidationMessage(message: string): string | null {
  if (!message.startsWith("[")) return null
  try {
    const issues: unknown = JSON.parse(message)
    if (!Array.isArray(issues)) return null
    const first: unknown = issues[0]
    if (first && typeof first === "object" && "message" in first) {
      const text = (first as { message: unknown }).message
      return typeof text === "string" && !text.startsWith("Invalid") && !text.startsWith("Too") ? text : null
    }
    return null
  } catch {
    return null
  }
}
