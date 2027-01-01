import { and, asc, count, eq, gte, isNotNull, isNull, ne, sql } from "drizzle-orm"
import { alias, unionAll } from "drizzle-orm/pg-core"

import { db } from "@/server/db"
import { listAdminBoard } from "@/server/pomodoro/admin-leaderboard"
import { emptiesLast, onlyRow } from "@/server/pomodoro/admin-list-sql"
import { countWaitingShares } from "@/server/pomodoro/admin-shared-media"
import {
  focusSessions,
  pomodoroCatalogItems,
  pomodoroGroups,
  pomodoroMediaUploads,
  pomodoroProfiles,
  pomodoroProjects,
  pomodoroRoomRepeats,
  pomodoroTags,
  pomodoroTaskSteps,
  pomodoroTaskTags,
  roomBans,
  roomInvites,
  roomMemberships,
  roomMessages,
  roomReports,
  rooms,
  tasks,
} from "@/server/pomodoro/schema"
import { isReal } from "@/server/pomodoro/simulated-controls"
import { readSimulatedSummary } from "@/server/pomodoro/simulated-watch"
import { customShellUsers as users } from "@/server/schema"
import type { NeedSortColumn } from "@/lib/pomodoro/admin-lists"

/**
 * What the Flowfly admin dashboard reads beyond its lists (Tyler, 13 Nov
 * 2026): the Dashboards block's counts, the Needs you tab, and the
 * five Overview widgets. Every figure comes from a count the old pages or the
 * bell already made, read in one place so the block, the widgets and the
 * sections agree.
 */

/** A room open now: not closed, not waiting for its booked start. The chat page's own rule. */
const liveRoom = and(isNull(rooms.closedAt), sql`${rooms.phase} not in ('closed', 'scheduled')`)

/** A line a word filter held back and nobody has dealt with. */
const heldLine = and(isNotNull(roomMessages.heldAt), isNull(roomMessages.deletedAt), eq(roomMessages.broadcast, false))

/** A shared file waiting for its first check. `countWaitingShares`'s own rule. */
const waitingShare = and(
  eq(pomodoroMediaUploads.shared, true),
  isNotNull(pomodoroMediaUploads.shareWaitingSince),
  isNull(pomodoroMediaUploads.deletedAt)
)

/**
 * The Dashboards block's counts and the tabs' own. A section counts its first
 * tab as it opens: rooms that aren't closed, accounts, the reports waiting for
 * an admin (Tyler's pick "Counts show waiting"), groups, tasks. Library counts
 * every background and sound, Draft and Live together (Tyler, 15 Nov 2026:
 * "it should show the amount of themes and sounds combineed"). `shares` is the
 * Member uploads tab's, and the reports, shares and held lines together are
 * Needs you's.
 */
export type FlowflyCounts = {
  rooms: number
  members: number
  safety: number
  social: number
  tasks: number
  library: number
  shares: number
  held: number
}

export async function readFlowflyCounts(): Promise<FlowflyCounts> {
  const [[roomTotal], [accountTotal], [pending], [groupTotal], [taskTotal], [catalogTotal], shares, [held]] = await Promise.all([
    db.select({ total: count() }).from(rooms).where(ne(rooms.phase, "closed")),
    db.select({ total: count() }).from(users),
    db.select({ total: count() }).from(roomReports).where(eq(roomReports.status, "pending")),
    db.select({ total: count() }).from(pomodoroGroups),
    db.select({ total: count() }).from(tasks),
    db.select({ total: count() }).from(pomodoroCatalogItems),
    countWaitingShares(),
    db.select({ total: count() }).from(roomMessages).where(heldLine),
  ])
  return {
    rooms: roomTotal?.total ?? 0,
    members: accountTotal?.total ?? 0,
    safety: pending?.total ?? 0,
    social: groupTotal?.total ?? 0,
    tasks: taskTotal?.total ?? 0,
    library: catalogTotal?.total ?? 0,
    shares,
    held: held?.total ?? 0,
  }
}

/** What waits for an admin: a report to decide, a shared file to approve, or a chat line a word filter held. */
export type FlowflyNeed = {
  /** The report's, the file's or the line's own id. */
  id: string
  kind: "report" | "share" | "held"
  /** A report's kind, or what the shared file is for. */
  topic: string
  /** The shared file's name, when it has one. */
  name: string | null
  /** Why it was reported, or what the held line says. */
  words: string
  /** Who reported, shared or wrote it. Nobody for a report from a signed-out reader. */
  personId: string | null
  personName: string | null
  personEmail: string | null
  roomId: string | null
  roomName: string | null
  since: string
}

/**
 * Needs you, Safety's second tab and Overview's widget (Tyler's pick): reports
 * to decide, shared files to approve and held chat lines as one list, the
 * longest wait first. Each asks the question its own count asks, so the tab's
 * number and its rows agree.
 */
export async function listFlowflyNeeds(query: {
  sort?: NeedSortColumn
  direction?: "asc" | "desc"
  page: number
  pageSize: number
  id?: string
}): Promise<{ rows: FlowflyNeed[]; total: number }> {
  const text = (value: unknown) => sql<string | null>`${value}::text`
  const personName = sql<string | null>`coalesce(${pomodoroProfiles.publicDisplayName}, ${users.name})`
  const waiting = unionAll(
    db
      .select({
        id: text(roomReports.id).as("id"),
        kind: sql<FlowflyNeed["kind"]>`'report'`.as("kind"),
        topic: text(roomReports.kind).as("topic"),
        name: text(null).as("name"),
        words: text(roomReports.reason).as("words"),
        personId: text(users.id).as("person_id"),
        personName: personName.as("person_name"),
        personEmail: text(users.email).as("person_email"),
        roomId: text(rooms.id).as("room_id"),
        roomName: text(rooms.name).as("room_name"),
        since: sql<Date>`${roomReports.createdAt}`.mapWith(roomReports.createdAt).as("since"),
      })
      .from(roomReports)
      .leftJoin(rooms, eq(rooms.id, roomReports.roomId))
      .leftJoin(users, eq(users.id, roomReports.reporterUserId))
      .leftJoin(pomodoroProfiles, eq(pomodoroProfiles.userId, users.id))
      .where(and(eq(roomReports.status, "pending"), query.id ? onlyRow(roomReports.id, query.id) : undefined)),
    db
      .select({
        id: text(pomodoroMediaUploads.mediaId).as("id"),
        kind: sql<FlowflyNeed["kind"]>`'share'`.as("kind"),
        topic: text(pomodoroMediaUploads.purpose).as("topic"),
        name: text(pomodoroMediaUploads.name).as("name"),
        words: text("").as("words"),
        personId: text(users.id).as("person_id"),
        personName: personName.as("person_name"),
        personEmail: text(users.email).as("person_email"),
        roomId: text(null).as("room_id"),
        roomName: text(null).as("room_name"),
        since: sql<Date>`${pomodoroMediaUploads.shareWaitingSince}`.mapWith(roomReports.createdAt).as("since"),
      })
      .from(pomodoroMediaUploads)
      .innerJoin(users, eq(users.id, pomodoroMediaUploads.userId))
      .leftJoin(pomodoroProfiles, eq(pomodoroProfiles.userId, users.id))
      .where(and(waitingShare, query.id ? onlyRow(pomodoroMediaUploads.mediaId, query.id) : undefined)),
    db
      .select({
        id: text(roomMessages.id).as("id"),
        kind: sql<FlowflyNeed["kind"]>`'held'`.as("kind"),
        topic: text("held").as("topic"),
        name: text(null).as("name"),
        words: text(roomMessages.body).as("words"),
        personId: text(users.id).as("person_id"),
        personName: personName.as("person_name"),
        personEmail: text(users.email).as("person_email"),
        roomId: text(rooms.id).as("room_id"),
        roomName: text(rooms.name).as("room_name"),
        since: sql<Date>`${roomMessages.heldAt}`.mapWith(roomReports.createdAt).as("since"),
      })
      .from(roomMessages)
      .innerJoin(rooms, eq(rooms.id, roomMessages.roomId))
      .innerJoin(users, eq(users.id, roomMessages.userId))
      .leftJoin(pomodoroProfiles, eq(pomodoroProfiles.userId, users.id))
      .where(and(heldLine, query.id ? onlyRow(roomMessages.id, query.id) : undefined))
  ).as("waiting")
  const column = { what: waiting.kind, who: waiting.personName, since: waiting.since }[query.sort ?? "since"]
  const [rows, [totalRow]] = await Promise.all([
    db
      .select()
      .from(waiting)
      .orderBy(emptiesLast(sql`${column}`, query.direction ?? "asc"), asc(waiting.since), asc(waiting.id))
      .limit(query.pageSize)
      .offset((query.page - 1) * query.pageSize),
    db.select({ total: count() }).from(waiting),
  ])
  return {
    rows: rows.map((row) => ({
      ...row,
      id: row.id ?? "",
      topic: row.topic ?? "",
      words: row.words ?? "",
      since: row.since.toISOString(),
    })),
    total: totalRow?.total ?? 0,
  }
}

/** The start of today in UTC, the day every admin figure counts in. */
function startOfUtcDay(at: Date) {
  return new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate()))
}

/** Focus today: focus finished since midnight UTC by real members (made-up members are left out). */
async function readFocusToday(at: Date) {
  const [row] = await db
    .select({
      seconds: sql<number>`coalesce(sum(${focusSessions.accumulatedSeconds}), 0)::int`,
      sessions: sql<number>`count(*)::int`,
      people: sql<number>`count(distinct ${focusSessions.userId})::int`,
    })
    .from(focusSessions)
    .where(
      and(
        eq(focusSessions.mode, "focus"),
        eq(focusSessions.status, "completed"),
        gte(focusSessions.completedAt, startOfUtcDay(at)),
        isReal(focusSessions.userId)
      )
    )
  return { seconds: row?.seconds ?? 0, sessions: row?.sessions ?? 0, people: row?.people ?? 0 }
}

/** Rooms live now: how many are open, how many people are in them, the held lines, and the busiest three. */
async function readRoomsLive() {
  // People in each room now, as a grouped sub-select joined back. A hand-made
  // correlated count in a one-table select loses its table names in drizzle
  // and quietly counts the wrong rows.
  const inRoom = db
    .select({ roomId: roomMemberships.roomId, people: sql<number>`count(*)::int`.as("people") })
    .from(roomMemberships)
    .where(isNull(roomMemberships.leftAt))
    .groupBy(roomMemberships.roomId)
    .as("in_room")
  const people = sql<number>`coalesce(${inRoom.people}, 0)::int`
  const [[open], [inside], [held], busiest] = await Promise.all([
    db.select({ total: count() }).from(rooms).where(liveRoom),
    db
      .select({ total: count() })
      .from(roomMemberships)
      .innerJoin(rooms, eq(rooms.id, roomMemberships.roomId))
      .where(and(liveRoom, isNull(roomMemberships.leftAt))),
    db.select({ total: count() }).from(roomMessages).where(heldLine),
    db
      .select({ id: rooms.id, name: rooms.name, people })
      .from(rooms)
      .leftJoin(inRoom, eq(inRoom.roomId, rooms.id))
      .where(liveRoom)
      .orderBy(sql`${people} desc`, asc(rooms.name))
      .limit(5),
  ])
  return { open: open?.total ?? 0, people: inside?.total ?? 0, held: held?.total ?? 0, busiest }
}

export async function readFlowflyOverview(at = new Date()) {
  const [focusToday, needs, roomsLive, madeUp, board] = await Promise.all([
    readFocusToday(at),
    listFlowflyNeeds({ page: 1, pageSize: 5 }),
    readRoomsLive(),
    readSimulatedSummary(at),
    listAdminBoard({ window: "week", page: 1, pageSize: 5, realOnly: true, now: at }),
  ])
  return {
    focusToday,
    needs,
    roomsLive,
    madeUp: {
      total: madeUp.total,
      focusedToday: madeUp.focusedToday,
      linesToday: madeUp.linesToday,
      centsToday: madeUp.centsToday,
      capCents: madeUp.capCents,
      roomsOpen: madeUp.roomsOpen,
      pausedAll: madeUp.pausedAll,
      paused: madeUp.paused,
      switches: madeUp.switches,
      lastRealSeenAt: madeUp.lastRealSeenAt,
    },
    topFocusers: board.rows.map((row) => ({ userId: row.userId, name: row.name, seconds: row.focusSeconds })),
  }
}

export type FlowflyOverview = Awaited<ReturnType<typeof readFlowflyOverview>>

/**
 * One task for its record on the Flowfly dashboard's right panel (Tyler's
 * pick "Task and session records"): its steps, tags, due date, project and
 * the timer runs counted on it, newest first. Admins read; nothing here
 * changes the task, which stays the member's to word.
 */
export async function readAdminTaskRecord(taskId: string) {
  const [[task], steps, tags, runs] = await Promise.all([
    db
      .select({
        id: tasks.id,
        dueDate: tasks.dueDate,
        priority: tasks.priority,
        estimated: tasks.estimatedPomodoros,
        completedAt: tasks.completedAt,
        project: pomodoroProjects.name,
      })
      .from(tasks)
      .leftJoin(pomodoroProjects, eq(pomodoroProjects.id, tasks.projectId))
      .where(eq(tasks.id, taskId))
      .limit(1),
    db
      .select({ id: pomodoroTaskSteps.id, title: pomodoroTaskSteps.title, done: pomodoroTaskSteps.done })
      .from(pomodoroTaskSteps)
      .where(eq(pomodoroTaskSteps.taskId, taskId))
      .orderBy(asc(pomodoroTaskSteps.sortOrder)),
    db
      .select({ name: pomodoroTags.name })
      .from(pomodoroTaskTags)
      .innerJoin(pomodoroTags, eq(pomodoroTags.id, pomodoroTaskTags.tagId))
      .where(eq(pomodoroTaskTags.taskId, taskId))
      .orderBy(asc(pomodoroTags.name)),
    db
      .select({
        id: focusSessions.id,
        mode: focusSessions.mode,
        status: focusSessions.status,
        seconds: focusSessions.accumulatedSeconds,
        createdAt: focusSessions.createdAt,
      })
      .from(focusSessions)
      .where(eq(focusSessions.taskId, taskId))
      .orderBy(sql`${focusSessions.createdAt} desc`)
      .limit(20),
  ])
  if (!task) return null
  return {
    dueDate: task.dueDate,
    priority: task.priority,
    estimated: task.estimated,
    completedAt: task.completedAt?.toISOString() ?? null,
    project: task.project,
    steps,
    tags: tags.map((tag) => tag.name),
    runs: runs.map((run) => ({ ...run, createdAt: run.createdAt.toISOString() })),
  }
}

export type AdminTaskRecord = NonNullable<Awaited<ReturnType<typeof readAdminTaskRecord>>>

/**
 * One room for its record on the Flowfly dashboard's right panel (Tyler's
 * picks "Room holds chat+reports" and "Room bans + weekly rule"): the
 * reports about it, its invitations, who is banned from it, and the weekly
 * rule that books it. Its chat is read by the chat card itself
 * (`loadPomodoroRoomChat`), which can let a held line through.
 */
export async function readAdminRoomRecord(roomId: string) {
  const reporter = alias(users, "room_record_reporter")
  const banned = alias(users, "room_record_banned")
  const [[room], reports, invites, bans] = await Promise.all([
    db
      .select({
        id: rooms.id,
        repeatId: rooms.repeatId,
        weekdays: pomodoroRoomRepeats.weekdays,
        startMinute: pomodoroRoomRepeats.startMinute,
        timezone: pomodoroRoomRepeats.timezone,
        repeatCancelledAt: pomodoroRoomRepeats.cancelledAt,
      })
      .from(rooms)
      .leftJoin(pomodoroRoomRepeats, eq(pomodoroRoomRepeats.id, rooms.repeatId))
      .where(eq(rooms.id, roomId))
      .limit(1),
    db
      .select({
        id: roomReports.id,
        kind: roomReports.kind,
        reason: roomReports.reason,
        status: roomReports.status,
        createdAt: roomReports.createdAt,
        reporterName: reporter.name,
      })
      .from(roomReports)
      .leftJoin(reporter, eq(reporter.id, roomReports.reporterUserId))
      .where(eq(roomReports.roomId, roomId))
      .orderBy(sql`${roomReports.createdAt} desc`)
      .limit(50),
    db
      .select({ id: roomInvites.id, email: roomInvites.email, status: roomInvites.status, createdAt: roomInvites.createdAt })
      .from(roomInvites)
      .where(eq(roomInvites.roomId, roomId))
      .orderBy(sql`${roomInvites.createdAt} desc`)
      .limit(100),
    db
      .select({ id: roomBans.id, userId: roomBans.userId, name: banned.name, createdAt: roomBans.createdAt })
      .from(roomBans)
      .innerJoin(banned, eq(banned.id, roomBans.userId))
      .where(eq(roomBans.roomId, roomId))
      .orderBy(sql`${roomBans.createdAt} desc`),
  ])
  if (!room) return null
  return {
    weekly: room.repeatId
      ? {
          id: room.repeatId,
          weekdays: room.weekdays ?? 0,
          startMinute: room.startMinute ?? 0,
          timezone: room.timezone ?? "UTC",
          stopped: Boolean(room.repeatCancelledAt),
        }
      : null,
    reports: reports.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() })),
    invites: invites.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() })),
    bans: bans.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() })),
  }
}

export type AdminRoomRecord = NonNullable<Awaited<ReturnType<typeof readAdminRoomRecord>>>
