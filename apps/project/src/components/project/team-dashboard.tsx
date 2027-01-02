import * as React from "react"
import { useNavigate, useRouter } from "@tanstack/react-router"
import {
  CalendarPlusIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CircleAlertIcon,
  ListTodoIcon,
  MegaphoneIcon,
  PartyPopperIcon,
  PlusIcon,
} from "lucide-react"

import { InviteView } from "@/components/project/invite"
import { MeetingForm, type MeetingFormTeam } from "@/components/project/meeting-form"
import { MeetingSidePanel } from "@/components/project/meeting-record"
import { NewMenu } from "@/components/project/new-menu"
import { NewTaskWithProjectPicker } from "@/components/project/new-task-header"
import { DayNumber, MonthGrid } from "@/components/project/month-grid"
import { TeamActivity } from "@/components/project/project-activity"
import { AnnouncementCard, AnnouncementView } from "@/components/project/team-announcement"
import { TeamBlocksProvider } from "@/components/project/notes/team-blocks"
import { PersonPages } from "@/components/project/person-pages"
import { PersonSidePanel } from "@/components/project/person-record"
import { TeamPageNotes } from "@/components/project/project-page-notes"
import { TaskSidePanel } from "@/components/project/task-side-panel"
import { TeamTasksTab } from "@/components/project/team-tasks-tab"
import { ClientFilterSelect } from "@/components/project/client-filter-select"
import { AwayChip } from "@/components/project/team-away"
import { DayDueTasks, DeadlineChips, DueChips } from "@/components/project/team-due-dates"
import { MeetingChips, MeetingsCard } from "@/components/project/team-meetings"
import { useResendInvite } from "@/components/project/team-members"
import { FilterRow } from "@/components/project/task-filter-popover"
import { PointAnchor } from "@/components/crm/point-anchor"
import { ViewDropdown, WIDE_DROPDOWN } from "@/components/shared/clicked-dropdown"
import { ViewMenu } from "@/components/shared/view-menu"
import { FilterPopover } from "@/components/shared/filter-popover"
import { DashboardTabs } from "@/components/shared/dashboard-tabs"
import { TeamMenu } from "@/components/project/team-menu"
import { TeamStart } from "@/components/project/team-start"
import { TeamTrendsView } from "@/components/project/team-trends"
import { TeamWeek } from "@/components/project/team-week"
import { ThreePanels } from "@/components/project/three-panels"
import { PanelReopenButton, SidePanelCollapseButton } from "@/components/shared/three-panels"
import { DashboardCardHeader } from "@/components/shared/dashboard-card-header"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Switch } from "@/components/ui/switch"
import {
  showDueDatesOnCalendar,
  type AwayDay,
  type TeamDay,
  type TeamDeadline,
  type TeamDueTask,
  type TeamMonth,
} from "@/lib/api/project/checkins"
import type { Meeting, MeetingOccurrence, TeamMeetings } from "@/lib/api/project/meetings"
import {
  type TeamDashboard as TeamDashboardData,
  type TeamFigures,
  type TeamMemberRow,
  type TeamTasks,
} from "@/lib/api/project/teams"
import { formatMonthAndYear } from "@/lib/format/format-time"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useSyncedDraft } from "@/lib/hooks/use-synced-draft"
import { addDays, dayLabel, longDayLabel } from "@/lib/project/days"
import { matchesClient } from "@/lib/project/clients"
import { useKeptFilters } from "@/lib/project/use-kept-filters"
import { useNeedsYou } from "@/lib/project/use-needs-you"
import { useMyLive } from "@/lib/project/use-my-live"
import { useRememberedTask } from "@/lib/project/use-remembered-task"
import { useTaskAddress } from "@/lib/hooks/use-task-address"
import { PANEL_GUTTER } from "@/lib/layout/panel-gutter"
import type { TaskFilters } from "@/lib/project/task-filters"
import { TASK_HEADER_BUTTONS, TASK_HEADER_NEW } from "@/lib/project/task-header-look"
import { getProjectErrorMessage } from "@/lib/project/errors"
import {
  awayWords,
  deadlineWords,
  dueByDay,
  dueWords,
} from "@/lib/project/due-days"
import {
  dayCellClassName,
  meetingWords,
  meetingsByDay,
  monthGrid,
  nextMeetingColor,
  type DayMeeting,
} from "@/lib/project/meetings"
import {
  TEAM_CALENDAR_VIEW_KEY,
  TEAM_MIDDLE_TAB_KEY,
  teamOpenTaskKey,
  teamTaskFiltersKey,
} from "@/lib/project/panel-keys"
import { weekDays } from "@/lib/project/week-view"
import { useRememberedChoice } from "@/lib/remembered-choice"
import { runsTheTeam } from "@/lib/project/rules"
import { cn } from "@/lib/utils"
import type { TeamSearch } from "@/lib/project/team-route"
import { useTeamId } from "@/lib/project/team-scope"
import { PageCover, RightCoverProvider } from "@/components/shared/notes/page-cover"
import { focusRing } from "@/lib/layout/focus-ring"

/** An employee's own Team dashboard, and one team's for the site admin under Teams. */
const TEAM_ROUTE_IDS = new Set(["/_authenticated/team/", "/_authenticated/teams/$teamId/"])

/**
 * The Team dashboard in the Admin 3 panel design (task "Team
 * dashboard/admin-3-panel-design", Tyler, 7 Nov 2026). Left: the team's name
 * and ⋮ over its cover, then the team's page, whose "/" blocks are Check-ins,
 * Workload, This week and Members. Middle: Tasks, Calendar and
 * Activity, with the announcement as a bar under the header. Right: the open
 * task, as on a project's page and My dashboard, or the meeting or teammate
 * clicked last (Shell look, parts 51 and 52). Picking a day on the
 * calendar sets the day the Check-ins block shows, and lists its meetings
 * under the calendar.
 */
export function TeamDashboardScreen({
  data,
  checkins,
  meetings,
  figures,
  tasks,
  search,
}: {
  data: TeamDashboardData | null
  checkins: { month: TeamMonth; day: TeamDay } | null
  meetings: TeamMeetings | null
  figures: TeamFigures | null
  tasks: TeamTasks | null
  search: TeamSearch
}) {
  if (!data || !checkins || !meetings || !figures || !tasks) return <TeamStart />
  return (
    <Dashboard
      data={data}
      month={checkins.month}
      day={checkins.day}
      meetings={meetings}
      figures={figures}
      tasks={tasks}
      search={search}
    />
  )
}

function Dashboard({
  data,
  month,
  day,
  meetings,
  figures,
  tasks,
  search,
}: {
  data: TeamDashboardData
  month: TeamMonth
  day: TeamDay
  meetings: TeamMeetings
  figures: TeamFigures
  tasks: TeamTasks
  search: TeamSearch
}) {
  const navigate = useNavigate()
  const router = useRouter()
  const teamId = useTeamId()
  const taskAddress = useTaskAddress()
  // Check-ins, meetings, time off and tasks changed by others show without a
  // reload (Features 16 Oct, part 5). Only this page's own data loads again;
  // the open task loads its own.
  // The Workload block loads apart from the page, so it counts changes too.
  const [liveChanges, setLiveChanges] = React.useState(0)
  useMyLive(
    () => true,
    () => {
      setLiveChanges((n) => n + 1)
      void router.invalidate({ filter: (match) => TEAM_ROUTE_IDS.has(match.routeId) })
    }
  )
  const go = React.useCallback(
    (patch: Partial<TeamSearch>, replace = false) =>
      void navigate({
        to: ".",
        replace,
        search: (previous: Record<string, unknown>) => {
          const next: Record<string, unknown> = { ...previous, ...patch }
          for (const key of Object.keys(next)) if (next[key] === undefined) delete next[key]
          return next
        },
      }),
    [navigate]
  )
  // Filters change the address in place, as on My dashboard, so Back skips them.
  const filters: TaskFilters = {
    q: search.q,
    status: search.status,
    priority: search.priority,
    due: search.due,
    client: search.client,
    project: search.project,
    person: search.person,
  }
  const setFilters = useKeptFilters({
    storageKey: teamTaskFiltersKey(teamId),
    filters,
    onFilters: (patch) => go(patch, true),
  })
  // The address asks for Team settings at Members. Only the site admin has that menu, so for
  // anyone else the word does nothing.
  const atMembers = search.settings === "members" && runsTheTeam(data.myRole)
  // Team settings opened at Members by the address shuts in place, so Back doesn't reopen it.
  const closeMembers = React.useCallback(() => go({ settings: undefined }, true), [go])
  // The right panel is the open task, as on a project's page and My dashboard
  // (Tyler, 7 Nov 2026: "Right panel now shows task detail like project and my
  // dashboard"): the one last open here, or the Tasks tab's first row.
  const [rows, setRows] = React.useState<string[] | null>(null)
  const quietTask = useRememberedTask({ storageKey: teamOpenTaskKey(teamId), taskId: search.task, ids: rows })
  const selected = search.day ?? month.today
  const meetingDays = React.useMemo(() => meetingsByDay(meetings), [meetings])
  const client = search.client
  const dueDays = React.useMemo(
    () =>
      dueByDay(client ? month.dueDates.tasks.filter((task) => matchesClient(task.projectClient, client)) : month.dueDates.tasks),
    [month.dueDates.tasks, client]
  )
  const deadlineDays = React.useMemo(
    () =>
      dueByDay(
        client
          ? month.dueDates.deadlines.filter((deadline) => matchesClient(deadline.projectClient, client))
          : month.dueDates.deadlines
      ),
    [month.dueDates.deadlines, client]
  )
  const awayOf = React.useMemo(() => new Map(month.away.map((away) => [away.day, away])), [month.away])
  const holidayOf = React.useMemo(() => new Map(month.holidays.map((h) => [h.day, h.name])), [month.holidays])
  // The meeting or teammate that has the right panel in the task's place. One that is gone,
  // or a date outside the month loaded, leaves it to the task.
  const meeting = meetings.meetings.find((one) => one.id === search.meeting)
  const occurrence = meetings.occurrences.find((one) => one.meetingId === search.meeting && one.startsAt === search.at)
  const teammate = data.members.find((member) => member.userId === search.teammate)
  const openMeeting = meeting && occurrence ? { meeting, occurrence } : null
  const openTaskId = openMeeting || teammate ? undefined : search.task
  const swapping = Boolean(search.meeting || search.teammate)
  const openTeammate = (member: TeamMemberRow) => go({ teammate: member.userId, meeting: undefined, at: undefined }, swapping)
  const meetingTeam: MeetingFormTeam = {
    day: selected < month.today ? month.today : selected,
    color: nextMeetingColor(meetings.meetings),
    members: data.members,
    myUserId: data.myUserId,
    teamZone: meetings.teamZone,
  }
  const people = React.useMemo(
    () =>
      data.members
        .filter((member) => !member.invited)
        .map((member) => ({ id: member.userId, name: member.name, avatarUrl: member.avatarUrl })),
    [data.members]
  )
  const taskLoaded = (taskId: string) => {
    if (tasks.tasks.some((task) => task.id === taskId && task.unread > 0)) void router.invalidate()
  }

  return (
    <ThreePanels
      reopenInHeader
      // Below 1280px one panel shows at a time: Members is in the team's panel, so that one shows.
      narrowStart={atMembers ? "left" : "middle"}
      // A task opened on arrival leaves a narrow screen on the list.
      showRightFor={openMeeting ? search.at : teammate ? teammate.userId : search.task === quietTask ? undefined : search.task}
      left={{
        label: "Team",
        showLabel: "Show the team",
        content: (
          <TeamPanel
            data={data}
            figures={figures}
            day={day}
            requested={search.day}
            reload={`${search.task ?? ""}:${liveChanges}`}
            client={client}
            onClient={(next) => go({ client: next })}
            onOpenTask={taskAddress.open}
            onOpenMember={openTeammate}
            atMembers={atMembers}
            onMembersClosed={closeMembers}
          />
        ),
      }}
      middle={{
        label: "Tasks",
        content: (
          <TeamMiddle
            tasks={tasks}
            openTaskId={openTaskId}
            filters={filters}
            onFilters={setFilters}
            onRows={setRows}
            people={people}
            month={month}
            selected={selected}
            meetingDays={meetingDays}
            dueDays={dueDays}
            deadlineDays={deadlineDays}
            awayOf={awayOf}
            holidayOf={holidayOf}
            meetings={meetings}
            meetingTeam={meetingTeam}
            onOpenMeeting={(next, at) => go({ meeting: next.id, at: at.startsAt, teammate: undefined }, swapping)}
            data={data}
            client={client}
            onClient={(next) => go({ client: next })}
            // A new month starts on its 1st, or on today in today's month, so
            // the calendar, its meetings and the check-ins name one day.
            onMonth={(next) =>
              go({ month: next, day: next === month.today.slice(0, 7) ? undefined : `${next}-01` })
            }
            onWeek={(next) => go({ day: next, month: next.slice(0, 7) })}
            onToday={() => go({ month: undefined, day: undefined })}
            onSelect={(next) => go({ day: next })}
            onOpenTask={taskAddress.open}
          />
        ),
      }}
      right={{
        label: openMeeting ? "Meeting" : teammate ? "Person" : "Task",
        showLabel: openMeeting ? "Show the meeting" : teammate ? "Show the person" : "Show the task",
        content: (
          // The team page's cover carried on behind the open record's header.
          <RightCoverProvider value={data.team.photoUrl}>
            {openMeeting ? (
              <MeetingSidePanel
                key={`${search.meeting}:${search.at}`}
                {...openMeeting}
                viewerZone={meetings.viewerZone}
                team={meetingTeam}
                onDeleted={() => go({ meeting: undefined, at: undefined }, true)}
              />
            ) : teammate ? (
              <PersonSidePanel
                key={teammate.userId}
                member={teammate}
                members={data.members}
                myRole={data.myRole}
                myUserId={data.myUserId}
              />
            ) : (
              <PersonPages>
                <TaskSidePanel taskId={search.task} onLoaded={taskLoaded} />
              </PersonPages>
            )}
          </RightCoverProvider>
        ),
      }}
    />
  )
}

/**
 * The left panel (task "Team dashboard/admin-3-panel-design", Tyler, 7 Nov
 * 2026): the team's name and, for the site admin, the ⋮ Team settings menu in
 * the header, with the cover fading behind it; then the team's page, whose "/"
 * blocks are Check-ins, Workload, This week and Members. No avatar
 * and no "Created" line ("Dont show create data for the left panel. Remove
 * team avatar"). The dropdowns the blocks open belong to the panel, so a block
 * removed while one is open doesn't take the dropdown with it.
 */
function TeamPanel({
  data,
  figures,
  day,
  requested,
  reload,
  client,
  onClient,
  onOpenTask,
  onOpenMember,
  atMembers,
  onMembersClosed,
}: {
  data: TeamDashboardData
  figures: TeamFigures
  day: TeamDay
  requested: string | undefined
  reload: string
  client: string | undefined
  onClient: (client: string | undefined) => void
  onOpenTask: (taskId: string) => void
  onOpenMember: (member: TeamMemberRow) => void
  /** The address asks for Team settings at Members. */
  atMembers: boolean
  onMembersClosed: () => void
}) {
  const teamId = useTeamId()
  const { team } = data
  const canRun = runsTheTeam(data.myRole)
  const [asked, setAsked] = React.useState<"invite" | "trends" | null>(null)
  // The same resend as Team settings' Members tab: a fresh link, the old one stops working.
  const resend = useResendInvite()

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <PageCover url={team.photoUrl} />
      {/* The line goes see-through over the cover rather than away, so the header keeps its height. */}
      {/* Wrapped in its own div, so the shell's table line under a header never matches it. */}
      <div className="relative shrink-0">
      <DashboardCardHeader className={cn("relative gap-1", team.photoUrl && "border-b-transparent")}>
        <SidePanelCollapseButton side="left" label="Hide the team page" />
        <h2 className="min-w-0 flex-1 truncate pl-1 text-sm font-medium">{team.name}</h2>
        {/* Team settings are the tabbed ⋮ the skill draws, the site admin's alone (Tyler, 7 Nov 2026:
            "the teams settings is not following the skill"). */}
        {canRun ? <TeamMenu data={data} atMembers={atMembers} onMembersClosed={onMembersClosed} /> : null}
      </DashboardCardHeader>
      </div>
      <ScrollArea className="relative min-h-0 flex-1" viewportClassName="h-full">
        <div data-side-panel-body="" className={cn("grid grid-cols-[minmax(0,1fr)]", PANEL_GUTTER)}>
          <TeamBlocksProvider
            value={{
              day,
              requested,
              myUserId: data.myUserId,
              members: data.members,
              figures,
              canRun,
              reload,
              onOpenTask,
              clients: data.clients,
              client,
              onClient,
              busy: resend.busy,
              onOpenMember,
              onResend: resend.resend,
              onInvite: () => setAsked("invite"),
              onTrends: () => setAsked("trends"),
            }}
          >
            <TeamPageNotes page={data.page} locked={data.pageLocked} canWrite={canRun} teamId={teamId} />
          </TeamBlocksProvider>
        </div>
      </ScrollArea>
      {resend.drawn}
      {asked === "invite" ? (
        <ViewDropdown label="Invite people" onClose={() => setAsked(null)} view={(view) => <InviteView {...view} />} />
      ) : null}
      {asked === "trends" ? (
        <ViewDropdown label="Team trends" width={WIDE_DROPDOWN} onClose={() => setAsked(null)} view={(view) => <TeamTrendsView {...view} />} />
      ) : null}
    </div>
  )
}

const MIDDLE_TABS = ["tasks", "needs-you", "calendar", "activity"] as const
type MiddleTab = (typeof MIDDLE_TABS)[number]
const CALENDAR_VIEWS = ["month", "week"] as const
type CalendarView = (typeof CALENDAR_VIEWS)[number]

/**
 * The middle panel's tabs (Tyler, 7 Nov 2026: "Middle panel should now
 * show all the tasks from the team. So tasks, calender, activity"): every
 * task in the team's projects, for the site admin what needs them, the calendar of check-ins and meetings, and
 * the team's Activity across every project the viewer can see. Each tab
 * brings its own header buttons after the tabs, and every one ends with the
 * same New: a task, a meeting or, for the site admin, an announcement (Shell
 * look, part 42). The announcement is a bar under the header on every tab.
 */
function TeamMiddle({
  tasks,
  openTaskId,
  filters,
  onFilters,
  onRows,
  people,
  data,
  onOpenTask,
  meetingTeam,
  ...calendar
}: {
  tasks: TeamTasks
  /** The task open on the right, whose row shows open. */
  openTaskId: string | undefined
  filters: TaskFilters
  onFilters: (patch: Partial<TaskFilters>) => void
  onRows: (ids: string[]) => void
  people: { id: string; name: string; avatarUrl?: string }[]
  data: TeamDashboardData
  onOpenTask: (taskId: string) => void
  /** What a meeting's form needs to know of the team. */
  meetingTeam: MeetingFormTeam
} & Omit<CalendarProps, "data" | "tabs" | "tab" | "below" | "newButton" | "onOpenTask" | "onMeetingForm">) {
  const teamId = useTeamId()
  const [rememberedTab, setTab] = useRememberedChoice<MiddleTab>(TEAM_MIDDLE_TAB_KEY, "tasks", MIDDLE_TABS)
  const [announcing, setAnnouncing] = React.useState(false)
  const [meetingForm, setMeetingForm] = React.useState<Meeting | "new" | null>(null)
  const [newTaskAt, setNewTaskAt] = React.useState<{ x: number; y: number } | null>(null)
  const canRun = runsTheTeam(data.myRole)
  // Only the site admin has Needs you; anyone else this browser remembers on it lands on Tasks.
  const tab: MiddleTab = rememberedTab === "needs-you" && !canRun ? "tasks" : rememberedTab
  // The page's own tasks come back anew after every change, here or by someone else.
  const needsYou = useNeedsYou(teamId, canRun, tasks)
  const waiting = needsYou.loaded.state === "ready" ? needsYou.loaded.value.tasks.length : undefined
  const tabs = (
    <DashboardTabs
      value={tab}
      onValueChange={(value) => setTab(value as MiddleTab)}
      className="flex-none"
      tabs={[
        { value: "tasks", label: "Tasks" },
        ...(canRun
          ? [
              {
                value: "needs-you",
                label: "Needs you",
                count: waiting,
                ariaLabel: waiting === undefined ? "Needs you" : `Needs you, ${waiting}`,
              },
            ]
          : []),
        { value: "calendar", label: "Calendar" },
        { value: "activity", label: "Activity" },
      ]}
    />
  )
  const below = data.announcement ? (
    <AnnouncementCard announcement={data.announcement} canRun={canRun} onReplace={() => setAnnouncing(true)} />
  ) : null
  const newButton = (
    <NewMenu
      align="end"
      things={[
        { label: "New task", icon: ListTodoIcon, open: setNewTaskAt },
        { label: "New meeting", icon: CalendarPlusIcon, open: () => setMeetingForm("new") },
        ...(canRun ? [{ label: "Announcement", icon: MegaphoneIcon, open: () => setAnnouncing(true) }] : []),
      ]}
    >
      {/* The word where there is room; an icon with its name in a narrow panel. */}
      <Button type="button" className={TASK_HEADER_NEW.normal.button} aria-label="New">
        <PlusIcon className="size-4" />
        <span className={TASK_HEADER_NEW.normal.word}>New</span>
      </Button>
    </NewMenu>
  )
  return (
    <>
      {tab === "tasks" || tab === "needs-you" ? (
        <TeamTasksTab
          source={tasks}
          needsYou={tab === "needs-you" ? needsYou : null}
          tabs={tabs}
          newButton={newButton}
          below={below}
          today={calendar.month.today}
          teamId={teamId}
          myUserId={data.myUserId}
          canRun={canRun}
          people={people}
          filters={filters}
          onFilters={onFilters}
          onOpenTask={onOpenTask}
          openTaskId={openTaskId}
          onRows={onRows}
        />
      ) : (
        <CalendarPanel
          {...calendar}
          tab={tab}
          tabs={tabs}
          below={below}
          data={data}
          onOpenTask={onOpenTask}
          newButton={newButton}
          onMeetingForm={setMeetingForm}
        />
      )}
      {newTaskAt ? (
        <NewTaskWithProjectPicker
          align="end"
          teamId={teamId}
          projectId={filters.project}
          openAtOnce
          onClosed={() => setNewTaskAt(null)}
        >
          {() => <PointAnchor {...newTaskAt} />}
        </NewTaskWithProjectPicker>
      ) : null}
      {meetingForm ? (
        <ViewDropdown
          label={meetingForm === "new" ? "New meeting" : "Change meeting"}
          width={WIDE_DROPDOWN}
          onClose={() => setMeetingForm(null)}
          view={(view) => <MeetingForm meeting={meetingForm === "new" ? null : meetingForm} {...meetingTeam} {...view} />}
        />
      ) : null}
      {announcing ? (
        <ViewDropdown
          label="Announcement"
          onClose={() => setAnnouncing(false)}
          view={(view) => <AnnouncementView replacing={Boolean(data.announcement)} {...view} />}
        />
      ) : null}
    </>
  )
}

type CalendarProps = {
  tab: "calendar" | "activity"
  tabs: React.ReactNode
  below: React.ReactNode
  /** The New button every tab ends with. */
  newButton: React.ReactNode
  month: TeamMonth
  selected: string
  meetingDays: Map<string, DayMeeting[]>
  dueDays: Map<string, TeamDueTask[]>
  /** Each day's milestones and projects due; empty while "Due dates" is off. */
  deadlineDays: Map<string, TeamDeadline[]>
  awayOf: Map<string, AwayDay>
  holidayOf: Map<string, string>
  meetings: TeamMeetings
  onOpenMeeting: (meeting: Meeting, occurrence: MeetingOccurrence) => void
  /** Changes a meeting, or makes a new one. */
  onMeetingForm: (meeting: Meeting | "new") => void
  data: TeamDashboardData
  client: string | undefined
  onClient: (client: string | undefined) => void
  onMonth: (month: string) => void
  /** A week's arrow: the same weekday in the week before or after. */
  onWeek: (day: string) => void
  onToday: () => void
  onSelect: (day: string) => void
  onOpenTask: (taskId: string) => void
}

/**
 * The Calendar and Activity tabs. The header holds the tabs, then on the
 * Calendar its view dropdown (Month or Week) and Filter (Due dates and
 * Client), then New. The month with its arrows and Today sits at the
 * top of the calendar itself (Tyler, 7 Nov 2026: "Move this … inside calender
 * tab"), and under the calendar the picked day's meetings and what is due,
 * which were on the right panel until the right panel became the open task.
 */
function CalendarPanel({
  tab,
  tabs,
  below,
  newButton,
  month,
  selected,
  meetingDays,
  dueDays,
  deadlineDays,
  awayOf,
  holidayOf,
  meetings,
  onOpenMeeting,
  onMeetingForm,
  data,
  client,
  onClient,
  onMonth,
  onWeek,
  onToday,
  onSelect,
  onOpenTask,
}: CalendarProps) {
  const teamId = useTeamId()
  const [view, setView] = useRememberedChoice<CalendarView>(TEAM_CALENDAR_VIEW_KEY, "month", CALENDAR_VIEWS)
  const [year, monthNumber] = month.month.split("-").map(Number)
  const grid = monthGrid(month.month)
  const byDay = new Map(month.days.map((d) => [d.day, d]))
  const week = weekDays(selected)
  const router = useRouter()
  const [run, savingSwitch] = useAsyncAction(getProjectErrorMessage)
  // The switch moves at once, and goes back if the save is refused.
  const [showDue, setShowDue] = useSyncedDraft(month.dueDates.on)

  async function switchDueDates(on: boolean) {
    setShowDue(on)
    const ok = await run(() => showDueDatesOnCalendar(on, teamId))
    if (ok) await router.invalidate()
    else setShowDue(!on)
  }

  const calendar = tab === "calendar"

  return (
    <>
      <DashboardCardHeader className="@container">
        <PanelReopenButton side="left" label="Show the team page" />
        {tabs}
        <span className="flex-1" />
        <div className={TASK_HEADER_BUTTONS}>
          {calendar ? (
            <>
              <ViewMenu
                value={view}
                onValueChange={(next) => setView(next as CalendarView)}
                choices={[
                  { value: "month", label: "Month" },
                  { value: "week", label: "Week" },
                ]}
                label="Calendar view"
              />
              <FilterPopover
                count={showDue ? (client ? 2 : 1) : 0}
                onClear={() => {
                  if (client) onClient(undefined)
                  if (showDue) void switchDueDates(false)
                }}
                save={null}
              >
                <div className="grid grid-cols-[5rem_minmax(0,1fr)] items-center gap-x-3 gap-y-2">
                  <FilterRow id="team-calendar-due-dates" label="Due dates">
                    <Switch
                      id="team-calendar-due-dates"
                      className="justify-self-end"
                      checked={showDue}
                      disabled={savingSwitch}
                      onCheckedChange={(on) => void switchDueDates(on)}
                    />
                  </FilterRow>
                  {/* A client narrows the due dates, so there is nothing to narrow while they are off. */}
                  {showDue && (data.clients.length || client) ? (
                    <FilterRow id="team-calendar-client" label="Client">
                      <ClientFilterSelect id="team-calendar-client" value={client} clients={data.clients} onChange={onClient} />
                    </FilterRow>
                  ) : null}
                </div>
              </FilterPopover>
            </>
          ) : null}
          {newButton}
        </div>
        <PanelReopenButton side="right" label="Show the task" />
      </DashboardCardHeader>
      {below}
      {!calendar ? (
        <TeamActivity onOpenTask={onOpenTask} />
      ) : (
        <ScrollArea className="min-h-0 flex-1" viewportClassName="h-full">
          <div className="flex min-w-0 items-center gap-1 px-3 py-2">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={view === "week" ? "Previous week" : "Previous month"}
              onClick={() =>
                view === "week" ? onWeek(addDays(selected, -7)) : onMonth(addDays(grid.first, -1).slice(0, 7))
              }
            >
              <ChevronLeftIcon className="size-4" />
            </Button>
            <h2 className="min-w-0 truncate text-sm font-semibold">
              {view === "week"
                ? `${dayLabel(week[0])} to ${dayLabel(week[6])}`
                : formatMonthAndYear(year, monthNumber)}
            </h2>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={view === "week" ? "Next week" : "Next month"}
              onClick={() =>
                view === "week" ? onWeek(addDays(selected, 7)) : onMonth(addDays(grid.first, 32).slice(0, 7))
              }
            >
              <ChevronRightIcon className="size-4" />
            </Button>
            <Button type="button" variant="outline" onClick={onToday}>
              Today
            </Button>
          </div>
          {view === "week" ? (
            <TeamWeek
              selected={selected}
              month={month}
              meetingDays={meetingDays}
              holidays={holidayOf}
              dueDays={dueDays}
              deadlineDays={deadlineDays}
              awayOf={awayOf}
              viewerZone={meetings.viewerZone}
              onSelect={onSelect}
            />
          ) : (
            <MonthGrid month={month.month}>
              {({ date, inMonth }) => {
                const counts = inMonth ? byDay.get(date) : undefined
                const dayMeetings = inMonth ? (meetingDays.get(date) ?? []) : []
                const checkinWords = counts?.expected
                  ? `${counts.checkedIn} of ${counts.expected} checked in${counts.blocked ? `, ${counts.blocked} blocked` : ""}`
                  : null
                const holiday = inMonth ? holidayOf.get(date) : undefined
                const dayDue = inMonth ? (dueDays.get(date) ?? []) : []
                const dayDeadlines = inMonth ? (deadlineDays.get(date) ?? []) : []
                const away = inMonth ? awayOf.get(date) : undefined
                const words = [
                  holiday ? `${holiday}, a team holiday` : null,
                  checkinWords,
                  awayWords(away),
                  meetingWords(dayMeetings, meetings.viewerZone),
                  deadlineWords(dayDeadlines),
                  dueWords(dayDue),
                ].filter(Boolean)
                return (
                  <button
                    key={date}
                    type="button"
                    disabled={!inMonth}
                    aria-pressed={date === selected}
                    aria-current={date === month.today ? "date" : undefined}
                    aria-label={`${longDayLabel(date)}${words.length ? `: ${words.join(". ")}` : ""}`}
                    onClick={() => onSelect(date)}
                    className={cn(
                      dayCellClassName(inMonth),
                      "hover:bg-accent/40 disabled:pointer-events-none",
                      focusRing,
                      date === selected && "ring-2 ring-foreground"
                    )}
                  >
                    {/* As Tyler drew it on 16 Oct 2026: the day and its check-ins in one
                        line, then blocked, meetings and who is away, each its own chip. */}
                    <span className="flex w-full items-center justify-between gap-1">
                      <DayNumber date={date} today={month.today} />
                      {counts && counts.expected ? <CheckinPill counts={counts} /> : null}
                    </span>
                    {holiday ? (
                      <span className="flex w-full items-center gap-1 rounded-md bg-muted px-1.5 py-0.5 text-muted-foreground">
                        <PartyPopperIcon className="size-3 shrink-0" aria-hidden />
                        <span className="truncate max-sm:hidden">{holiday}</span>
                      </span>
                    ) : null}
                    {counts?.blocked ? (
                      <span className="flex w-full items-center gap-1 rounded-md bg-destructive/10 px-1.5 py-0.5 text-destructive">
                        <CircleAlertIcon className="size-3 shrink-0 sm:hidden" aria-hidden />
                        <span className="truncate">
                          {counts.blocked}
                          <span className="max-sm:hidden"> blocked</span>
                        </span>
                      </span>
                    ) : null}
                    <MeetingChips meetings={dayMeetings} />
                    <AwayChip away={away} />
                    <DeadlineChips deadlines={dayDeadlines} />
                    <DueChips tasks={dayDue} />
                  </button>
                )
              }}
            </MonthGrid>
          )}
          {/* The picked day under the calendar: its meetings and, with Due dates on, what is due. */}
          <div className="grid gap-3 p-3">
            <MeetingsCard
              holiday={holidayOf.get(selected)}
              meetings={meetingDays.get(selected) ?? []}
              viewerZone={meetings.viewerZone}
              onOpen={onOpenMeeting}
              onEdit={onMeetingForm}
              onAdd={() => onMeetingForm("new")}
            />
            {month.dueDates.on ? (
              <DayDueTasks
                tasks={dueDays.get(selected) ?? []}
                deadlines={deadlineDays.get(selected) ?? []}
                onOpenTask={onOpenTask}
              />
            ) : null}
          </div>
        </ScrollArea>
      )}
    </>
  )
}

/**
 * "4/4" beside the day: grey when everyone checked in, amber when some did,
 * red when nobody did (Tyler's drawing, 16 Oct 2026). The square's own label
 * says it in words for a screen reader.
 */
function CheckinPill({ counts }: { counts: { checkedIn: number; expected: number } }) {
  const tone =
    counts.checkedIn >= counts.expected
      ? "bg-muted text-muted-foreground"
      : counts.checkedIn === 0
        ? "bg-destructive/10 text-destructive"
        : "bg-amber-500/15 text-amber-700 dark:text-amber-400"
  return (
    <span aria-hidden className={cn("shrink-0 rounded-full px-1.5 py-0.5 font-medium tabular-nums", tone)}>
      {counts.checkedIn}/{counts.expected}
    </span>
  )
}
