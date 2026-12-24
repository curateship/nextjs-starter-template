import * as React from "react"
import { Link, useNavigate, useRouter } from "@tanstack/react-router"
import {
  BanIcon,
  CopyIcon,
  FileTextIcon,
  FolderArchiveIcon,
  FolderOpenIcon,
  LayersIcon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  Trash2Icon,
} from "lucide-react"

import { pinRowButton } from "@/components/content-app/pin-button"
import { pinMenuItem, PinnedMark } from "@/components/content-app/pinned-mark"
import { useProjectPins } from "@/components/content-app/use-project-pins"
import type { CrmFrame } from "@/components/crm/crm-frame"
import { CrmRowMenu, type RowMenuItem } from "@/components/crm/crm-row"
import { EnterOnDoubleClick, rowMark } from "@/components/content-app/enter-on-double-click"
import { ListHeader } from "@/components/content-app/list-header"
import { Chip, CrmTable, CrmTableRow, MainCell } from "@/components/crm/crm-table"
import { EmptyRecord, FooterState, RecordFrame } from "@/components/crm/record-frame"
import { DetailNote, DetailRow, DetailRows } from "@/components/dashboard-page/detail-rows"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { SelectedMenu, SelectedMenuRow } from "@/components/shared/mass-select"
import { TabbedMenu } from "@/components/shared/notes/tabbed-menu"
import { PanelCard } from "@/components/shared/panel-card"
import { MiddleHeading, PanelReopenButton } from "@/components/shared/three-panels"
import { NewProjectPopover } from "@/components/social/projects/project-dialogs"
import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { TableCell } from "@/components/ui/table"
import {
  copyProject,
  getProjectErrorMessage,
  loadProject,
  pauseProject,
  removeProjects,
  saveProject,
  saveProjectPicture,
  type ProjectRow,
  type ProjectView,
} from "@/lib/api/social/projects"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useClearSelectionOnListChange } from "@/lib/hooks/use-clear-selection"
import { useLastValue } from "@/lib/hooks/use-last-value"
import { useLoad } from "@/lib/hooks/use-load"
import { useSelection } from "@/lib/hooks/use-selection"
import { useListSearchNavigate, useOpenRecord } from "@/lib/nav/list-search"
import { NETWORK_NAMES } from "@/lib/social/networks"
import { comeBackStep, readLastPickedProject, rememberPickedProject, useSignedInUserId } from "@/lib/social/last-picked-project"
import { commentingAddress } from "@/lib/content-app/commenting-search"
import { isCommentingNetwork } from "@/lib/social/sides"
import type { ProjectsSearch } from "@/lib/social/projects-dashboard-search"
import { postedDateText } from "@/lib/social/wording"
import { showErrorToast } from "@/lib/toast/error-toast"
import { MenuAction } from "@/components/shared/folding-menu"
import { RecordMenuActions, RecordMenuBody } from "@/components/content-app/record-menu"
import { RecordPictureEditor, RecordPictureTile } from "@/components/content-app/record-picture"
import { RecordCard, RecordCardGrid } from "@/components/content-app/record-cards"
import { ContentLayoutSwitch, useContentLayout } from "@/components/content-app/content-layout"
import { NoMatches } from "@/components/content-app/no-matches"
import { plural } from "@/lib/format/plural"
import { refreshProjectPictures } from "@/lib/content-app/project-pictures"

type Column = "name" | "accounts" | "posts" | "last"

/** Where this browser keeps the Projects table's Grid or List. */
const PROJECTS_LAYOUT_KEY = "content-projects-layout"

const time = (value: Date | string | null) => (value ? new Date(value).getTime() : 0)

/**
 * The Projects section (Tyler, 12 Nov 2026): every project, pinned ones
 * first, in the dashboard's one header and table shape. Each row has its
 * name and the first line of what it makes, its accounts, its own posts that
 * went out and when the newest did, and the red bans mark (Bans task, part
 * 18). One click shows its summary on the right, with Open project at its
 * foot, and a double click opens the project's own page, where its posting
 * and commenting happen (Tyler, 28 Nov 2026; `one-click-two-clicks.md`); the
 * bin deletes it after asking (Tyler, 12 Nov 2026).
 */
export function ProjectsSectionList({
  projects: savedProjects,
  search,
  projectId,
  frame,
}: {
  projects: ProjectRow[]
  search: ProjectsSearch
  /** The project picked in the Projects block: the table shows only its row. */
  projectId: string
  frame: CrmFrame
}) {
  const router = useRouter()
  const navigate = useNavigate()
  const setListSearch = useListSearchNavigate()
  const setOpen = useOpenRecord()
  const q = search.q ?? ""
  const [sort, setSort] = React.useState<Column>("name")
  const [direction, setDirection] = React.useState<"asc" | "desc">("asc")
  const toggleSort = (column: Column) => {
    if (column === sort) setDirection(direction === "asc" ? "desc" : "asc")
    else {
      setSort(column)
      setDirection(column === "name" ? "asc" : "desc")
    }
  }
  const [deleting, setDeleting] = React.useState<ProjectRow[] | null>(null)
  const closingDeleting = useLastValue(deleting)
  const shownDeleting = deleting ?? closingDeleting
  const [rightClick, setRightClick] = React.useState<{ id: string; x: number; y: number } | null>(null)
  const [massSelect, setMassSelect] = React.useState(false)
  const selection = useSelection()
  const [run, busy] = useAsyncAction(getProjectErrorMessage)
  const { projects, pin } = useProjectPins(savedProjects)
  // Grid or List, List the first time; this browser remembers the pick (Tyler, 3 Dec 2026: "List").
  const [layout, setLayout] = useContentLayout(PROJECTS_LAYOUT_KEY, "list")

  const rows = React.useMemo(() => {
    const sign = direction === "asc" ? 1 : -1
    const needle = q.trim().toLowerCase()
    return projects
      .filter((project) => !projectId || project.id === projectId)
      .filter((project) => !needle || `${project.name} ${project.description}`.toLowerCase().includes(needle))
      .sort((a, b) => {
        // Pinned projects come first whatever the sort, as in Project.
        const pins = Number(b.pinned) - Number(a.pinned)
        if (pins) return pins
        if (sort === "accounts") return (a.accountCount - b.accountCount) * sign || a.name.localeCompare(b.name)
        if (sort === "posts") return (a.postCount - b.postCount) * sign || a.name.localeCompare(b.name)
        if (sort === "last") return (time(a.lastPostAt) - time(b.lastPostAt)) * sign || a.name.localeCompare(b.name)
        return a.name.localeCompare(b.name) * sign
      })
  }, [direction, projectId, projects, q, sort])
  const ids = rows.map((project) => project.id)
  const openId = search.open
  const openProject = projects.find((project) => project.id === openId) ?? null

  // Coming back, the project last picked here or last opened shows on the right (Tyler, 5 Dec 2026: "make the
  // project table dashboard remember its last selected"). Otherwise the right panel is never left empty: a search
  // that leaves the open project out of the list opens the list's first row instead (`comeBackStep`).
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
  const [pressedId, setPressedId] = React.useState<string>()
  const pick = (id: string) => {
    setPressedId(id)
    setOpen(id)
  }

  useClearSelectionOnListChange(selection.setSelected, `${q}|${projectId}`)
  const selected = projects.filter((project) => selection.selected.has(project.id))
  const toggleMassSelect = (tickId?: string) => {
    if (massSelect) {
      selection.clear()
      setMassSelect(false)
      return
    }
    setMassSelect(true)
    if (tickId) selection.setSelected(new Set([tickId]))
  }

  const emptyLine = q ? <NoMatches words={q} noun="projects" onClear={() => setListSearch({ q: undefined })} /> : "No projects yet. A project is one thing you promote. Make one with New project."

  const goToProject = (id: string) => void navigate({ to: "/admin/projects/$projectId", params: { projectId: id } })

  /** Deletes the empty ones and keeps any that still hold accounts or keywords, saying what each holds. */
  async function remove(list: ProjectRow[]) {
    const ok = await run(async () => {
      const { kept } = await removeProjects(list.map((project) => project.id))
      if (kept.length) showErrorToast(kept.map((one) => one.reason).join(" "))
      selection.setSelected(new Set(kept.map((one) => one.id)))
      await router.invalidate()
    })
    if (ok) setDeleting(null)
  }

  /** What a project can do, for its right-click menu and its ⋮ on the right. */
  const actionsFor = (project: ProjectRow): RowMenuItem[] => [
    { label: "Open project", icon: <FolderOpenIcon className="size-4" />, onSelect: () => goToProject(project.id) },
    pinMenuItem(project.pinned, () => pin(project.id, !project.pinned)),
    {
      label: "Duplicate",
      icon: <CopyIcon className="size-4" />,
      onSelect: () =>
        void run(async () => {
          const { id } = await copyProject(project.id)
          // The copy has the picture too: the pickers read it again.
          void refreshProjectPictures()
          goToProject(id)
        }),
    },
    { label: "Delete", icon: <Trash2Icon className="size-4" />, destructive: true, onSelect: () => setDeleting([project]) },
  ]

  const middle = (
    <div className="@container flex h-full min-h-0 flex-col overflow-hidden bg-card">
      <ListHeader
        tabs={
<MiddleHeading icon={FolderOpenIcon} label="Projects" />
        }
        end={<PanelReopenButton side="right" label="Show the project" />}
        selected={
          massSelect && selected.length ? (
            <SelectedMenu
              count={selected.length}
              busy={busy}
              onClear={selection.clear}
              pages={{}}
              main={(menu) => (
                <SelectedMenuRow
                  className="text-destructive"
                  onClick={() => {
                    menu.close()
                    setDeleting(selected)
                  }}
                >
                  <Trash2Icon className="size-4" />
                  Delete
                </SelectedMenuRow>
              )}
            />
          ) : null
        }
        menuLabel="More for projects"
        search={{
          name: "project-search",
          label: "Search projects by name or description",
          placeholder: "Search projects",
          value: q,
          onChange: (text) => setListSearch({ q: text.trim() ? text : undefined }),
        }}
        massSelect={{ on: massSelect, onToggle: () => toggleMassSelect() }}
        view={<ContentLayoutSwitch layout={layout} onChange={setLayout} />}
        primary={
          <NewProjectPopover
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
      />
      {layout === "grid" ? (
        <RecordCardGrid empty={rows.length ? null : emptyLine}>
          {rows.map((project) => (
            <RecordCard
              key={project.id}
              name={project.name}
              picture={project.picture}
              mark={project.pinned ? <PinnedMark className="mt-0.5" /> : null}
              open={project.id === openId}
              onOpen={() => pick(project.id)}
              onEnter={() => goToProject(project.id)}
              onRightClick={(x, y) => setRightClick({ id: project.id, x, y })}
              tick={massSelect ? { ticked: selection.selected.has(project.id), onToggle: () => selection.toggle(project.id) } : null}
            >
              <span>
                {project.accountCount} {plural(project.accountCount, "account")} · {project.postCount} {plural(project.postCount, "post")}
              </span>
              {/* With no post the line above already says "0 posts", so "No posts yet" is not said again (Polish/07 Part 17). */}
              {project.lastPostAt ? <span>Last post {postedDateText(new Date(project.lastPostAt))}</span> : null}
              {project.bannedRecently ? <span className="text-destructive">{project.bannedRecently} banned</span> : null}
            </RecordCard>
          ))}
        </RecordCardGrid>
      ) : (
      <EnterOnDoubleClick onEnter={goToProject}>
      <CrmTable<Column>
        columns={[
          { key: "name", label: "Project", column: "main", className: "min-w-40" },
          { key: "accounts", label: "Accounts", column: "meta", className: "hidden md:hidden @xl:table-cell" },
          { key: "posts", label: "Posts", column: "meta", className: "hidden md:hidden @2xl:table-cell" },
          { key: "last", label: "Last post", column: "preview", className: "hidden md:hidden @lg:table-cell" },
        ]}
        sort={sort}
        direction={direction}
        onSort={toggleSort}
        actions
        select={
          massSelect
            ? {
                noun: "projects",
                disabled: ids.length === 0,
                checked: selection.selectAllState(ids),
                onToggle: () => selection.toggleVisible(ids),
              }
            : null
        }
        empty={rows.length > 0 ? null : emptyLine}
      >
        {rows.map((project) => (
          <CrmTableRow
            key={project.id}
            open={project.id === openId}
            label={project.name}
            tick={{ shown: massSelect, ticked: selection.selected.has(project.id), onToggle: () => selection.toggle(project.id) }}
            // One click shows the project's summary on the right, a double click opens its own page, and the
            // bin deletes it (Tyler, 28 Nov 2026: "clicking on content once opens up the right panel and double
            // click goes to the editor", the eye gone with it: "Remove it").
            onOpen={() => pick(project.id)}
            cog={false}
            buttons={[pinRowButton(project.name, project.pinned, () => pin(project.id, !project.pinned))]}
            onDelete={() => setDeleting([project])}
            onRightClick={(x, y) => setRightClick({ id: project.id, x, y })}
          >
            <MainCell
              name={project.name}
              lead={<RecordPictureTile name={project.name} picture={project.picture} size="sm" />}
            >
              {project.pinned ? <PinnedMark /> : null}
              <span hidden {...rowMark(project.id)} />
              {project.bannedRecently ? (
                <Chip className="shrink-0 whitespace-nowrap text-destructive">{project.bannedRecently} banned</Chip>
              ) : null}
            </MainCell>
            <TableCell column="mutedMeta" className="hidden tabular-nums md:hidden @xl:table-cell">
              {project.accountCount}
            </TableCell>
            <TableCell column="mutedMeta" className="hidden tabular-nums md:hidden @2xl:table-cell">
              {project.postCount}
            </TableCell>
            <TableCell column="preview" className="hidden md:hidden @lg:table-cell">
              {project.lastPostAt ? postedDateText(new Date(project.lastPostAt)) : <span className="text-muted-foreground">Never</span>}
            </TableCell>
          </CrmTableRow>
        ))}
      </CrmTable>
      </EnterOnDoubleClick>
      )}
      {rightClick ? (
        <CrmRowMenu
          key={`${rightClick.id}-${rightClick.x}-${rightClick.y}`}
          at={rightClick}
          massSelect={{ on: massSelect, onToggle: () => toggleMassSelect(!massSelect ? rightClick.id : undefined) }}
          items={(() => {
            const project = projects.find((each) => each.id === rightClick.id)
            return project ? actionsFor(project) : []
          })()}
          onClose={() => setRightClick(null)}
        />
      ) : null}
    </div>
  )

  return frame({
    ids,
    showMiddleFor: `${q}|${projectId}`,
    showRightFor: pressedId && pressedId === search.open ? pressedId : undefined,
    middle,
    right: {
      label: "Project",
      showLabel: "Show the project",
      content: openProject ? (
        <ProjectSummary
          key={openProject.id}
          row={openProject}
          busy={busy}
          actions={actionsFor(openProject)}
          onOpenProject={() => goToProject(openProject.id)}
          onChanged={() => router.invalidate()}
        />
      ) : (
        <EmptyRecord
          title="Project"
          icon={<FolderOpenIcon aria-hidden />}
          line={projects.length ? "Click a project to see it here." : "Make a project with New project to see it here."}
          hideLabel="Hide the project"
        />
      ),
    },
    windows: (
      <>
        <ConfirmDialog
          open={deleting !== null}
          onOpenChange={(open) => {
            if (!open) setDeleting(null)
          }}
          title={
            shownDeleting && shownDeleting.length === 1
              ? `Delete ${shownDeleting[0].name}?`
              : `Delete ${shownDeleting?.length ?? 0} projects?`
          }
          description="A project that still holds accounts or keywords is kept, and says what it holds. Nothing is deleted along with a project."
          confirmLabel="Delete"
          destructive
          loading={busy}
          onConfirm={() => {
            if (deleting) void remove(deleting)
          }}
        />
      </>
    ),
  })
}

/**
 * One project on the right: its picture and what it makes, its networks
 * with what needs you on each, and its Archive. The ⋮ holds Pin, Pause and
 * Delete; Open project at the foot leads to the project's own page.
 */
function ProjectSummary({
  row,
  busy,
  actions,
  onOpenProject,
  onChanged,
}: {
  row: ProjectRow
  busy: boolean
  actions: RowMenuItem[]
  onOpenProject: () => void
  onChanged: () => Promise<unknown>
}) {
  const view = useLoad(() => loadProject(row.id), getProjectErrorMessage, { keys: [row.id] })
  const [menuOpen, setMenuOpen] = React.useState(false)
  const [pausing, setPausing] = React.useState(false)
  const project = view.data?.project ?? null
  const paused = Boolean(project?.pausedAt)

  async function togglePause() {
    setPausing(true)
    try {
      await pauseProject(row.id, !paused)
      view.retry()
      await onChanged()
    } catch (error) {
      showErrorToast(getProjectErrorMessage(error))
    } finally {
      setPausing(false)
    }
  }

  const runAction = (action: RowMenuItem) => () => {
    setMenuOpen(false)
    action.onSelect()
  }

  return (
    <RecordFrame
      avatar={
        // The project's own picture in place of an icon, which changes it (Tyler, 3 Dec 2026: "replace the icon
        // with the picutre instead"; `project-and-flow-pictures.md`). A pinned one says Pinned under its name.
        <RecordPictureEditor
          name={row.name}
          picture={row.picture}
          onSave={async (picture) => {
            try {
              await saveProjectPicture(row.id, picture)
            } catch (error) {
              showErrorToast(getProjectErrorMessage(error))
              throw error
            }
            await Promise.all([onChanged(), refreshProjectPictures()])
          }}
        />
      }
      title={row.name}
      // A click on the name renames the project (Tyler, 3 Dec 2026: "i should be able to cliuck on the name on
      // the right panel and rename the project or flow").
      onRename={async (name) => {
        try {
          await saveProject({ projectId: row.id, name })
        } catch (error) {
          showErrorToast(getProjectErrorMessage(error))
          throw error
        }
        await onChanged()
      }}
      line={paused ? "Paused" : row.pinned ? "Pinned" : null}
      hideLabel="Hide the project"
      actions={
        <TabbedMenu
          label="Project menu"
          align="end"
          width="20.4rem"
          open={menuOpen}
          onOpenChange={setMenuOpen}
          tabs={[
            {
              value: "general",
              label: "General",
              content: (
                <RecordMenuBody>
                  <RecordMenuActions>
                    {actions
                      .filter((action) => !action.destructive && action.label !== "Open project")
                      .map((action) => (
                        <MenuAction key={action.label} icon={action.icon} disabled={busy} onClick={runAction(action)}>
                          {action.label}
                        </MenuAction>
                      ))}
                    <MenuAction
                      icon={paused ? <PlayIcon className="size-4" /> : <PauseIcon className="size-4" />}
                      disabled={pausing || !project}
                      onClick={() => {
                        setMenuOpen(false)
                        void togglePause()
                      }}
                    >
                      {paused ? "Resume this project" : "Pause this project"}
                    </MenuAction>
                    {actions
                      .filter((action) => action.destructive)
                      .map((action) => (
                        <MenuAction key={action.label} destructive icon={action.icon} disabled={busy} onClick={runAction(action)}>
                          {action.label}
                        </MenuAction>
                      ))}
                  </RecordMenuActions>
                </RecordMenuBody>
              ),
            },
          ]}
        />
      }
      body={
        // Cards straight under one another, as the shell's records stack them.
        <div className="grid grid-cols-[minmax(0,1fr)]">
          {view.error ? (
            <ErrorRow message={view.error} onRetry={view.retry} />
          ) : !view.data || !project ? (
            <LoadingRow label="Opening the project" />
          ) : (
            <>
              {/* Grey cards of facts, as the shell's records are (Tyler, 12 Nov 2026: "the right panel is
                  mostly not using ui standards. Look at how shell does it"). */}
              <PanelCard icon={<FileTextIcon />} storageId="promo-project-summary-about" title="What it makes">
                {row.description ? (
                  <p className="text-sm whitespace-pre-line">{row.description}</p>
                ) : (
                  <DetailNote>No description yet. Open the project to write what you make.</DetailNote>
                )}
              </PanelCard>
              <PanelCard icon={<LayersIcon />} storageId="promo-project-summary-networks" title="Networks" meta={project.networks.length}>
                {project.networks.length ? (
                  <DetailRows>
                    {project.networks.map((network) => (
                      <NetworkLine key={network} name={NETWORK_NAMES[network]} view={view.data!} network={network} projectId={row.id} />
                    ))}
                  </DetailRows>
                ) : (
                  <DetailNote>No networks yet.</DetailNote>
                )}
              </PanelCard>
              {/* Drafts are the videos still in the editor, Exported the finished copies (posted ones too, as
                  every posted copy was exported first) and Uploaded the files uploaded as they were, in Content's status words (content-status.md). The
                  storage id stays the old Archive card's, so its folded state carries on. */}
              <PanelCard icon={<FolderArchiveIcon />} storageId="promo-project-summary-archive" title="Content" meta={(project.draftCount + project.exportCount + project.uploadCount).toLocaleString()}>
                <DetailRows>
                  <DetailRow label="Drafts" value={project.draftCount.toLocaleString()} />
                  <DetailRow label="Exported" value={project.exportCount.toLocaleString()} />
                  <DetailRow label="Uploaded" value={project.uploadCount.toLocaleString()} />
                </DetailRows>
                {project.bannedRecently ? (
                  <Link
                    to="/admin/anti-detect"
                    search={{ section: "bans", project: row.id, since: 30 }}
                    className="flex w-fit items-center gap-1 text-xs text-destructive hover:underline"
                  >
                    <BanIcon className="size-3" aria-hidden="true" />
                    {project.bannedRecently} {project.bannedRecently === 1 ? "account" : "accounts"} banned in the last 30 days
                  </Link>
                ) : null}
              </PanelCard>
            </>
          )}
        </div>
      }
      footer={
        <>
          <FooterState>
            <span className="text-muted-foreground">
              {row.accountCount} {row.accountCount === 1 ? "account" : "accounts"}
            </span>
          </FooterState>
          {/* It opens the project here, so its icon is an open folder before the words, as Open the run and Open
              in the editor carry theirs; ↗ read as a new tab (polish batch 6, 28 Nov 2026). */}
          <Button type="button" onClick={onOpenProject}>
            <FolderOpenIcon />
            Open project
          </Button>
        </>
      }
    />
  )
}

/**
 * A network's line: what needs you on its posts and what is waiting on its
 * commenting. "2 to answer" opens the network's commenting block on Today,
 * with this project in Filter (Part 29), where those replies wait.
 */
function NetworkLine({ name, view, network, projectId }: { name: string; view: ProjectView; network: keyof typeof NETWORK_NAMES; projectId: string }) {
  const needYou = view.postCounts?.[network] ?? 0
  const toAnswer = view.networkCounts?.[network] ?? 0
  const paused = view.project.pausedNetworks.includes(network)
  if (paused) return <DetailRow label={name} value="Paused" />
  if (!needYou && !toAnswer) return <DetailRow label={name} value="Nothing waiting" />
  return (
    <DetailRow
      label={name}
      value={
        <>
          {needYou ? `${needYou} ${plural(needYou, "needs", "need")} you` : null}
          {needYou && toAnswer ? " · " : null}
          {toAnswer && isCommentingNetwork(network) && view.project.commentingNetworks.includes(network) ? (
            <Link to="/admin/projects" search={commentingAddress(network, "today", { project: projectId })} className="underline-offset-2 hover:underline">
              {toAnswer} to answer
            </Link>
          ) : toAnswer ? (
            `${toAnswer} to answer`
          ) : null}
        </>
      }
    />
  )
}
