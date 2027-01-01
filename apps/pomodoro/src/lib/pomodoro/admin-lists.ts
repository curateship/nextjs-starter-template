/**
 * What the operator lists under /admin can be asked for: every sort column,
 * every filter, and the reader for the one filter that is not a fixed list.
 *
 * One file, because three places need the same answer and they must not
 * disagree. The route checks the address against these, the server function
 * validates against these, and the table draws its headings from these. Held
 * apart from `@/server/pomodoro/admin` so a route can import a list without
 * dragging the database driver into the browser bundle.
 */

/** The largest page any operator list will hand back. */
export const ADMIN_PAGE_SIZE_MAX = 100

export const TASK_STATUS_FILTERS = [
  "all",
  "active",
  "completed",
  "carried",
  "abandoned",
] as const
export const TASK_SORT_COLUMNS = [
  "title",
  "person",
  "date",
  "status",
  "pomodoros",
  "created",
] as const
export type TaskSortColumn = (typeof TASK_SORT_COLUMNS)[number]

/** A task's standing, as Flowfly words it. */
export const TASK_STATUS_LABELS: Record<string, string> = {
  active: "Active",
  completed: "Done",
  carried: "Carried over",
  abandoned: "Abandoned",
}

/** What kind of timer run it was, as Flowfly words it. */
export const SESSION_MODE_LABELS: Record<string, string> = {
  focus: "Focus",
  short: "Short break",
  long: "Long break",
}

/** How a timer run stands, as Flowfly words it. */
export const SESSION_STATUS_LABELS: Record<string, string> = {
  running: "Running",
  paused: "Paused",
  completed: "Finished",
  cancelled: "Cancelled",
}

export const SESSION_MODE_FILTERS = ["all", "focus", "short", "long"] as const
export const SESSION_STATUS_FILTERS = [
  "all",
  "running",
  "paused",
  "completed",
  "cancelled",
] as const
export const SESSION_SORT_COLUMNS = [
  "person",
  "mode",
  "status",
  "length",
  "started",
] as const
export type SessionSortColumn = (typeof SESSION_SORT_COLUMNS)[number]

export const ROOM_PHASE_FILTERS = [
  "all",
  /** Every room that isn't closed, which is what Rooms starts on. */
  "open",
  /** Open, and not booked for later: Overview's Rooms live now. */
  "live",
  "waiting",
  "focus",
  "short",
  "long",
  "closed",
] as const
export const ROOM_VISIBILITY_FILTERS = ["all", "public", "unlisted"] as const
export const ROOM_SORT_COLUMNS = [
  "name",
  "host",
  "phase",
  "members",
  "created",
] as const
export type RoomSortColumn = (typeof ROOM_SORT_COLUMNS)[number]

export const REPORT_STATUSES = ["pending", "resolved", "dismissed"] as const
export type ReportStatus = (typeof REPORT_STATUSES)[number]
/** Work for an admin says "Needs you" (Tyler's polish pick, 1 Jan 2027). */
export const REPORT_STATUS_LABELS: Record<string, string> = { pending: "Needs you", resolved: "Resolved", dismissed: "Dismissed" }
export const REPORT_STATUS_FILTERS = ["all", ...REPORT_STATUSES] as const
export const REPORT_SORT_COLUMNS = [
  "context",
  "room",
  "reporter",
  "status",
  "created",
] as const
export type ReportSortColumn = (typeof REPORT_SORT_COLUMNS)[number]

/** Weekly rooms: still booking, or stopped by the host's Cancel the series. */
export const ROOM_REPEAT_STATUS_FILTERS = ["all", "active", "cancelled"] as const
export const ROOM_REPEAT_SORT_COLUMNS = [
  "name",
  "host",
  "next",
  "created",
] as const
export type RoomRepeatSortColumn = (typeof ROOM_REPEAT_SORT_COLUMNS)[number]

export const INVITE_STATUS_FILTERS = [
  "all",
  "queued",
  "sent",
  "failed",
  "cancelled",
] as const
export const INVITE_STATUS_LABELS: Record<string, string> = {
  queued: "Waiting to send",
  sent: "Sent",
  failed: "Failed",
  cancelled: "Cancelled",
}
export const INVITE_SORT_COLUMNS = ["room", "email", "status", "created"] as const
export type InviteSortColumn = (typeof INVITE_SORT_COLUMNS)[number]

export const TASK_REPEAT_SORT_COLUMNS = ["title", "person", "created"] as const
export type TaskRepeatSortColumn = (typeof TASK_REPEAT_SORT_COLUMNS)[number]

/**
 * `?user=<account id>` is how the Focus data page hands a person to the Tasks
 * and Sessions pages. Only the shape is checked here; whether that account
 * exists is the list's own answer, and an empty table is the honest one for an
 * id that does not.
 */
const USER_ID_PATTERN = /^[A-Za-z0-9_-]{1,36}$/

export function readUserFilter(value: unknown) {
  return typeof value === "string" && USER_ID_PATTERN.test(value)
    ? value
    : undefined
}

/** Bans and hidden profiles (admin task 05): one page, three tabs. */
export const SAFETY_TABS = ["bans", "hidden", "suspensions"] as const
export type SafetyTab = (typeof SAFETY_TABS)[number]
/** Needs you: what waits for an admin, the longest wait first. */
export const NEED_SORT_COLUMNS = ["what", "who", "since"] as const
export type NeedSortColumn = (typeof NEED_SORT_COLUMNS)[number]
/** Every heading the three kinds have between them. One a kind hasn't got sorts it by when. */
export const SAFETY_SORT_COLUMNS = ["who", "room", "handle", "reason", "by", "ends", "created"] as const
export type SafetySortColumn = (typeof SAFETY_SORT_COLUMNS)[number]

/** Public profiles: every profile with a handle. */
export const PROFILE_VISIBILITY_FILTERS = ["all", "public", "private", "hidden"] as const
export const PROFILE_SORT_COLUMNS = ["name", "handle", "focus", "page", "board", "followers", "updated"] as const
export type ProfileSortColumn = (typeof PROFILE_SORT_COLUMNS)[number]

/** Member uploads: every background and sound a member uploaded or generated. */
export const UPLOAD_PURPOSE_FILTERS = ["all", "background", "sound"] as const
export const UPLOAD_SORT_COLUMNS = ["file", "owner", "size", "used", "sharing", "created"] as const
export type UploadSortColumn = (typeof UPLOAD_SORT_COLUMNS)[number]

/** Member task tags. */
export const TAG_SORT_COLUMNS = ["name", "owner", "tasks", "created"] as const
export type TagSortColumn = (typeof TAG_SORT_COLUMNS)[number]


/** Follows and cheers: one page, two tabs. */
export const FOLLOW_TABS = ["follows", "cheers"] as const
/** "most" orders follows by how many the follower has, biggest first. */
export const FOLLOW_SORT_COLUMNS = ["from", "to", "most", "cheer", "created"] as const
export type FollowSortColumn = (typeof FOLLOW_SORT_COLUMNS)[number]

/** Blocks: every block, or the most blocked accounts with their count. */
export const BLOCK_TABS = ["blocks", "most"] as const
/** "count" and "last" are Most blocked's own. */
export const BLOCK_SORT_COLUMNS = ["blocker", "blocked", "created", "count", "last"] as const
export type BlockSortColumn = (typeof BLOCK_SORT_COLUMNS)[number]

/** Achievements: who earned which badge. The badge filter is checked by id. */
export const ACHIEVEMENT_SORT_COLUMNS = ["person", "badge", "earned"] as const
export type AchievementSortColumn = (typeof ACHIEVEMENT_SORT_COLUMNS)[number]

/** Focus groups. */
export const GROUP_SORT_COLUMNS = ["name", "owner", "members", "created"] as const
export type GroupSortColumn = (typeof GROUP_SORT_COLUMNS)[number]

/** AI generations. */
export const GENERATION_KIND_FILTERS = ["all", "background", "soundscape"] as const
export const GENERATION_STATUS_FILTERS = ["all", "queued", "running", "ready", "failed"] as const
export const GENERATION_SORT_COLUMNS = ["prompt", "person", "status", "created"] as const
export type GenerationSortColumn = (typeof GENERATION_SORT_COLUMNS)[number]

// ---------------------------------------------------------------------------
// Projects (admin task 07)
// ---------------------------------------------------------------------------

export const PROJECT_STATE_FILTERS = ["all", "live", "archived"] as const
export const PROJECT_VISIBILITY_FILTERS = ["all", "public", "private"] as const
export const PROJECT_TARGET_FILTERS = ["all", "target", "none"] as const
export const PROJECT_SORT_COLUMNS = ["name", "owner", "tasks", "hours", "target", "state", "public", "created"] as const
export type ProjectSortColumn = (typeof PROJECT_SORT_COLUMNS)[number]

// ---------------------------------------------------------------------------
// Made-up members, the watch page (live activity task 05)
// ---------------------------------------------------------------------------

export const SIMULATED_TABS = ["today", "paused", "all"] as const
export type SimulatedTab = (typeof SIMULATED_TABS)[number]
export const SIMULATED_SORT_COLUMNS = ["name", "where", "hours", "room", "lines", "paused"] as const
export type SimulatedSort = (typeof SIMULATED_SORT_COLUMNS)[number]
/** The schedule is 24 hours and the room presets a handful, so both are sorted where they are drawn. */
export const SCHEDULE_SORT_COLUMNS = ["hour", "focusing", "rooms"] as const
export type ScheduleSortColumn = (typeof SCHEDULE_SORT_COLUMNS)[number]
export const PRESET_SORT_COLUMNS = ["name", "focus", "short", "long", "auto", "sound", "background"] as const
export type PresetSortColumn = (typeof PRESET_SORT_COLUMNS)[number]
export const LINE_SORT_COLUMNS = ["line", "who", "when", "cost"] as const
export type LineSortColumn = (typeof LINE_SORT_COLUMNS)[number]
