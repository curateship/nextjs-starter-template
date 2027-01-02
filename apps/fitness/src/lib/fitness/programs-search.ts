import { EQUIPMENT, MUSCLES, type Equipment, type Muscle } from "@/lib/fitness/exercise-catalog"
import { ROUTINE_TYPE_IDS, type RoutineTypeId } from "@/lib/fitness/routine-types"
import { readDirection, readOneOf, readSearchText } from "@/lib/nav/list-search"

/**
 * What the Programs dashboard's address holds (Tyler, 1 Jan 2027, pick 21), so
 * a reload, Back or a link in an old notice opens the same list, tab and
 * record. `/programs` alone is Overview. `/exercises` sends its older links
 * here (`src/routes/_authenticated/exercises.tsx`).
 */
export const PROGRAMS_SECTIONS = ["overview", "programs", "exercises", "clients"] as const
export type ProgramsSection = (typeof PROGRAMS_SECTIONS)[number]

export const PROGRAMS_SECTION_LABELS: Record<ProgramsSection, string> = {
  overview: "Overview",
  programs: "Programs",
  exercises: "Exercises",
  clients: "Clients",
}

/** The Programs list's tabs after the first: what waits for an answer, the check-ins, and the Bin. */
const PROGRAMS_SHOWS = ["needs", "checkins", "bin"] as const
export type ProgramsShow = (typeof PROGRAMS_SHOWS)[number]

/** The Programs list's Status row. Archived ones show only when it is picked. */
export const PROGRAM_STATUSES = ["active", "notActive", "paused", "archived"] as const
type ProgramStatus = (typeof PROGRAM_STATUSES)[number]

/** What a coach looks for among their clients. */
export const CLIENT_NEEDS = ["missed", "checkIn", "waiting"] as const
export type ClientNeed = (typeof CLIENT_NEEDS)[number]

/** Every list's sortable columns. */
const ORDERS = ["name", "type", "status", "next", "days", "muscle", "equipment", "movement", "last", "week", "missed", "checkIn"] as const
export type ProgramsOrder = (typeof ORDERS)[number]

/**
 * The rows of the left ⋮'s Settings an address can open, by the row's own id
 * (`components/fitness/programs/programs-menu.tsx`). Never renamed: old
 * Settings links are sent to them.
 */
export const PROGRAMS_SETTINGS = [
  "fitness-calendar-feed",
  "fitness-coaches",
  "fitness-my-units",
  "fitness-warm-ups",
  "fitness-sex",
  "fitness-new-accounts",
  "fitness-site-reminders",
] as const

export type ProgramsSearch = {
  section?: ProgramsSection
  show?: ProgramsShow
  /** The open record: a program, an exercise or a client. */
  open?: string
  /** A coach looking at one client's programs. */
  person?: string
  /** Words to find, in the list showing. */
  q?: string
  /** The column sorted by, and which way. Each list has its own order when absent. */
  order?: ProgramsOrder
  direction?: "asc" | "desc"
  status?: ProgramStatus
  /** Programs with a public page. */
  shared?: "yes"
  /** Exercises of one routine type, strength when absent. */
  type?: RoutineTypeId
  muscle?: Muscle
  equipment?: Equipment
  /** Only the person's own exercises. */
  mine?: "yes"
  /** Only the ones marked painful. */
  painful?: "yes"
  /** Exercises in one list, without the body part headings. */
  flat?: "yes"
  need?: ClientNeed
  /** The row of the left ⋮ an address opens. The frame takes it out again once the ⋮ shuts. */
  setting?: (typeof PROGRAMS_SETTINGS)[number]
}

/** What each list keeps between visits: its filters, never the words typed. */
export const PROGRAMS_KEPT_FILTERS = ["status", "shared", "type", "muscle", "equipment", "mine", "painful", "flat", "need"] as const

const YES = ["yes"] as const
const readId = (value: unknown) => (typeof value === "string" && /^[\w-]{1,36}$/.test(value) ? value : undefined)

export function readProgramsSearch(search: Record<string, unknown>): ProgramsSearch {
  const person = readId(search.person)
  const show = readOneOf(search.show, PROGRAMS_SHOWS)
  // A client's programs, and the tabs, are all the Programs list's.
  const section = readOneOf(search.section, PROGRAMS_SECTIONS) ?? (person || show ? "programs" : undefined)
  return {
    section: section === "overview" ? undefined : section,
    show,
    open: readId(search.open),
    person,
    q: readSearchText(search.q),
    order: readOneOf(search.order, ORDERS),
    direction: readDirection(search.direction),
    status: readOneOf(search.status, PROGRAM_STATUSES),
    shared: readOneOf(search.shared, YES),
    type: readOneOf(search.type, ROUTINE_TYPE_IDS),
    muscle: readOneOf(search.muscle, MUSCLES),
    equipment: readOneOf(search.equipment, EQUIPMENT),
    mine: readOneOf(search.mine, YES),
    painful: readOneOf(search.painful, YES),
    flat: readOneOf(search.flat, YES),
    need: readOneOf(search.need, CLIENT_NEEDS),
    setting: readOneOf(search.setting, PROGRAMS_SETTINGS),
  }
}

export const programsSectionOf = (search: ProgramsSearch): ProgramsSection => search.section ?? "overview"
