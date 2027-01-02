import * as React from "react"
import { Link, useNavigate, useRouter } from "@tanstack/react-router"
import { SettingsIcon, Trash2Icon, UsersIcon } from "lucide-react"

import { TeamSettingsView } from "@/components/project/team-settings"
import { TimeZoneSelect } from "@/components/project/time-zone-select"
import { ViewDropdown } from "@/components/shared/clicked-dropdown"
import { DropdownView } from "@/components/shared/dropdown-view"
import type { RecordAction } from "@/components/shared/record-footer"
import { NoMatches } from "@/components/shared/three-panel/list-parts"
import { NewQuestion, NewRecord, NewText } from "@/components/shared/three-panel/new-record"
import { useRecordWork } from "@/components/shared/three-panel/record-actions"
import { type ListColumn, RecordsList, useRecordsList } from "@/components/shared/three-panel/records-list"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { WorkspacePanel } from "@/components/ui/resizable"
import { createProjectTeam, deleteProjectTeam, type TeamDashboard, type TeamListRow } from "@/lib/api/project/teams"
import { plural } from "@/lib/format/plural"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useListSearchNavigate, useListSort } from "@/lib/nav/list-search"
import { browserTimeZone } from "@/lib/project/days"
import { getProjectErrorMessage } from "@/lib/project/errors"
import { TEAM_MIDDLE_TAB_KEY } from "@/lib/project/panel-keys"
import { LIMITS } from "@/lib/project/rules"
import { TeamScope } from "@/lib/project/team-scope"
import { TEAM_SORTS, type TeamsList, type TeamsSort } from "@/lib/project/teams-list"
import { useListPage } from "@/lib/project/use-list-page"
import { zoneLabel } from "@/lib/project/zone-rows"
import { cn } from "@/lib/utils"
import { focusRing } from "@/lib/layout/focus-ring"

const USUAL = { sort: TEAM_SORTS[0], direction: "asc" } as const

/** How far through its check-ins a team is today, for sorting: a day off last, then not yet. */
function todayRank(today: TeamListRow["today"]) {
  if (today.state === "day_off") return -2
  if (today.state === "not_yet") return -1
  return today.expected ? today.checkedIn / today.expected : 1
}

function compare(a: TeamListRow, b: TeamListRow, column: TeamsSort) {
  switch (column) {
    case "people":
      return a.people - b.people
    case "projects":
      return a.openProjects - b.openProjects || a.archivedProjects - b.archivedProjects
    case "checkin":
      return a.checkinTime.localeCompare(b.checkinTime)
    case "today":
      return todayRank(a.today) - todayRank(b.today)
    case "stuck":
      return a.stuck - b.stuck
    case "overdue":
      return a.overdue - b.overdue
    default:
      return a.name.localeCompare(b.name)
  }
}

/** A count in a Teams row that opens the team on the tab listing it. */
function CountButton({
  label,
  late = false,
  onClick,
  children,
}: {
  label: string
  late?: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={label}
      // The row leaves a click on a button inside it alone (`TableRow`).
      onClick={onClick}
      className={cn(
        "rounded-sm tabular-nums underline-offset-4 hover:underline",
        focusRing,
        late && "font-medium text-red-600 dark:text-red-400"
      )}
    >
      {children}
    </button>
  )
}

/** "3 people": the count with its word, from the shell's one plural helper. */
const counted = (count: number, one: string, many?: string) => `${count} ${plural(count, one, many)}`

/**
 * The site admin's Teams dashboard (Tyler, 19 Oct 2026: "There should be a
 * team dashboard to create, edit and delete teams and there should be no team
 * dropdown in the navigation"). A row opens that team's own dashboard. Its
 * right-click and the buttons at its end open the team's settings and delete
 * it, which is refused while the team still has people or open projects.
 */
export function TeamsDashboard({
  teams,
  settings,
  list: search,
}: {
  teams: TeamListRow[]
  /** The team whose settings are open (`?settings=<id>`), loaded by the route. */
  settings: TeamDashboard | null
  /** The search, the sort and the page, kept in the address. */
  list: TeamsList
}) {
  const navigate = useNavigate()
  const router = useRouter()
  const setListSearch = useListSearchNavigate()
  const sort: TeamsSort = search.sort ?? USUAL.sort
  const direction = search.direction ?? "asc"
  const toggleSort = useListSort<TeamsSort>({ sort, direction })
  const q = search.q ?? ""
  const [deleting, setDeleting] = React.useState<TeamListRow | null>(null)

  const found = React.useMemo(() => {
    const sign = direction === "asc" ? 1 : -1
    const words = q.trim().toLowerCase()
    return teams
      .filter((team) => !words || team.name.toLowerCase().includes(words))
      .sort((a, b) => compare(a, b, sort) * sign || a.name.localeCompare(b.name))
  }, [direction, q, sort, teams])
  const { rows, pager } = useListPage(found, search)
  const work = useRecordWork({ describeError: getProjectErrorMessage, refresh: () => router.invalidate() })
  const list = useRecordsList({
    noun: { one: "team", many: "teams" },
    rows,
    // A row opens a page of its own, so none opens by itself.
    shownIds: [],
    openId: undefined,
    filterKey: q,
    listKey: `${q}|${sort}|${direction}|${pager?.page}`,
    work,
    describeError: getProjectErrorMessage,
  })

  const openTeam = (teamId: string) => void navigate({ to: "/teams/$teamId", params: { teamId } })
  // On its Tasks tab, whichever tab was open last, since that is where the tasks are.
  const openTasks = (teamId: string, filter: { status: "stuck" } | { due: "overdue" }) => {
    try {
      window.localStorage.setItem(TEAM_MIDDLE_TAB_KEY, "tasks")
    } catch {
      // A browser that keeps nothing opens on Tasks anyway.
    }
    void navigate({ to: "/teams/$teamId", params: { teamId }, search: filter })
  }

  const actionsOf = (team: TeamListRow): RecordAction[] => [
    { tick: "settings", label: "Settings", icon: SettingsIcon, act: () => setListSearch({ settings: team.id }) },
    {
      tick: "delete",
      label: "Delete",
      icon: Trash2Icon,
      destructive: true,
      ...(team.people || team.openProjects
        ? { view: ({ back, onLeave }) => <CantDeleteYet team={team} back={back} onLeave={onLeave} /> }
        : { act: () => setDeleting(team) }),
    },
  ]

  const columns: ListColumn<TeamListRow, TeamsSort>[] = [
    { key: "people", label: "People", className: NARROW, cell: (team) => team.people },
    {
      key: "projects",
      label: "Projects",
      className: NARROW,
      cell: (team) => (
        <>
          {team.openProjects}
          {team.archivedProjects ? <span className="text-muted-foreground"> · {team.archivedProjects} archived</span> : null}
        </>
      ),
    },
    { key: "checkin", label: "Check-in", className: WIDE, cell: (team) => `${team.checkinTime} · ${zoneLabel(team.timeZone)}` },
    {
      // Every team's morning on one page (Seven features, part 3).
      key: "today",
      label: "Checked in today",
      className: WIDE,
      cell: ({ id, name, today }) =>
        today.state !== "counted" ? (
          today.state === "day_off" ? "Day off" : "Not yet"
        ) : today.expected === 0 ? (
          "Nobody expected"
        ) : (
          <CountButton label={`${name}: ${today.checkedIn} of ${today.expected} checked in today`} onClick={() => openTeam(id)}>
            {today.checkedIn} of {today.expected}
          </CountButton>
        ),
    },
    {
      key: "stuck",
      label: "Stuck",
      cell: (team) => (
        <CountButton label={`${team.name}: ${team.stuck} stuck`} late={team.stuck > 0} onClick={() => openTasks(team.id, { status: "stuck" })}>
          {team.stuck}
        </CountButton>
      ),
    },
    {
      key: "overdue",
      label: "Overdue",
      cell: (team) => (
        <CountButton label={`${team.name}: ${team.overdue} overdue`} late={team.overdue > 0} onClick={() => openTasks(team.id, { due: "overdue" })}>
          {team.overdue}
        </CountButton>
      ),
    },
  ]

  return (
    <>
      <WorkspacePanel className="min-h-96 flex-1">
        <RecordsList<TeamListRow, TeamsSort>
          name="project-teams"
          list={{ ...list, open: openTeam }}
          rows={rows}
          heading={{ icon: UsersIcon, label: "Teams" }}
          search={{ value: q, label: "Search teams by name" }}
          primary={<NewTeam onCreated={() => router.invalidate()} />}
          main={{ label: "Team", key: "name", cell: (team) => ({ name: team.name }) }}
          columns={columns}
          sort={sort}
          direction={direction}
          onSort={toggleSort}
          usualSort={USUAL}
          actions={actionsOf}
          empty={
            teams.length ? (
              <NoMatches words={q} noun="teams" onClear={() => setListSearch({ q: undefined, page: undefined })} />
            ) : (
              "No teams yet. Make one with New team."
            )
          }
          pager={pager}
        />
      </WorkspacePanel>
      {settings ? (
        <TeamScope teamId={settings.team.id}>
          <ViewDropdown
            key={settings.team.id}
            label={`${settings.team.name} settings`}
            onClose={() => setListSearch({ settings: undefined })}
            view={() => <TeamSettingsView data={settings} />}
          />
        </TeamScope>
      ) : null}
      {deleting ? <DeleteTeam team={deleting} onClose={() => setDeleting(null)} /> : null}
    </>
  )
}

const NARROW = "hidden md:hidden @xl:table-cell"
const WIDE = "hidden md:hidden @3xl:table-cell"

/** New team: its name and its time zone, which starts on the browser's own. */
function NewTeam({ onCreated }: { onCreated: () => unknown }) {
  return (
    <NewRecord
      noun="team"
      empty={{ name: "", timeZone: "" }}
      onOpen={({ values, set }) => (values.timeZone ? undefined : set({ timeZone: browserTimeZone() }))}
      missing={({ name }) => (name.trim() ? {} : { name: "Give the team a name." })}
      describeError={getProjectErrorMessage}
      create={({ name, timeZone }) => createProjectTeam({ name: name.trim(), timeZone })}
      onCreated={onCreated}
    >
      {(form) => (
        <>
          <NewText form={form} name="name" label="Name" hint="You run it without being on it." max={LIMITS.teamName} example="Acme" autoFocus />
          <NewQuestion form={form} name="timeZone" label="Time zone">
            <TimeZoneSelect id={form.id("timeZone")} value={form.values.timeZone} onChange={(timeZone) => form.set({ timeZone })} />
          </NewQuestion>
        </>
      )}
    </NewRecord>
  )
}

/** A team with people or open projects can't go, so this says what is left and links to where it is moved. */
function CantDeleteYet({ team, back, onLeave }: { team: TeamListRow; back: boolean; onLeave: () => void }) {
  const left = [
    team.people ? counted(team.people, "person", "people") : null,
    team.openProjects ? counted(team.openProjects, "open project") : null,
  ].filter(Boolean)
  const link = "w-fit underline-offset-4 hover:underline"
  return (
    <DropdownView back={back} title={`${team.name} can't be deleted yet`} onLeave={onLeave}>
      <p className="text-sm text-muted-foreground">
        It still has {left.join(" and ")}. Remove the people and archive the projects first, so no live work goes with the team.
      </p>
      <div className="grid gap-2 text-sm">
        {team.people ? (
          // Opens the team's dashboard with its settings showing Members.
          <Link to="/teams/$teamId" params={{ teamId: team.id }} search={{ settings: "members" }} className={link}>
            Remove its {counted(team.people, "person", "people")} in Members
          </Link>
        ) : null}
        {team.openProjects ? (
          <Link to="/projects" search={{ team: team.id }} className={link}>
            Archive its {counted(team.openProjects, "open project")} on Projects
          </Link>
        ) : null}
      </div>
    </DropdownView>
  )
}

/** Asks before deleting an empty team. */
function DeleteTeam({ team, onClose }: { team: TeamListRow; onClose: () => void }) {
  const router = useRouter()
  const [run, busy] = useAsyncAction(getProjectErrorMessage)

  return (
    <ConfirmDialog
      open
      onOpenChange={(open) => (open || busy ? undefined : onClose())}
      title={`Delete ${team.name}?`}
      description={
        team.archivedProjects
          ? `It goes for good, with its ${counted(team.archivedProjects, "archived project")} and their tasks, check-ins and meetings. This can't be undone.`
          : "It goes for good, with its check-ins and meetings. This can't be undone."
      }
      confirmLabel="Delete team"
      loading={busy}
      onConfirm={() =>
        void run(() => deleteProjectTeam(team.id)).then(async (ok) => {
          if (!ok) return
          onClose()
          await router.invalidate()
        })
      }
    />
  )
}
