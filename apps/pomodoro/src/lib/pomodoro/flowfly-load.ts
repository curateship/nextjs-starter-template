import {
  loadPomodoroReportsPage,
  loadPomodoroRoomRepeatsPage,
  loadPomodoroRoomsPage,
  loadPomodoroSessionsPage,
  loadPomodoroTaskRepeatsPage,
  loadPomodoroTasksPage,
} from "@/lib/api/pomodoro/admin"
import { loadPomodoroAchievementsPage } from "@/lib/api/pomodoro/admin-achievements"
import { loadCatalogPage } from "@/lib/api/pomodoro/admin-catalog"
import { loadPomodoroProfilesPage } from "@/lib/api/pomodoro/admin-profiles"
import { loadPomodoroProjectsPage } from "@/lib/api/pomodoro/admin-projects"
import { listPomodoroRoomPresets, loadPomodoroInvitesPage } from "@/lib/api/pomodoro/admin-rooms"
import { loadPomodoroSafetyPage } from "@/lib/api/pomodoro/admin-safety"
import {
  loadSimulatedLinesPage,
  loadSimulatedSchedule,
  loadSimulatedWatchPage,
} from "@/lib/api/pomodoro/admin-simulated"
import { loadPomodoroBlocksPage, loadPomodoroFollowsPage, loadPomodoroGroupsPage } from "@/lib/api/pomodoro/admin-social"
import {
  loadPomodoroGenerationsPage,
  loadPomodoroTagsPage,
  loadPomodoroUploadsPage,
} from "@/lib/api/pomodoro/admin-uploads-tags"
import { loadPomodoroSettings } from "@/lib/api/pomodoro/app-settings"
import { loadFlowflyNeeds } from "@/lib/api/pomodoro/flowfly"
import {
  flowflySectionOf,
  sortOf,
  USUAL_ROOM_PHASE,
  usualReportStatus,
  type FlowflySearch,
  type FlowflyTab,
} from "@/lib/pomodoro/flowfly-search"

/**
 * The rows of the tab showing, as the address asks for them. With `id`, only
 * that row: the record open from a link, when it isn't on the page showing.
 */
async function readTab(tab: FlowflyTab, search: FlowflySearch, id?: string) {
  // The address was checked by `readFlowflySearch` against this tab's own lists.
  const s = search as Record<string, never>
  const q = search.q ?? ""
  const order = sortOf(tab, search) as { sort: never; direction: "asc" | "desc" }
  const paging = { page: search.page ?? 1, pageSize: search.size, id }
  switch (tab) {
    case "rooms":
      return { tab, data: await loadPomodoroRoomsPage({ search: q, phase: s.phase ?? USUAL_ROOM_PHASE, visibility: s.visibility, ...order, ...paging }) }
    case "weekly":
      return { tab, data: await loadPomodoroRoomRepeatsPage({ search: q, status: s.status, ...order, ...paging }) }
    case "invites":
      return { tab, data: await loadPomodoroInvitesPage({ search: q, status: s.status, ...order, ...paging }) }
    case "presets": {
      const [presets, { catalog }] = await Promise.all([listPomodoroRoomPresets(), loadPomodoroSettings()])
      return { tab, data: { presets, catalog } }
    }
    case "profiles":
      return { tab, data: await loadPomodoroProfilesPage({ search: q, visibility: s.visibility, ...order, ...paging }) }
    case "badges":
      return { tab, data: await loadPomodoroAchievementsPage({ search: q, badgeId: s.badge, userId: s.user, ...order, ...paging }) }
    case "madeup":
      return { tab, data: await loadSimulatedWatchPage({ tab: s.tab, search: q, ...order, ...paging }) }
    case "schedule":
      return { tab, data: await loadSimulatedSchedule() }
    case "lines":
      return { tab, data: await loadSimulatedLinesPage({ ...order, ...paging }) }
    case "reports":
      return { tab, data: await loadPomodoroReportsPage({ search: q, status: s.status ?? usualReportStatus(search), person: s.person, ...order, ...paging }) }
    case "needs":
      return { tab, data: await loadFlowflyNeeds({ ...order, ...paging }) }
    case "bans":
      return { tab, data: await loadPomodoroSafetyPage({ tab: s.tab, search: q, ...order, ...paging }) }
    case "blocks":
      return { tab, data: await loadPomodoroBlocksPage({ tab: s.tab, search: q, user: s.user, ...order, ...paging }) }
    case "groups":
      return { tab, data: await loadPomodoroGroupsPage({ search: q, user: s.user, ...order, ...paging }) }
    case "follows":
    case "cheers":
      return { tab, data: await loadPomodoroFollowsPage({ tab, search: q, user: s.user, ...order, ...paging }) }
    case "tasks":
      return { tab, data: await loadPomodoroTasksPage({ search: q, status: s.status, userId: s.user ?? null, projectId: s.project, ...order, ...paging }) }
    case "sessions":
      return { tab, data: await loadPomodoroSessionsPage({ search: q, mode: s.mode, status: s.status, userId: s.user ?? null, ...order, ...paging }) }
    case "repeats":
      return { tab, data: await loadPomodoroTaskRepeatsPage({ search: q, userId: s.user ?? null, ...order, ...paging }) }
    case "projects":
      return {
        tab,
        data: await loadPomodoroProjectsPage({ search: q, user: s.user, state: s.state, visibility: s.visibility, target: s.target, ...order, ...paging }),
      }
    case "tags":
      return { tab, data: await loadPomodoroTagsPage({ search: q, user: s.user, ...order, ...paging }) }
    case "backgrounds":
    case "sounds":
      return {
        tab,
        data: await loadCatalogPage({
          kind: tab === "sounds" ? "sound" : "theme",
          search: q,
          status: s.status,
          access: s.access,
          tag: s.tag ?? null,
          ...order,
          ...paging,
        }),
      }
    case "uploads":
      return { tab, data: await loadPomodoroUploadsPage({ search: q, purpose: s.purpose, user: s.user, sharing: s.sharing, ...order, ...paging }) }
    case "generations":
      return { tab, data: await loadPomodoroGenerationsPage({ search: q, kind: s.kind, status: s.status, user: s.user, ...order, ...paging }) }
  }
}

type FlowflyTabData = Awaited<ReturnType<typeof readTab>>
/** What one tab's list is handed. */
export type FlowflyDataOf<Tab extends FlowflyTab> = FlowflyTabData extends infer Each
  ? Each extends { tab: infer Its; data: infer Data }
    ? Tab extends Its
      ? Data
      : never
    : never
  : never

export type FlowflyLoaded =
  | { section: "overview"; tab: null }
  /** `section` is the tab: the frame keeps each tab's rows, filters and open record apart. */
  | ({ section: FlowflyTab } & FlowflyTabData)

/** What the route reads for the address. */
export async function loadFlowfly(search: FlowflySearch, tab: FlowflyTab | null): Promise<FlowflyLoaded> {
  if (!tab || flowflySectionOf(search) === "overview") return { section: "overview", tab: null }
  const loaded = await readTab(tab, search)
  return { section: tab, ...loaded }
}

/** A tab's rows, whichever of its lists is asked for. */
type FlowflyRowOf<Tab extends FlowflyTab> = FlowflyDataOf<Tab> extends { list: infer List }
  ? List extends { rows: (infer Row)[] }
    ? Row
    : never
  : never

/** What a list starts on hides some rows, and a record is found whichever it is. */
const EVERYTHING: Partial<Record<FlowflyTab, FlowflySearch>> = { rooms: { phase: "all" }, reports: { status: "all" } }

/** One row of a list by its id, or null when it is gone. `kind` is Bans' and Blocks' own filter. */
export async function loadFlowflyRow<Tab extends FlowflyTab>(tab: Tab, id: string, kind?: string): Promise<FlowflyRowOf<Tab> | null> {
  const { data } = await readTab(tab, kind ? { tab: kind } : (EVERYTHING[tab] ?? {}), id)
  const rows = "list" in data ? (data.list.rows as FlowflyRowOf<Tab>[]) : []
  return rows[0] ?? null
}
