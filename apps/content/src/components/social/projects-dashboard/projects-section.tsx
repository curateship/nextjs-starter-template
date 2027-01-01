import * as React from "react"
import { Link, useNavigate, useRouter } from "@tanstack/react-router"
import {
  CircleDotIcon,
  ClapperboardIcon,
  ClockIcon,
  DownloadIcon,
  FileTextIcon,
  FolderOpenIcon,
  PauseIcon,
  PinIcon,
  PlayIcon,
  PlusIcon,
  SendIcon,
  TypeIcon,
  UploadIcon,
  UsersIcon,
} from "lucide-react"

import { textLinkClassName } from "@/components/content-app/text-link"
import { EmptyLine, EmptyLineButton, InView } from "@/components/content-app/empty-line"
import { useListFilters } from "@/components/content-app/list-filters"
import { useLocalList } from "@/components/content-app/local-list"
import { pinAction } from "@/components/content-app/pin-button"
import { PinnedMark } from "@/components/content-app/pinned-mark"
import { RecordPictureEditor, RecordPictureTile } from "@/components/content-app/record-picture"
import { useProjectPins } from "@/components/content-app/use-project-pins"
import { When } from "@/components/content-app/when"
import type { CrmFrame } from "@/components/crm/crm-frame"
import { Chip } from "@/components/crm/crm-table"
import { EmptyRecord, RecordFrame } from "@/components/crm/record-frame"
import { DetailNote } from "@/components/dashboard-page/detail-rows"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { PropertyDate, PropertyFact, PropertyLong, PropertyMenuRow, PropertyRows } from "@/components/shared/property-rows"
import { PropertyTextRow } from "@/components/shared/property-text-row"
import { RecordDetails } from "@/components/shared/record-details"
import { type RecordAction, RecordFooter } from "@/components/shared/record-footer"
import { RecordNotice } from "@/components/shared/record-status"
import { STATUS_DOT, StatusLabel, type StatusTone } from "@/components/shared/status-label"
import { ChoiceCell } from "@/components/shared/table-cells"
import { useListLayout } from "@/components/shared/three-panel/list-cards"
import { NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import { deleteAction, duplicateAction, useRecordWork } from "@/components/shared/three-panel/record-actions"
import { RecordsList } from "@/components/shared/three-panel/records-list"
import { NetworkIcon } from "@/components/social/network-icon"
import { NewProjectPopover } from "@/components/social/projects/project-dialogs"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import {
  copyProject,
  getDeleteProjectErrorMessage,
  getProjectErrorMessage,
  loadProject,
  loadProjectDeleteImpact,
  pauseProject,
  removeProjects,
  saveProject,
  saveProjectPicture,
  type ProjectRow,
  type ProjectView,
} from "@/lib/api/social/projects"
import { commentingAddress } from "@/lib/content-app/commenting-search"
import { listTimeText } from "@/lib/content-app/list-time"
import { projectDeleteWords } from "@/lib/content-app/project-delete-words"
import { refreshProjectPictures } from "@/lib/content-app/project-pictures"
import { useRememberedTableSort } from "@/lib/content-app/remembered-sort"
import { useStartNew } from "@/lib/content-app/start-new"
import { formatDate } from "@/lib/format/format-time"
import { plural } from "@/lib/format/plural"
import { useLoad } from "@/lib/hooks/use-load"
import { useListSearchNavigate, useOpenRecord } from "@/lib/nav/list-search"
import { comeBackStep, readLastPickedProject, rememberPickedProject, useSignedInUserId } from "@/lib/social/last-picked-project"
import { NETWORK_NAMES } from "@/lib/social/networks"
import { PROJECT_STATUS_LABELS, PROJECT_STATUSES, type ProjectsSearch, type ProjectStatus } from "@/lib/social/projects-dashboard-search"
import { isCommentingNetwork } from "@/lib/social/sides"
import { showErrorToast } from "@/lib/toast/error-toast"

const COLUMNS = ["name", "status", "accounts", "posts", "last"] as const
type Column = (typeof COLUMNS)[number]

const NOUN = { one: "project", many: "projects" }
const nameOf = (project: ProjectRow) => project.name
const statusOf = (project: ProjectRow): ProjectStatus => (project.paused ? "paused" : "active")
const STATUS_TONES: Record<ProjectStatus, StatusTone> = { active: "live", paused: "quiet" }
const STATUS_OPTIONS = PROJECT_STATUSES.map((status) => ({ value: status, label: PROJECT_STATUS_LABELS[status] }))

/** Where this browser keeps the Projects table's Grid or List. */
const PROJECTS_LAYOUT_KEY = "content-projects-layout"

/** Names start at A, and figures at the biggest. */
const directionFor = (column: Column) => (column === "name" || column === "status" ? "asc" : "desc")

const time = (value: Date | string | null) => (value ? new Date(value).getTime() : 0)

/**
 * The Projects section (Tyler, 12 Nov 2026): every project in the shared list,
 * pinned ones first, as rows or as cards. One click shows its summary on the
 * right, and a double click opens the project's own page, where its posting and
 * commenting happen (Tyler, 28 Nov 2026; `one-click-two-clicks.md`).
 */
export function ProjectsSectionList({ projects: saved, search, frame }: { projects: ProjectRow[]; search: ProjectsSearch; frame: CrmFrame }) {
  const router = useRouter()
  const navigate = useNavigate()
  const setListSearch = useListSearchNavigate()
  const setOpen = useOpenRecord()
  const q = search.q ?? ""
  const { sort, direction, toggleSort, usualSort, resetSort } = useRememberedTableSort<Column>("content-projects", COLUMNS, { sort: "name", direction: "asc" }, directionFor)
  const { projects, pin } = useProjectPins(saved)
  // List the first time; this browser remembers the pick (Tyler, 3 Dec 2026: "List").
  const [layout, setLayout] = useListLayout(PROJECTS_LAYOUT_KEY, "list")
  const [creating, setCreating] = useStartNew("projects")

  const rows = React.useMemo(() => {
    const sign = direction === "asc" ? 1 : -1
    const needle = q.trim().toLowerCase()
    return projects
      .filter((project) => !search.status || statusOf(project) === search.status)
      .filter((project) => !needle || `${project.name} ${project.description}`.toLowerCase().includes(needle))
      .sort((a, b) => {
        // Pinned projects come first whatever the sort, as in Project.
        const pins = Number(b.pinned) - Number(a.pinned)
        if (pins) return pins
        if (sort === "status") return statusOf(a).localeCompare(statusOf(b)) * sign || a.name.localeCompare(b.name)
        if (sort === "accounts") return (a.accountCount - b.accountCount) * sign || a.name.localeCompare(b.name)
        if (sort === "posts") return (a.postCount - b.postCount) * sign || a.name.localeCompare(b.name)
        if (sort === "last") return (time(a.lastPostAt) - time(b.lastPostAt)) * sign || a.name.localeCompare(b.name)
        return a.name.localeCompare(b.name) * sign
      })
  }, [direction, projects, q, search.status, sort])
  const openId = search.open
  const openProject = projects.find((project) => project.id === openId) ?? null

  const refresh = React.useCallback(() => router.invalidate(), [router])
  const work = useRecordWork({ describeError: getProjectErrorMessage, refresh })
  const { list, shown, pager } = useLocalList({
    noun: NOUN,
    rows,
    nameOf,
    search,
    known: openProject !== null,
    filterKey: `${q}|${search.status}`,
    sortKey: `${sort}|${direction}`,
    work,
    describeError: getProjectErrorMessage,
  })

  const filters = useListFilters({
    list: "projects",
    search,
    fresh: saved,
    describeError: getProjectErrorMessage,
    filters: [{ key: "status", label: "Status", any: "All statuses", options: PROJECT_STATUSES.map((status): [string, string] => [status, PROJECT_STATUS_LABELS[status]]) }],
  })
  const narrowed = Boolean(q.trim()) || filters.count > 0
  /** Pausing stops every account of the project from posting until it is set back to Active. */
  const setStatus = (id: string, status: ProjectStatus) => pauseProject(id, status === "paused")

  // Coming back, the project last picked here or last opened shows on the right (Tyler, 5 Dec 2026: "make the
  // project table dashboard remember its last selected"), over the first row the list opens by itself.
  const userId = useSignedInUserId()
  const comeBackRef = React.useRef<string | null | undefined>(undefined)
  const openInList = Boolean(openId && rows.some((project) => project.id === openId))
  React.useEffect(() => {
    if (comeBackRef.current === undefined) comeBackRef.current = readLastPickedProject(userId)
    const step = comeBackStep(
      comeBackRef.current,
      openId,
      rows.map((project) => project.id)
    )
    comeBackRef.current = step.comingBack
    if (step.ask) setListSearch({ open: step.ask })
  }, [openId, rows, setListSearch, userId])
  React.useEffect(() => {
    if (comeBackRef.current === null && openId && openInList) rememberPickedProject(userId, openId)
  }, [openId, openInList, userId])
  // A project just made opens once it is in the list: opened before, the dashboard's memory of where it
  // was puts the last open row back, since the new id is not among the rows it was told of.
  const [madeId, setMadeId] = React.useState<string | null>(null)
  const madeInList = Boolean(madeId && rows.some((project) => project.id === madeId))
  React.useEffect(() => {
    if (!madeId || !madeInList) return
    const openMade = () => {
      setMadeId(null)
      setOpen(madeId)
    }
    openMade()
  }, [madeId, madeInList, setOpen])

  const goToProject = (id: string) => void navigate({ to: "/admin/projects/$projectId", params: { projectId: id } })

  /** Delete, for one project or the ticked ones. The question counts what goes with them. */
  const deleteThese = (ids: string[], title: string) =>
    deleteAction({
      confirmLabel: ids.length === 1 ? "Delete project" : "Delete projects",
      title,
      description: async () => list.withElsewhere(projectDeleteWords(await loadProjectDeleteImpact(ids))),
      describeError: getDeleteProjectErrorMessage,
      work: () =>
        list.changeMany(
          ids,
          async () => {
            const { deleted, kept } = await removeProjects(ids)
            return { done: deleted, same: [], kept: kept.map(({ id, reason }) => ({ id, reason: reason.replace(/\.$/, "") })) }
          },
          { leave: true, could: "could not be deleted" }
        ),
    })

  /** What can be done to a project, from its row and its own footer. */
  const actionsOf = (project: ProjectRow): RecordAction[] => [
    { tick: "open", label: "Open project", short: "Open", icon: FolderOpenIcon, primary: true, act: () => goToProject(project.id) },
    pinAction(project.pinned, () => pin(project.id, !project.pinned)),
    {
      tick: "pause",
      label: project.paused ? "Resume" : "Pause",
      icon: project.paused ? PlayIcon : PauseIcon,
      act: () => work.act(project.id, () => setStatus(project.id, project.paused ? "active" : "paused")),
    },
    duplicateAction(() =>
      work.act(project.id, async () => {
        const { id } = await copyProject(project.id)
        // The copy has the image too: the pickers read it again.
        void refreshProjectPictures()
        goToProject(id)
      })
    ),
    deleteThese([project.id], `Delete ${project.name}?`),
  ]

  const middle = (
    <RecordsList<ProjectRow, Column>
      name="content-projects"
      list={list}
      rows={shown}
      heading={{ icon: FolderOpenIcon, label: "Projects" }}
      search={{ value: q, label: "Search projects by name or description" }}
      filter={filters.filter}
      primary={
        <NewProjectPopover
          open={creating}
          onOpenChange={setCreating}
          onCreated={async (id) => {
            await router.invalidate()
            setMadeId(id)
          }}
        >
          <DashboardToolbarButton type="button">
            <PlusIcon className="size-4" />
            <span className="@max-3xl:sr-only">New project</span>
          </DashboardToolbarButton>
        </NewProjectPopover>
      }
      main={{
        key: "name",
        label: "Project",
        cell: (project) => ({
          name: project.name,
          lead: <RecordPictureTile name={project.name} picture={project.picture} size="sm" />,
          // A phone has no room for the columns (Polish/23 Part 7).
          narrow: [PROJECT_STATUS_LABELS[statusOf(project)], project.lastPostAt ? formatDate(project.lastPostAt) : "No posts yet"].join(" · "),
          children: (
            <>
              {project.pinned ? <PinnedMark /> : null}
              {project.bannedRecently ? (
                <Chip className="shrink-0 whitespace-nowrap text-destructive">{project.bannedRecently} banned</Chip>
              ) : null}
            </>
          ),
        }),
      }}
      columns={[
        {
          key: "status",
          label: "Status",
          className: "hidden md:hidden @md:table-cell",
          cell: (project) => (
            <ChoiceCell
              label={`Status of ${project.name}`}
              value={statusOf(project)}
              options={STATUS_OPTIONS}
              onPick={(status) => work.saves(project.id, () => setStatus(project.id, status))}
            >
              {(status) => <StatusLabel tone={STATUS_TONES[status]}>{PROJECT_STATUS_LABELS[status]}</StatusLabel>}
            </ChoiceCell>
          ),
        },
        { key: "accounts", label: "Accounts", className: "hidden md:hidden @xl:table-cell", cellClassName: "tabular-nums", cell: (project) => project.accountCount },
        { key: "posts", label: "Posts", className: "hidden md:hidden @2xl:table-cell", cellClassName: "tabular-nums", cell: (project) => project.postCount },
        {
          key: "last",
          label: "Last post",
          className: "hidden md:hidden @lg:table-cell",
          cell: (project) => <When at={project.lastPostAt} />,
        },
      ]}
      sort={sort}
      direction={direction}
      onSort={toggleSort}
      usualSort={usualSort}
      onSortReset={resetSort}
      actions={actionsOf}
      rowIcons={["pin"]}
      bulk={{ actions: [deleteThese(list.ticked, `Delete ${list.these}?`)] }}
      onEnter={goToProject}
      grid={{
        layout,
        onLayout: setLayout,
        card: (project) => (
          <>
            <RecordPictureTile name={project.name} picture={project.picture} size="card" />
            <span className="flex min-w-0 items-start gap-1">
              {project.pinned ? <PinnedMark className="mt-0.5" /> : null}
              <span className="line-clamp-2 min-w-0 text-sm font-medium wrap-anywhere">{project.name}</span>
            </span>
            <span className="grid gap-0.5 text-xs text-muted-foreground">
              <span>
                {project.paused ? "Paused · " : null}
                {project.accountCount} {plural(project.accountCount, "account")} · {project.postCount} {plural(project.postCount, "post")}
              </span>
              {/* With no post the line above already says "0 posts", so "No posts yet" is not said again (Polish/07 Part 17). */}
              {project.lastPostAt ? <span>Last post {listTimeText(project.lastPostAt)}</span> : null}
              {project.bannedRecently ? <span className="text-destructive">{project.bannedRecently} banned</span> : null}
            </span>
          </>
        ),
      }}
      empty={
        narrowed ? (
          <NoMatches words={q} noun="projects" onClear={filters.clearAll} />
        ) : (
          <InView>
            <EmptyLine
              line="No projects yet. A project is one thing you promote."
              action={<EmptyLineButton label="New project" onClick={() => setCreating(true)} />}
            />
          </InView>
        )
      }
      pager={pager}
    />
  )

  return frame({
    ids: list.ids,
    showMiddleFor: list.listKey,
    showRightFor: list.showRightFor,
    middle,
    right: {
      label: "Project",
      showLabel: "Show the project",
      content: openProject ? (
        <ProjectRecord key={openProject.id} row={openProject} actions={actionsOf(openProject)} onStatus={(status) => work.act(openProject.id, () => setStatus(openProject.id, status))} onChanged={refresh} />
      ) : (
        <EmptyRecord
          title="Project"
          icon={<FolderOpenIcon aria-hidden />}
          line={narrowed ? NO_MATCH_LINE : "Make a project with New project to see it here."}
          hideLabel="Hide the project"
        />
      ),
    },
  })
}

/**
 * One project on the right: what it makes, its networks with what needs you on
 * each, and its content. The project's own page is a double click away, or Open
 * project in the footer.
 */
function ProjectRecord({
  row,
  actions,
  onStatus,
  onChanged,
}: {
  row: ProjectRow
  actions: RecordAction[]
  onStatus: (status: ProjectStatus) => void
  onChanged: () => Promise<unknown>
}) {
  const view = useLoad(() => loadProject(row.id), getProjectErrorMessage, { keys: [row.id] })

  /** Saves one change, and says why when it is refused. */
  async function saved(job: () => Promise<unknown>) {
    try {
      await job()
    } catch (error) {
      showErrorToast(getProjectErrorMessage(error))
      throw error
    }
    await onChanged()
  }
  const rename = (name: string) => saved(() => saveProject({ projectId: row.id, name }))
  const status = statusOf(row)

  // What the project's own page is read for, in the tabs that need it.
  const withProject = (lines: (data: ProjectView) => React.ReactNode) =>
    view.error ? <ErrorRow message={view.error} onRetry={view.retry} /> : view.data ? <PropertyRows>{lines(view.data)}</PropertyRows> : <LoadingRow label="Opening the project" />

  return (
    <RecordFrame
      avatar={
        // The project's own image in place of an icon, which changes it (Tyler, 3 Dec 2026: "replace the icon
        // with the picutre instead"; `project-and-flow-pictures.md`).
        <RecordPictureEditor
          name={row.name}
          picture={row.picture}
          onSave={async (picture) => {
            await saved(() => saveProjectPicture(row.id, picture))
            await refreshProjectPictures()
          }}
        />
      }
      title={row.name}
      // A click on the name renames the project (Tyler, 3 Dec 2026: "i should be able to cliuck on the name on
      // the right panel and rename the project or flow").
      onRename={rename}
      status={{ label: PROJECT_STATUS_LABELS[status], dot: STATUS_DOT[STATUS_TONES[status]] }}
      hideLabel="Hide the project"
      body={
        <>
          {row.bannedRecently ? (
            <RecordNotice>
              <Link to="/admin/anti-detect" search={{ section: "bans", project: row.id, since: 30 }} className={textLinkClassName}>
                {row.bannedRecently} {plural(row.bannedRecently, "account")} banned in the last 30 days
              </Link>
            </RecordNotice>
          ) : null}
          <RecordDetails
            storageId="promo-project-summary-about"
            tabs={[
              {
                key: "general",
                name: "General",
                lines: (
                  <PropertyRows>
                    <PropertyTextRow icon={<TypeIcon />} label="Name" value={row.name} onCommit={(name) => void (name ? rename(name).catch(() => {}) : null)} />
                    <PropertyMenuRow
                      icon={<CircleDotIcon />}
                      label="Status"
                      value={PROJECT_STATUS_LABELS[status]}
                      selected={status}
                      options={STATUS_OPTIONS}
                      onPick={(next) => onStatus(next as ProjectStatus)}
                      tip="Paused stops every account of this project from posting and commenting, until it is Active again."
                    />
                    <PropertyLong icon={<FileTextIcon />} label="Description">
                      {row.description || <span className="text-muted-foreground">None</span>}
                    </PropertyLong>
                    <PropertyFact icon={<UsersIcon />} label="Accounts" value={row.accountCount.toLocaleString()} />
                    <PropertyFact icon={<SendIcon />} label="Posts" value={row.postCount.toLocaleString()} />
                    <PropertyFact
                      icon={<ClockIcon />}
                      label="Last post"
                      value={row.lastPostAt ? <PropertyDate value={row.lastPostAt} /> : "Never"}
                      tone={row.lastPostAt ? "plain" : "empty"}
                    />
                    {row.pinned ? <PropertyFact icon={<PinIcon />} label="Pinned" value="Yes" /> : null}
                  </PropertyRows>
                ),
              },
              {
                key: "networks",
                name: "Networks",
                lines: withProject((data) =>
                  data.project.networks.length ? (
                    data.project.networks.map((network) => (
                      <PropertyFact key={network} icon={<NetworkIcon network={network} />} label={NETWORK_NAMES[network]} {...networkState(data, network, row.id)} />
                    ))
                  ) : (
                    <DetailNote>No networks yet.</DetailNote>
                  )
                ),
              },
              {
                // In Content's own status words, each as many as that list has (content-status.md).
                key: "content",
                name: "Content",
                lines: withProject(({ project }) => (
                  <>
                    <PropertyFact icon={<ClapperboardIcon />} label="Drafts" value={<ContentLink projectId={row.id} stage="draft" count={project.draftCount} />} />
                    <PropertyFact icon={<DownloadIcon />} label="Exported" value={<ContentLink projectId={row.id} stage="exported" count={project.exportCount} />} />
                    <PropertyFact icon={<UploadIcon />} label="Uploaded" value={<ContentLink projectId={row.id} stage="uploaded" count={project.uploadCount} />} />
                  </>
                )),
              },
            ]}
          />
        </>
      }
      footer={<RecordFooter kind="content-project" defaults={["open"]} label="More for this project" actions={actions} />}
    />
  )
}

/** How many of a project's content have a status. It opens the project's Content with that status picked. */
function ContentLink({ projectId, stage, count }: { projectId: string; stage: "draft" | "exported" | "uploaded"; count: number }) {
  if (!count) return "0"
  return (
    <Link to="/admin/projects/$projectId" params={{ projectId }} search={{ archive: "1", stage }} className={textLinkClassName}>
      {count.toLocaleString()}
    </Link>
  )
}

/**
 * What needs you on a network's posts and what is waiting on its commenting.
 * "2 to answer" opens the network's commenting block on Today, with this
 * project in Filter (Part 29), where those replies wait.
 */
function networkState(view: ProjectView, network: keyof typeof NETWORK_NAMES, projectId: string): { value: React.ReactNode; tone?: "empty" } {
  const needYou = view.postCounts?.[network] ?? 0
  const toAnswer = view.networkCounts?.[network] ?? 0
  if (view.project.pausedNetworks.includes(network)) return { value: "Paused" }
  if (!needYou && !toAnswer) return { value: "Nothing waiting", tone: "empty" }
  return {
    value: (
      <span className="min-w-0 truncate">
        {needYou ? `${needYou} ${plural(needYou, "needs", "need")} you` : null}
        {needYou && toAnswer ? " · " : null}
        {toAnswer && isCommentingNetwork(network) && view.project.commentingNetworks.includes(network) ? (
          <Link to="/admin/projects" search={commentingAddress(network, "today", { project: projectId })} className={textLinkClassName}>
            {toAnswer} to answer
          </Link>
        ) : toAnswer ? (
          `${toAnswer} to answer`
        ) : null}
      </span>
    ),
  }
}
