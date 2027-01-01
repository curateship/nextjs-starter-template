import * as React from "react"
import { DownloadIcon, ExternalLinkIcon, FileIcon, ListTodoIcon, MessagesSquareIcon } from "lucide-react"

import { CrmRowMenu, type RowMenuItem } from "@/components/crm/crm-row"
import { CrmTable, CrmTableRow, MainCell } from "@/components/crm/crm-table"
import { SmallPicture } from "@/components/project/small-picture"
import { DashboardTablePagination } from "@/components/shared/dashboard-table"
import { NoMatches } from "@/components/shared/three-panel/list-parts"
import { useOptionalShellRuntime } from "@/components/shell/shell-layout"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { TableCell } from "@/components/ui/table"
import { loadProjectFiles, type ProjectFile } from "@/lib/api/project/task-files"
import { DEFAULT_DASHBOARD_ROWS_PER_PAGE } from "@/lib/custom-shell"
import { formatFileSize } from "@/lib/format/format-bytes"
import { formatDate } from "@/lib/format/format-time"
import { getProjectErrorMessage } from "@/lib/project/errors"
import { taskFileHref } from "@/lib/project/files"
import { useProjectLive } from "@/lib/project/use-project-live"

type Loaded = { state: "loading" } | { state: "error"; message: string } | { state: "ready"; files: ProjectFile[] }

type FileSort = "name" | "task" | "by" | "size" | "date"
/** The newest first, as the server lists them. */
const USUAL = { sort: "date", direction: "desc" } as const

const IN_CHAT = "The project's chat"
const placeOf = (file: ProjectFile) => file.task?.title ?? IN_CHAT
const adderOf = (file: ProjectFile) => file.uploadedBy?.name ?? "A former member"

function compareFiles(sort: FileSort, a: ProjectFile, b: ProjectFile) {
  if (sort === "name") return a.name.localeCompare(b.name)
  if (sort === "task") return placeOf(a).localeCompare(placeOf(b))
  if (sort === "by") return adderOf(a).localeCompare(adderOf(b))
  if (sort === "size") return a.sizeBytes - b.sizeBytes
  return a.createdAt.localeCompare(b.createdAt)
}

function download(file: ProjectFile) {
  const link = document.createElement("a")
  link.href = taskFileHref(file.id)
  link.download = file.name
  link.click()
}

/**
 * The project's Files tab: every file from its tasks and its own chat in the
 * shell's table, newest first, so "where was that logo?" has one place to
 * look. A click on a row opens the task it is on, or the project's chat; its
 * arrow downloads it, and its small picture opens it full size. The header's
 * search looks through names, tasks and people. It follows changes live, the
 * same as the Board. See `workspace/docs/projects-and-tasks.md`, "The Files tab".
 */
export function ProjectFiles({
  projectId,
  words,
  onClearWords,
  openTaskId,
  onOpenTask,
  onOpenChat,
}: {
  projectId: string
  /** What the header's search box holds. */
  words: string
  onClearWords: () => void
  /** The task open on the right, whose files show as open. */
  openTaskId: string | undefined
  onOpenTask: (taskId: string) => void
  onOpenChat: () => void
}) {
  const [loaded, setLoaded] = React.useState<Loaded>({ state: "loading" })
  const [{ sort, direction }, setSort] = React.useState<{ sort: FileSort; direction: "asc" | "desc" }>(USUAL)
  const usualSize = useOptionalShellRuntime()?.config.dashboardRowsPerPage ?? DEFAULT_DASHBOARD_ROWS_PER_PAGE
  const [size, setSize] = React.useState<number | null>(null)
  const [menu, setMenu] = React.useState<{ file: ProjectFile; x: number; y: number } | null>(null)

  const reload = React.useCallback(async () => {
    try {
      setLoaded({ state: "ready", files: await loadProjectFiles(projectId) })
    } catch (error) {
      // A failed refresh keeps the list already showing.
      setLoaded((current) =>
        current.state === "ready" ? current : { state: "error", message: getProjectErrorMessage(error) }
      )
    }
  }, [projectId])

  React.useEffect(() => {
    void reload()
  }, [reload])
  useProjectLive(projectId, () => true, () => void reload())

  const asked = words.trim().toLowerCase()
  // A new search or sort starts at its first page.
  const listKey = `${asked}|${sort}|${direction}|${size}`
  const [turned, setTurned] = React.useState({ listKey, page: 1 })
  const files = loaded.state === "ready" ? loaded.files : null
  const found = React.useMemo(() => {
    const sign = direction === "asc" ? 1 : -1
    return (files ?? [])
      .filter((file) => !asked || [file.name, placeOf(file), adderOf(file)].some((text) => text.toLowerCase().includes(asked)))
      .sort((a, b) => sign * compareFiles(sort, a, b))
  }, [files, asked, sort, direction])

  if (loaded.state === "loading") return <LoadingRow label="Loading the files…" />
  if (loaded.state === "error") {
    return (
      <ErrorRow
        message={loaded.message}
        onRetry={() => {
          setLoaded({ state: "loading" })
          void reload()
        }}
      />
    )
  }

  const pageSize = size ?? usualSize
  const totalPages = Math.max(1, Math.ceil(found.length / pageSize))
  const page = Math.min(turned.listKey === listKey ? turned.page : 1, totalPages)
  const open = (file: ProjectFile) => (file.task ? onOpenTask(file.task.id) : onOpenChat())
  const menuOf = (file: ProjectFile): RowMenuItem[] => [
    {
      label: file.task ? "Open its task" : "Open Chat",
      icon: file.task ? <ListTodoIcon className="size-4" /> : <MessagesSquareIcon className="size-4" />,
      onSelect: () => open(file),
    },
    ...(file.picture
      ? [
          {
            label: "Open full size",
            icon: <ExternalLinkIcon className="size-4" />,
            onSelect: () => void window.open(taskFileHref(file.id, true), "_blank", "noreferrer"),
          },
        ]
      : []),
    { label: "Download", icon: <DownloadIcon className="size-4" />, onSelect: () => download(file) },
  ]

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <CrmTable<FileSort>
        name="project-files"
        columns={[
          { key: "name", label: "Name" },
          { key: "task", label: "Task" },
          { key: "by", label: "Added by", className: "hidden md:hidden @xl:table-cell" },
          { key: "size", label: "Size", className: "hidden md:hidden @xl:table-cell" },
          { key: "date", label: "Date" },
        ]}
        sort={sort}
        direction={direction}
        onSort={(column) =>
          setSort(
            column === sort
              ? { sort, direction: direction === "asc" ? "desc" : "asc" }
              : { sort: column, direction: column === "date" || column === "size" ? "desc" : "asc" }
          )
        }
        usualSort={USUAL}
        onSortReset={() => setSort(USUAL)}
        listKey={`${listKey}|${page}`}
        empty={
          found.length ? undefined : asked ? (
            <NoMatches words={words} noun="files" onClear={onClearWords} />
          ) : (
            "No files yet. Files added to a task, or sent in a chat, show here."
          )
        }
      >
        {found.slice((page - 1) * pageSize, page * pageSize).map((file) => (
          <CrmTableRow
            key={file.id}
            open={file.task !== null && file.task.id === openTaskId}
            label={file.name}
            cog={false}
            buttons={[{ label: `Download ${file.name}`, icon: <DownloadIcon className="size-4" />, onPress: () => download(file) }]}
            onOpen={() => open(file)}
            onRightClick={(x, y) => setMenu({ file, x, y })}
          >
            <MainCell
              name={file.name}
              lead={
                file.picture ? (
                  <a
                    href={taskFileHref(file.id, true)}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={`Open ${file.name} full size`}
                    className="shrink-0"
                  >
                    <SmallPicture fileId={file.id} className="size-7" />
                  </a>
                ) : (
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-muted">
                    <FileIcon className="size-4 text-muted-foreground" aria-hidden />
                  </span>
                )
              }
            />
            <TableCell column="mutedMeta" className="max-w-48 truncate">{placeOf(file)}</TableCell>
            <TableCell column="mutedMeta" className="hidden md:hidden @xl:table-cell">{adderOf(file)}</TableCell>
            <TableCell column="mutedMeta" className="hidden md:hidden @xl:table-cell">{formatFileSize(file.sizeBytes)}</TableCell>
            <TableCell column="mutedMeta">{formatDate(file.createdAt)}</TableCell>
          </CrmTableRow>
        ))}
      </CrmTable>
      {found.length > pageSize || size ? (
        <div className="border-t">
          <DashboardTablePagination
            page={page}
            pageSize={pageSize}
            total={found.length}
            totalPages={totalPages}
            onPageChange={(next) => setTurned({ listKey, page: next })}
            onPageSizeChange={setSize}
          />
        </div>
      ) : null}
      {menu ? (
        <CrmRowMenu at={menu} massSelect={null} items={menuOf(menu.file)} onClose={() => setMenu(null)} />
      ) : null}
    </div>
  )
}
