import * as React from "react"
import { useNavigate, useRouter } from "@tanstack/react-router"

import { CheckinView } from "@/components/project/checkin"
import { CheckoutView } from "@/components/project/checkout"
import { DailySkyBanner, useDailyNow } from "@/components/project/daily-card"
import type { InboxPage } from "@/components/project/inbox-card"
import { CheckinTimeRow, CityRow, HoursRow, JobTitleRow, MySettingsMenu } from "@/components/project/my-settings"
import { MyTasksPanel } from "@/components/project/my-tasks-panel"
import { MyBlocksProvider } from "@/components/project/notes/my-blocks"
import { PersonPages } from "@/components/project/person-pages"
import { MyPageNotes } from "@/components/project/project-page-notes"
import { PersonAvatar } from "@/components/project/task-bits"
import type { ProjectColumn } from "@/components/project/task-list"
import { TaskSidePanel } from "@/components/project/task-side-panel"
import { TeamStart } from "@/components/project/team-start"
import { ThreePanels } from "@/components/project/three-panels"
import { WIDE_DROPDOWN } from "@/components/shared/clicked-dropdown"
import { DashboardCardHeader } from "@/components/shared/dashboard-card-header"
import { DropdownAt } from "@/components/shared/dropdown-view"
import { PageCover, RightCoverProvider } from "@/components/shared/notes/page-cover"
import type { ActionView } from "@/components/shared/record-footer"
import { SidePanelCollapseButton } from "@/components/shared/three-panels"
import type { DropdownSpot, ShownView } from "@/components/shared/use-dropdown-at"
import { ScrollArea } from "@/components/ui/scroll-area"
import { orderMyPicks, saveMyStatusOrder, type MyDashboard as MyDashboardData } from "@/lib/api/project/checkins"
import type { DailyCard as DailyCardData } from "@/lib/api/project/daily-card"
import { saveMyPageCover, saveMyPageLock } from "@/lib/api/project/my-page"
import { useTaskAddress } from "@/lib/hooks/use-task-address"
import { lastClickSpot } from "@/lib/last-click"
import { PANEL_GUTTER } from "@/lib/layout/panel-gutter"
import { SKY_COVER } from "@/lib/notes/page-cover"
import { MY_OPEN_TASK_KEY, MY_TASK_FILTERS_KEY } from "@/lib/project/panel-keys"
import type { TaskFilters } from "@/lib/project/task-filters"
import { todaysPicks } from "@/lib/project/todays-picks"
import { useKeptFilters } from "@/lib/project/use-kept-filters"
import { useMyLive } from "@/lib/project/use-my-live"
import { useRememberedTask } from "@/lib/project/use-remembered-task"
import { cn } from "@/lib/utils"

export type MyDashboardSearch = Omit<TaskFilters, "person"> & {
  /** The task open in the right panel. */
  task?: string
  /** Opens the check-in, which is where the bell's reminder goes. */
  checkin?: true
  /** Opens the optional evening check-out. */
  checkout?: true
}


/**
 * My dashboard: me on the left with today's check-in and my inbox, my tasks
 * in the middle, and the open task on the right, as on the project page
 * (Tyler, 13 Oct 2026), never empty and with no cross (23 Oct 2026). The
 * check-in opens under its button there.
 */
const MY_DASHBOARD_ROUTE_ID = "/_authenticated/dashboard"

export function MyDashboardScreen({
  dashboard,
  daily,
  inbox,
  search,
}: {
  dashboard: MyDashboardData | null
  daily: DailyCardData | null
  inbox: InboxPage
  search: MyDashboardSearch
}) {
  if (!dashboard || !daily) return <TeamStart />
  return <Dashboard dashboard={dashboard} daily={daily} inbox={inbox} search={search} />
}

function Dashboard({
  dashboard,
  daily,
  inbox,
  search,
}: {
  dashboard: MyDashboardData
  daily: DailyCardData
  inbox: InboxPage
  search: MyDashboardSearch
}) {
  const navigate = useNavigate()
  const router = useRouter()
  const taskAddress = useTaskAddress()
  // Opening a task reads its chat, so its row's "3 new" goes once it has loaded.
  const tasksRef = React.useRef(dashboard.tasks)
  React.useEffect(() => {
    tasksRef.current = dashboard.tasks
  }, [dashboard.tasks])
  const taskLoaded = React.useCallback(
    (taskId: string) => {
      if (tasksRef.current.some((task) => task.id === taskId && task.unread > 0)) void router.invalidate()
    },
    [router]
  )
  // A task handed to me, or changed on a project I'm on, shows without a
  // reload (Features 16 Oct, part 5). Only this page's own data loads again.
  useMyLive(
    (change) => change === "mine",
    () => void router.invalidate({ filter: (match) => match.routeId === MY_DASHBOARD_ROUTE_ID })
  )
  const go = React.useCallback(
    (patch: Partial<MyDashboardSearch>, options: { replace?: boolean } = {}) =>
      void navigate({
        to: ".",
        replace: options.replace,
        search: (previous: Record<string, unknown>) => {
          const next: Record<string, unknown> = { ...previous, ...patch }
          for (const key of Object.keys(next)) if (next[key] === undefined) delete next[key]
          return next
        },
      }),
    [navigate]
  )
  const filters: TaskFilters = {
    q: search.q,
    status: search.status,
    priority: search.priority,
    due: search.due,
    client: search.client,
  }
  const setFilters = useKeptFilters({
    storageKey: MY_TASK_FILTERS_KEY,
    filters,
    onFilters: (patch) => go(patch, { replace: true }),
  })
  // A pick handed to someone else since is on a project this page has no colour for.
  const projectColumn = React.useMemo<ProjectColumn>(
    () => ({ of: (task) => ({ name: task.projectName, color: dashboard.projectColors[task.projectId] ?? "slate" }) }),
    [dashboard.projectColors]
  )
  const [rows, setRows] = React.useState<string[] | null>(null)
  const quietTask = useRememberedTask({ storageKey: MY_OPEN_TASK_KEY, taskId: search.task, ids: rows })

  return (
    <PersonPages>
      <ThreePanels
        reopenInHeader
        // A task opened on arrival leaves a narrow screen on the list.
        showRightFor={search.task === quietTask ? undefined : search.task}
        left={{
          label: "Me",
          showLabel: "Show my details",
          content: (
            <MePanel
              dashboard={dashboard}
              daily={daily}
              inbox={inbox}
              onCheckIn={() => go({ checkin: true })}
              onCheckOut={() => go({ checkout: true })}
            />
          ),
        }}
        middle={{
          label: "My tasks",
          content: (
            <MyTasksPanel
              source={{
                tasks: dashboard.tasks,
                picks: todaysPicks(dashboard.checkin),
                orderPicks: orderMyPicks,
                myOrder: dashboard.myOrder,
                today: dashboard.checkin.today.day,
                people: dashboard.checkin.people,
                views: dashboard.views,
                viewScreen: dashboard.viewScreen,
                statusOrder: dashboard.statusOrder,
                saveStatusOrder: saveMyStatusOrder,
                myUserId: dashboard.me.id,
                // A task is deleted by whoever made it.
                canDelete: (task) => task.createdByUserId === dashboard.me.id,
                projectColumn,
              }}
              openTaskId={search.task}
              filters={filters}
              onFilters={setFilters}
              onOpenTask={taskAddress.open}
              onRows={setRows}
            />
          ),
        }}
        right={{
          label: "Task",
          showLabel: "Show the task",
          content: (
            // My page's cover carried on behind the task's header.
            <RightCoverProvider value={dashboard.page.cover.url}>
              <TaskSidePanel taskId={search.task} onLoaded={taskLoaded} />
            </RightCoverProvider>
          ),
        }}
      >
        {search.checkin ? (
          <UnderButton button="data-checkin-button" label="Check in" onClose={() => go({ checkin: undefined })}>
            {(view) => <CheckinView page={dashboard.checkin} {...view} />}
          </UnderButton>
        ) : null}
        {search.checkout && dashboard.checkin.checkin ? (
          <UnderButton button="data-checkout-button" label="Check out" onClose={() => go({ checkout: undefined })}>
            {(view) => <CheckoutView page={dashboard.checkin} {...view} />}
          </UnderButton>
        ) : null}
      </ThreePanels>
    </PersonPages>
  )
}

/** How many frames a page opened by a link gets to draw its blocks before the dropdown stops waiting for the button. */
const BUTTON_FRAMES = 60

/**
 * A dropdown under the Check in or Check out button. Clicked, it hangs from the
 * button that was clicked. Opened by an address, as the bell's reminder does,
 * it waits for the page to draw its button and hangs from that; with the left
 * panel hidden it stands where the last click was.
 */
function UnderButton({
  button,
  label,
  onClose,
  children,
}: {
  button: "data-checkin-button" | "data-checkout-button"
  label: string
  onClose: () => void
  children: (view: ActionView) => React.ReactNode
}) {
  const viewRef = React.useRef<ShownView | null>(null)
  const [spot, setSpot] = React.useState<DropdownSpot | null>(null)
  React.useEffect(() => {
    let tries = 0
    const find = () => {
      const clicked = lastClickSpot()
      const own = clicked instanceof Element ? clicked.closest(`[${button}]`) : null
      const shown = own ?? [...document.querySelectorAll(`[${button}]`)].find((one) => one.getBoundingClientRect().width > 0)
      if (!shown && tries++ < BUTTON_FRAMES) {
        frame = requestAnimationFrame(find)
        return
      }
      shown?.scrollIntoView({ block: "nearest" })
      setSpot(shown ?? clicked)
    }
    let frame = requestAnimationFrame(find)
    return () => cancelAnimationFrame(frame)
  }, [button])
  return spot ? (
    // To the right of its button. Grown leftwards it ran under the left menu, which
    // Personal's frame slides out of sight (Tyler, 15 Nov 2026).
    <DropdownAt beside spot={spot} viewRef={viewRef} label={label} width={WIDE_DROPDOWN} onClose={onClose}>
      {children({ back: false, onLeave: onClose, onClose })}
    </DropdownAt>
  ) : null
}

/**
 * Me, as Tyler drew it on 13 Oct 2026: my name, role and team along the top
 * with my settings behind the ⋮, then my own page. Since 1 Jan 2027 the cards
 * under it are blocks on that page (Shell look, part 41), which I can move,
 * take away and write between, under a cover of my own.
 */
function MePanel({
  dashboard,
  daily,
  inbox,
  onCheckIn,
  onCheckOut,
}: {
  dashboard: MyDashboardData
  daily: DailyCardData
  inbox: InboxPage
  onCheckIn: () => void
  onCheckOut: () => void
}) {
  const { me, page } = dashboard
  const now = useDailyNow(daily)
  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      {page.cover.url === SKY_COVER ? <DailySkyBanner now={now} /> : <PageCover url={page.cover.url} />}
      {/* The line goes see-through over the cover rather than away, so the header keeps its height. */}
      {/* Wrapped in its own div, so the shell's table line under a header never matches it. */}
      <div className="relative shrink-0">
        <DashboardCardHeader className={cn("relative gap-2", page.cover.url && "border-b-transparent")}>
          <SidePanelCollapseButton side="left" label="Hide my page" />
          <PersonAvatar name={me.name} avatarUrl={me.avatarUrl} size="default" />
          <div className="grid min-w-0 flex-1">
            <span className="truncate text-sm font-medium">{me.name}</span>
            <span className="truncate text-xs text-muted-foreground">
              {[me.title, me.teamName].filter(Boolean).join(" · ")}
            </span>
          </div>
          <MySettingsMenu
            page={{ cover: page.cover, locked: page.locked, saveCover: saveMyPageCover, saveLock: saveMyPageLock }}
            rows={
              <>
                <JobTitleRow title={me.title} />
                <CheckinTimeRow clock={dashboard.checkin.clock} />
                <CityRow city={daily.settings.city} />
                <HoursRow hours={daily.settings.hours} />
              </>
            }
            notices={{ off: dashboard.noticesOff }}
          />
        </DashboardCardHeader>
      </div>
      <ScrollArea className="relative min-h-0 flex-1" viewportClassName="h-full">
        <div data-side-panel-body="" className={cn("grid grid-cols-[minmax(0,1fr)]", PANEL_GUTTER)}>
          <MyBlocksProvider value={{ dashboard, daily, now, inbox, onCheckIn, onCheckOut }}>
            <MyPageNotes page={page.notes} locked={page.locked} />
          </MyBlocksProvider>
        </div>
      </ScrollArea>
    </div>
  )
}
