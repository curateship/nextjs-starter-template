import { and, asc, count, eq, gte, inArray, isNull, lte, ne, notInArray, or, sql, type SQL } from "drizzle-orm"

import type { AttentionHeading } from "@/lib/project/attention-headings"
import { PROJECT_ERRORS } from "@/lib/project/errors"
import { addDays, daysBetween, localNow, momentOf } from "@/lib/project/days"
import type { MyPlace } from "@/lib/project/my-task-order"
import type { NoticeSwitchId } from "@/lib/project/notice-switches"
import { onlyMovesBlocks, storedNotesForCopy } from "@/lib/project/notes"
import { CLOSED_TASK_STATUSES, boardStatusOrder, isOpenStatus, PERSONAL_PROJECT_NAME, priorityRank, type ProjectColor, type TaskStatus } from "@/lib/project/rules"
import { now } from "@/server/auth/security"
import { db } from "@/server/db"
import { readCoverImages, SKY_COVER } from "@/lib/notes/page-cover"
import { checkCoverPictures } from "@/server/project/cover"
import { inTeam, requireSiteAdmin, requireTeamRunner, whoCanStillSee, type ProjectDb } from "@/server/project/access"
import { handedOutBy, openAsk } from "@/server/project/more-time"
import { loadMyTaskOrder } from "@/server/project/my-task-order"
import { loadNoticesOff } from "@/server/project/notice-switches"
import { loadProjectsPage, type ProjectListRow } from "@/server/project/projects"
import { listTeamNames } from "@/server/project/record-team"
import { adminViewScreen, type SavedView } from "@/server/project/saved-views"
import {
  projectProjectMembers,
  projectProjects,
  projectSiteAdminPrefs,
  projectTasks,
  projectTeamMembers,
  projectTeams,
} from "@/server/project/schema"
import { listTaskCards, type TaskCard } from "@/server/project/tasks"
import { loadNeedsAttention } from "@/server/project/team-running"
import { listSavedViews } from "@/server/saved-views"
import { customShellUsers } from "@/server/schema"

/**
 * The site admin's My dashboard (Admin task 03, Tyler, 23 Oct 2026): "it
 * wont work like 'my dashboard' my dashboard has things like checkin and
 * checkout which an admin wont need. Admin dashboard should have tasks that
 * are assigned to me and personal tasks." The middle is every task handed to
 * them in any team plus their own list, with a Need your attention tab of the
 * tasks that need them across every team; the left is their own page, whose
 * Projects blocks draw every open project. Every "today" is in the zone from
 * their My settings.
 */

/** A row's project, named as the site admin reads it across teams: "My team · Website", or "Just me". */
type Named = { projectId: string; projectName: string }

/** An ask for more time that falls to the site admin, for its Yes and No. */
export type AttentionAsk = {
  askedByName: string
  /** The day asked for. */
  day: string
  reason: string
}

/** Someone Hand to offers on a task with nobody on it. */
export type HandToPerson = { userId: string; name: string; avatarUrl: string }

/**
 * The Needs you tab: each task once, in heading order and, under a heading,
 * the order its reader gives (oldest ask, soonest due, longest stuck first),
 * with what its heading's buttons need.
 */
export type AdminAttention = {
  tasks: TaskCard[]
  heading: Record<string, AttentionHeading>
  asks: Record<string, AttentionAsk>
  /** The project's people, then the site admin, for each task with nobody on it. */
  handTo: Record<string, HandToPerson[]>
  /** "Stuck for 3 days", for a task that is there because of how long it has been so. */
  howLong: Record<string, string>
}

/** A face on a Projects card. */
export type ProjectFace = { id: string; name: string; avatarUrl: string }

/**
 * What a Projects block adds to its project (task "My dashboard/01 Project
 * cards", Tyler, 29 Oct 2026, drawn by the Projects block since 6 Nov 2026):
 * who's on it, and what got finished lately.
 */
export type AdminProjectCards = {
  /** Up to four people on each project besides its lead, and how many that is in all. */
  people: Record<string, { faces: ProjectFace[]; total: number }>
  /** Tasks finished on each of the last 14 days in their zone, oldest first, today last. */
  finished: Record<string, number[]>
}

export type AdminProject = { name: string; color: ProjectColor; teamName: string | null; movable: boolean }

export type AdminDashboard = {
  me: { id: string; name: string; email: string; avatarUrl: string }
  /** Their own page of notes and "/" blocks at the top of the left panel, as saved, or "". */
  page: string
  /** Their page reads only until they unlock it in My settings. */
  pageLocked: boolean
  /**
   * Their page's cover from the shell's Cover photo row: a picture, "sky" for
   * the drawn sky, or null for none; and the pictures kept as tiles.
   */
  cover: { url: string | null; images: string[] }
  /** The zone saved in My settings; null until the dashboard first saves the browser's. */
  savedZone: string | null
  /** The zone every "today" here is counted in, and today in it. */
  zone: string
  today: string
  tasks: TaskCard[]
  /** My own order on the List, per heading. */
  myOrder: MyPlace[]
  views: SavedView[]
  viewScreen: string
  noticesOff: NoticeSwitchId[]
  statusOrder: TaskStatus[]
  /** Everyone on a team, for the bulk menu's Hand to; a project refuses anyone not on it. */
  people: { id: string; name: string; avatarUrl: string }[]
  /** Each project's team, so a task opened here asks its own team's questions. */
  projectTeams: Record<string, string>
  /**
   * Each project as the table's Project chip draws it: its own name without
   * the team ("Just me" for their own list), its colour, its team's name (null
   * for their own list), and whether a task can move into it (open and shared).
   */
  projectInfo: Record<string, AdminProject>
  attention: AdminAttention
  /** Every team's open shared projects, for the Projects blocks, whose status the browser works out from late tasks. */
  projects: ProjectListRow[]
  projectCards: AdminProjectCards
}

/** The zone the dashboard counts in before one is saved. */
const FALLBACK_ZONE = "UTC"
/** Due this week: today and the six days after it. */
const WEEK_DAYS_AHEAD = 6

export async function loadAdminDashboard(userId: string, database = db, at = new Date()): Promise<AdminDashboard> {
  await requireSiteAdmin(userId, database)
  const [me] = await database
    .select({ name: customShellUsers.name, email: customShellUsers.email, avatarUrl: customShellUsers.avatarUrl })
    .from(customShellUsers)
    .where(eq(customShellUsers.id, userId))
  const [prefs] = await database
    .select({
      timeZone: projectSiteAdminPrefs.timeZone,
      statusOrder: projectSiteAdminPrefs.statusOrder,
      notes: projectSiteAdminPrefs.notes,
      notesLocked: projectSiteAdminPrefs.notesLocked,
      coverUrl: projectSiteAdminPrefs.coverUrl,
      coverImages: projectSiteAdminPrefs.coverImages,
    })
    .from(projectSiteAdminPrefs)
    .where(eq(projectSiteAdminPrefs.userId, userId))
  const zone = prefs?.timeZone ?? FALLBACK_ZONE
  const today = localNow(at, zone).day
  const teams = await listTeamNames(database)
  const teamIds = teams.map((team) => team.id)
  // Shared, open projects in the real teams: never anyone's own list, never a site admin's space.
  const sharedOpen: SQL = teamIds.length
    ? and(
        inArray(projectProjects.teamId, teamIds),
        isNull(projectProjects.personalUserId),
        isNull(projectProjects.archivedAt)
      )!
    : sql`false`
  const { label, projectTeams, projectInfo } = await projectLabeller(userId, database)
  const projects = (await loadProjectsPage(userId, database)).projects.filter(
    (project) => !project.personal && !project.archived
  )

  const mine = await listTaskCards(
    and(
      eq(projectTasks.assigneeUserId, userId),
      isNull(projectProjects.archivedAt),
      ne(projectTasks.status, "archived"),
      or(isNull(projectProjects.personalUserId), eq(projectProjects.personalUserId, userId))
    ),
    database
  )

  return {
    me: { id: userId, name: me.name, email: me.email, avatarUrl: me.avatarUrl ?? "" },
    page: prefs?.notes ?? "",
    pageLocked: prefs?.notesLocked ?? false,
    // A site admin with no saved prefs yet starts on the drawn sky, as every one did before 0180.
    cover: prefs ? { url: prefs.coverUrl, images: readCoverImages(prefs.coverImages) } : { url: SKY_COVER, images: [] },
    savedZone: prefs?.timeZone ?? null,
    zone,
    today,
    // Waiting first, as on an employee's My dashboard: those need an answer first.
    tasks: label([...mine.filter((card) => card.waiting), ...mine.filter((card) => !card.waiting)]),
    myOrder: await loadMyTaskOrder(userId, database),
    views: (await listSavedViews(userId, adminViewScreen(userId), database)) as SavedView[],
    viewScreen: adminViewScreen(userId),
    noticesOff: await loadNoticesOff(userId, database),
    statusOrder: boardStatusOrder(prefs?.statusOrder ?? []),
    people: teamIds.length
      ? (
          await database
            .selectDistinct({ id: customShellUsers.id, name: customShellUsers.name, avatarUrl: customShellUsers.avatarUrl })
            .from(projectTeamMembers)
            .innerJoin(customShellUsers, eq(customShellUsers.id, projectTeamMembers.userId))
            .where(inArray(projectTeamMembers.teamId, teamIds))
            .orderBy(asc(customShellUsers.name))
        ).map((person) => ({ ...person, avatarUrl: person.avatarUrl ?? "" }))
      : [],
    projectTeams,
    projectInfo,
    attention: await attentionTasks({
      userId,
      teams,
      sharedOpen,
      label,
      database,
      at,
      kinds: MY_HELP_KINDS,
      // Their own overdue tasks, "Just me" ones too, which Catch up moves together.
      overdue: mine.filter((card) => isMyOverdue(card, today, at)),
      dueFrom: today,
    }),
    projects,
    // Every open project, so a Projects block picked a moment ago draws in full at once.
    projectCards: await projectCardExtras(projects, today, zone, database),
  }
}

/**
 * Names each row's project with its team, "My team · Website", since the
 * dashboard mixes every team; a site admin's own list reads "Just me". Also
 * each project's team, and what the table's Project chip shows and offers.
 */
async function projectLabeller(userId: string, database: ProjectDb) {
  const rows = await database
    .select({
      id: projectProjects.id,
      name: projectProjects.name,
      color: projectProjects.color,
      archivedAt: projectProjects.archivedAt,
      personalUserId: projectProjects.personalUserId,
      teamId: projectTeams.id,
      teamName: projectTeams.name,
      teamOwner: projectTeams.personalUserId,
    })
    .from(projectProjects)
    .innerJoin(projectTeams, eq(projectTeams.id, projectProjects.teamId))
    .where(or(isNull(projectProjects.personalUserId), eq(projectProjects.personalUserId, userId)))
  const names = new Map(
    rows.map((row) => [row.id, row.personalUserId ? PERSONAL_PROJECT_NAME : `${row.teamName} · ${row.name}`])
  )
  return {
    label: <T extends Named>(items: T[]): T[] =>
      items.map((item) => ({ ...item, projectName: names.get(item.projectId) ?? item.projectName })),
    projectTeams: Object.fromEntries(rows.map((row) => [row.id, row.teamId])),
    projectInfo: Object.fromEntries(
      rows.map((row): [string, AdminProject] => [
        row.id,
        {
          name: row.personalUserId ? PERSONAL_PROJECT_NAME : row.name,
          color: row.color,
          teamName: row.teamOwner ? null : row.teamName,
          movable: !row.personalUserId && !row.archivedAt && !row.teamOwner,
        },
      ])
    ),
  }
}

/** Soonest due first; then the higher priority; then by title. */
function bySoonest(a: TaskCard, b: TaskCard) {
  return (
    (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999") ||
    priorityRank(a.priority) - priorityRank(b.priority) ||
    a.title.localeCompare(b.title)
  )
}

/**
 * Asks for more time that fall to the site admin: nobody else handed the
 * task out, they handed it out themselves, or whoever did can no longer see
 * it. Oldest ask first.
 */
async function waitingOn(userId: string, sharedOpen: SQL, database: ProjectDb) {
  const rows = await database
    .select({ task: projectTasks, project: projectProjects, askedByName: customShellUsers.name })
    .from(projectTasks)
    .innerJoin(projectProjects, eq(projectProjects.id, projectTasks.projectId))
    .innerJoin(customShellUsers, eq(customShellUsers.id, projectTasks.moreTimeByUserId))
    .where(and(sharedOpen, isNull(projectTasks.deletedAt), notInArray(projectTasks.status, CLOSED_TASK_STATUSES)))
    .orderBy(asc(projectTasks.moreTimeAskedAt))
  const asks = new Map<string, AttentionAsk>()
  for (const { task, project, askedByName } of rows) {
    const ask = openAsk(task)
    if (!ask) continue
    const hander = handedOutBy(task)
    const fallsToMe =
      !hander || hander === userId || (await whoCanStillSee(project, [hander], database)).length === 0
    if (fallsToMe) asks.set(task.id, { askedByName, day: ask.day, reason: ask.reason })
  }
  return asks
}

/** What Needs attention finds, in the order its headings come in the tab. */
const HELP_KINDS = ["stuck", "overdue", "not_accepted", "review_waiting", "picked_many", "untouched"] as const
type HelpKind = (typeof HELP_KINDS)[number]
/** My dashboard's: the rest are the team's own to sort out, on its dashboard. */
const MY_HELP_KINDS: readonly HelpKind[] = ["stuck", "overdue", "untouched"]

/** Each team's tasks that need help, as `loadNeedsAttention` works them out, longest first, each under its first heading. */
async function needsHelp(
  userId: string,
  teams: { id: string }[],
  wanted: readonly HelpKind[],
  database: typeof db,
  at: Date
) {
  const found = new Map<string, { kind: HelpKind; howLong: string }>()
  for (const team of teams) {
    const rows = await inTeam(team.id, () => loadNeedsAttention(userId, database, at))
    for (const { taskId, kind, howLong } of rows) {
      if (!wanted.includes(kind)) continue
      const kept = found.get(taskId)
      if (!kept || HELP_KINDS.indexOf(kind) < HELP_KINDS.indexOf(kept.kind)) found.set(taskId, { kind, howLong })
    }
  }
  return found
}

/** Open, accepted, not put aside, and past its day or its time. */
function isMyOverdue(card: TaskCard, today: string, at: Date) {
  return (
    !card.waiting &&
    isOpenStatus(card.status) &&
    !(card.snoozedUntil && card.snoozedUntil > today) &&
    Boolean((card.dueDate && card.dueDate < today) || (card.dueAt && new Date(card.dueAt) < at))
  )
}

/**
 * The Needs you tab's tasks: those handed to the site admin and not accepted,
 * asks waiting on them, tasks with nobody on them, and the ones that need
 * help. Each task once, under its first heading.
 */
async function attentionTasks({
  userId,
  teams,
  sharedOpen,
  label = (items) => items,
  database,
  at,
  kinds,
  overdue = [],
  dueFrom,
}: {
  userId: string
  teams: { id: string }[]
  sharedOpen: SQL
  label?: (items: TaskCard[]) => TaskCard[]
  database: typeof db
  at: Date
  kinds: readonly HelpKind[]
  /** The site admin's own overdue tasks, which stand under Overdue with the teams'. */
  overdue?: TaskCard[]
  /** Today, where the tab also lists what is due in the week from it. */
  dueFrom?: string
}): Promise<AdminAttention> {
  const open = and(sharedOpen, notInArray(projectTasks.status, CLOSED_TASK_STATUSES))
  const handed = (await listTaskCards(and(open, eq(projectTasks.assigneeUserId, userId)), database)).filter(
    (card) => card.waiting
  )
  const asks = await waitingOn(userId, sharedOpen, database)
  const nobody = await unassigned(userId, sharedOpen, database)
  const help = await needsHelp(userId, teams, kinds, database, at)
  const due = dueFrom
    ? (
        await listTaskCards(
          and(open, gte(projectTasks.dueDate, dueFrom), lte(projectTasks.dueDate, addDays(dueFrom, WEEK_DAYS_AHEAD))),
          database
        )
      ).sort(bySoonest)
    : []

  const heading = new Map<string, AttentionHeading>()
  const put = (ids: Iterable<string>, under: AttentionHeading) => {
    for (const id of ids) if (!heading.has(id)) heading.set(id, under)
  }
  put(handed.map((card) => card.id), "handed")
  put(asks.keys(), "waiting")
  put(nobody.cards.map((card) => card.id), "unassigned")
  for (const kind of HELP_KINDS) {
    put([...help].filter(([, of]) => of.kind === kind).map(([id]) => id), kind)
    if (kind === "overdue") put(overdue.sort(bySoonest).map((card) => card.id), kind)
  }
  put(due.map((card) => card.id), "due")

  // The cards already read are kept; the asks' and the ones needing help are read in one go.
  const byId = new Map([...handed, ...nobody.cards, ...overdue, ...due].map((card) => [card.id, card]))
  const missing = [...heading.keys()].filter((id) => !byId.has(id))
  if (missing.length) {
    for (const card of await listTaskCards(and(sharedOpen, inArray(projectTasks.id, missing)), database)) byId.set(card.id, card)
  }
  const ids = [...heading.keys()].filter((id) => byId.has(id))
  const under = (key: AttentionHeading) => ids.filter((id) => heading.get(id) === key)
  return {
    tasks: label(ids.map((id) => byId.get(id)!)),
    heading: Object.fromEntries(ids.map((id) => [id, heading.get(id)!])),
    asks: Object.fromEntries(under("waiting").map((id) => [id, asks.get(id)!])),
    handTo: Object.fromEntries(under("unassigned").map((id) => [id, nobody.people.get(id)!])),
    howLong: Object.fromEntries(
      ids.flatMap((id) => {
        const found = help.get(id)
        return found && found.kind === heading.get(id) ? [[id, found.howLong]] : []
      })
    ),
  }
}

/** One team's Needs you tab on the Team dashboard, the site admin's alone. */
export async function loadTeamNeedsYou(userId: string, database = db, at = new Date()): Promise<AdminAttention> {
  const { teamId } = await requireTeamRunner(userId, database)
  return attentionTasks({
    userId,
    teams: [{ id: teamId }],
    sharedOpen: and(
      eq(projectProjects.teamId, teamId),
      isNull(projectProjects.personalUserId),
      isNull(projectProjects.archivedAt)
    )!,
    database,
    at,
    kinds: HELP_KINDS,
  })
}

/** Open tasks with nobody on them, soonest due first, each with the people Hand to offers. */
async function unassigned(userId: string, sharedOpen: SQL, database: ProjectDb) {
  const cards = (
    await listTaskCards(
      and(sharedOpen, notInArray(projectTasks.status, CLOSED_TASK_STATUSES), isNull(projectTasks.assigneeUserId)),
      database
    )
  ).sort(bySoonest)
  const projectIds = [...new Set(cards.map((card) => card.projectId))]
  const members = projectIds.length
    ? await database
        .select({
          projectId: projectProjectMembers.projectId,
          userId: customShellUsers.id,
          name: customShellUsers.name,
          avatarUrl: customShellUsers.avatarUrl,
        })
        .from(projectProjectMembers)
        .innerJoin(customShellUsers, eq(customShellUsers.id, projectProjectMembers.userId))
        .where(inArray(projectProjectMembers.projectId, projectIds))
        .orderBy(asc(customShellUsers.name))
    : []
  const [me] = await database
    .select({ name: customShellUsers.name, avatarUrl: customShellUsers.avatarUrl })
    .from(customShellUsers)
    .where(eq(customShellUsers.id, userId))
  const people = new Map<string, HandToPerson[]>(
    cards.map((card) => [
      card.id,
      [
        ...members
          .filter((member) => member.projectId === card.projectId)
          .map(({ userId: id, name, avatarUrl }) => ({ userId: id, name, avatarUrl: avatarUrl ?? "" })),
        // The site admin may take any task themselves.
        { userId, name: me.name, avatarUrl: me.avatarUrl ?? "" },
      ],
    ])
  )
  return { cards, people }
}

/** Days on a Projects card's line of finished tasks, today included. */
export const FINISHED_DAYS = 14
/** Faces on a Projects card besides the lead's. */
const FACES = 4

/** Each project's people besides its lead, and its tasks finished per day over the last 14 days. */
async function projectCardExtras(
  projects: ProjectListRow[],
  today: string,
  zone: string,
  database: ProjectDb
): Promise<Pick<AdminProjectCards, "people" | "finished">> {
  const ids = projects.map((project) => project.id)
  if (ids.length === 0) return { people: {}, finished: {} }
  const first = addDays(today, -(FINISHED_DAYS - 1))
  const [members, done] = await Promise.all([
    database
      .select({
        projectId: projectProjectMembers.projectId,
        id: customShellUsers.id,
        name: customShellUsers.name,
        avatarUrl: customShellUsers.avatarUrl,
      })
      .from(projectProjectMembers)
      .innerJoin(customShellUsers, eq(customShellUsers.id, projectProjectMembers.userId))
      .where(inArray(projectProjectMembers.projectId, ids))
      .orderBy(asc(customShellUsers.name)),
    database
      .select({ projectId: projectTasks.projectId, completedAt: projectTasks.completedAt })
      .from(projectTasks)
      .where(
        and(
          inArray(projectTasks.projectId, ids),
          isNull(projectTasks.deletedAt),
          eq(projectTasks.status, "done"),
          gte(projectTasks.completedAt, momentOf(first, "00:00", zone))
        )
      ),
  ])
  const lead = new Map(projects.map((project) => [project.id, project.lead?.id]))
  const people: AdminProjectCards["people"] = {}
  for (const member of members) {
    if (member.id === lead.get(member.projectId)) continue
    const entry = (people[member.projectId] ??= { faces: [], total: 0 })
    entry.total += 1
    if (entry.faces.length < FACES) {
      entry.faces.push({ id: member.id, name: member.name, avatarUrl: member.avatarUrl ?? "" })
    }
  }
  const finished: AdminProjectCards["finished"] = {}
  for (const row of done) {
    if (!row.completedAt) continue
    const index = daysBetween(first, localNow(row.completedAt, zone).day)
    if (index < 0 || index >= FINISHED_DAYS) continue
    const days = (finished[row.projectId] ??= Array<number>(FINISHED_DAYS).fill(0))
    days[index] += 1
  }
  return { people, finished }
}

/** The site admin's own time zone, from My settings. Their own list follows it too. */
export async function setAdminTimeZone(userId: string, timeZone: string, database = db) {
  await requireSiteAdmin(userId, database)
  const at = now()
  await database
    .insert(projectSiteAdminPrefs)
    .values({ userId, timeZone, updatedAt: at })
    .onConflictDoUpdate({ target: projectSiteAdminPrefs.userId, set: { timeZone, updatedAt: at } })
  await database
    .update(projectTeams)
    .set({ timeZone, updatedAt: at })
    .where(eq(projectTeams.personalUserId, userId))
}

/**
 * The site admin's own page at the top of My dashboard, already checked by
 * `adminPageSchema`. Like a project's page it has no task, so no File block,
 * uploaded picture or Video or Promo card. It alone keeps the dashboard
 * blocks: Projects, Habit, Rating calendar and Rating trend.
 */
export async function setAdminPage(userId: string, notes: string, database = db) {
  await requireSiteAdmin(userId, database)
  // A locked page takes its blocks in another order and nothing else, as a project's page.
  const [prefs] = await database
    .select({ locked: projectSiteAdminPrefs.notesLocked, notes: projectSiteAdminPrefs.notes })
    .from(projectSiteAdminPrefs)
    .where(eq(projectSiteAdminPrefs.userId, userId))
  const kept = storedNotesForCopy(notes, { noTask: true, dashboard: true })
  if (prefs?.locked && !onlyMovesBlocks(prefs.notes, kept, { dashboard: true })) {
    throw new Error(PROJECT_ERRORS.adminPageLocked)
  }
  const at = now()
  await database
    .insert(projectSiteAdminPrefs)
    .values({ userId, notes: kept, updatedAt: at })
    .onConflictDoUpdate({ target: projectSiteAdminPrefs.userId, set: { notes: kept, updatedAt: at } })
}

/**
 * Their page's cover as its Cover photo row saves it (Tyler, 11 Nov 2026:
 * "Shell row exactly", in place of the Daily card's Sky row): the pick, ""
 * for none, "sky" for the drawn sky or a picture, and the pictures kept as
 * tiles. A picture new to the page must be one they uploaded, as a team's.
 */
export async function setAdminPageCover(
  userId: string,
  { coverUrl, coverImages }: { coverUrl: string; coverImages: string[] },
  database = db
) {
  await requireSiteAdmin(userId, database)
  const [prefs] = await database
    .select({ coverUrl: projectSiteAdminPrefs.coverUrl, coverImages: projectSiteAdminPrefs.coverImages })
    .from(projectSiteAdminPrefs)
    .where(eq(projectSiteAdminPrefs.userId, userId))
  await checkCoverPictures(
    userId,
    { url: coverUrl, images: coverImages },
    { url: prefs?.coverUrl ?? null, images: readCoverImages(prefs?.coverImages) },
    database
  )
  const at = now()
  const cover = { coverUrl: coverUrl || null, coverImages }
  await database
    .insert(projectSiteAdminPrefs)
    .values({ userId, ...cover, updatedAt: at })
    .onConflictDoUpdate({ target: projectSiteAdminPrefs.userId, set: { ...cover, updatedAt: at } })
}

/** The projects "Use on every dashboard" changes: every team's, archived ones too. A "Just me" list has no cover. */
const withACover = isNull(projectProjects.personalUserId)
/** The teams it changes. The one that only holds the site admin's own list has no page. */
const withAPage = isNull(projectTeams.personalUserId)

/** How many projects and teams "Use on every dashboard" changes, for its question. */
export async function loadCoverReach(userId: string, database = db) {
  await requireSiteAdmin(userId, database)
  const [[projects], [teams]] = await Promise.all([
    database.select({ total: count() }).from(projectProjects).where(withACover),
    database.select({ total: count() }).from(projectTeams).where(withAPage),
  ])
  return { projects: projects.total, teams: teams.total }
}

/**
 * One cover on every project, every team and the site admin's own My dashboard
 * (Shell look, part 27), all of them or none. An employee's own page keeps the
 * cover they picked. The picture must be their own upload, or one a page
 * already has.
 */
export async function setCoverEverywhere(
  userId: string,
  { coverUrl, coverImages }: { coverUrl: string; coverImages: string[] },
  database = db
) {
  await requireSiteAdmin(userId, database)
  const [projects, teams, [own]] = await Promise.all([
    database.select({ url: projectProjects.bannerUrl, images: projectProjects.coverImages }).from(projectProjects).where(withACover),
    database.select({ url: projectTeams.photoUrl, images: projectTeams.coverImages }).from(projectTeams).where(withAPage),
    database
      .select({ url: projectSiteAdminPrefs.coverUrl, images: projectSiteAdminPrefs.coverImages })
      .from(projectSiteAdminPrefs)
      .where(eq(projectSiteAdminPrefs.userId, userId)),
  ])
  const had = [...projects, ...teams, ...(own ? [own] : [])].flatMap(({ url, images }) => [
    ...(url ? [url] : []),
    ...readCoverImages(images),
  ])
  await checkCoverPictures(userId, { url: coverUrl, images: coverImages }, { url: null, images: had }, database)
  const at = now()
  const picked = coverUrl || null
  await database.transaction(async (tx) => {
    await tx.update(projectProjects).set({ bannerUrl: picked, coverImages }).where(withACover)
    await tx.update(projectTeams).set({ photoUrl: picked, coverImages, updatedAt: at }).where(withAPage)
    const cover = { coverUrl: picked, coverImages, updatedAt: at }
    await tx
      .insert(projectSiteAdminPrefs)
      .values({ userId, ...cover })
      .onConflictDoUpdate({ target: projectSiteAdminPrefs.userId, set: cover })
  })
}

/**
 * Their own page locked so it reads only, or unlocked again, from My settings
 * (Tyler, 6 Nov 2026: "lock the notes option is missing"). Theirs alone.
 */
export async function setAdminPageLock(userId: string, locked: boolean, database = db) {
  await requireSiteAdmin(userId, database)
  const at = now()
  await database
    .insert(projectSiteAdminPrefs)
    .values({ userId, notesLocked: locked, updatedAt: at })
    .onConflictDoUpdate({ target: projectSiteAdminPrefs.userId, set: { notesLocked: locked, updatedAt: at } })
}

/** The site admin's Board columns dragged into a new order: theirs alone. */
export async function setAdminStatusOrder(userId: string, statusOrder: TaskStatus[], database = db) {
  await requireSiteAdmin(userId, database)
  const at = now()
  await database
    .insert(projectSiteAdminPrefs)
    .values({ userId, statusOrder, updatedAt: at })
    .onConflictDoUpdate({ target: projectSiteAdminPrefs.userId, set: { statusOrder, updatedAt: at } })
}
