import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import { ColumnsIcon, FolderOpenIcon, type LucideIcon } from "lucide-react"

import { ProjectHeading } from "@/components/content-app/channel-tracker/project-heading"
import { type ProjectReads, readsNotice, useReadsMenu } from "@/components/content-app/channel-tracker/project-reads"
import { InView } from "@/components/content-app/empty-line"
import { useLocalList } from "@/components/content-app/local-list"
import { pinAction } from "@/components/content-app/pin-button"
import { PinnedMark } from "@/components/content-app/pinned-mark"
import type { CrmFrame } from "@/components/crm/crm-frame"
import { EmptyRecord } from "@/components/crm/record-frame"
import type { RecordAction } from "@/components/shared/record-footer"
import { NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import { deleteAction, useRecordWork } from "@/components/shared/three-panel/record-actions"
import { type ListColumn, RecordsList } from "@/components/shared/three-panel/records-list"
import { askedName } from "@/lib/content-app/asked-name"
import { tallyProject } from "@/lib/content-app/channel-tracker/project-sums"
import { COMPARE_MAX, followedWords, type ToolSearch } from "@/lib/content-app/channel-tracker/tools-search"
import { pinnedFirst } from "@/lib/content-app/pinned-first"
import type { useRememberedTableSort } from "@/lib/content-app/remembered-sort"
import { sortRows } from "@/lib/hooks/use-table-sort"
import { useListSearchNavigate } from "@/lib/nav/list-search"
import { showErrorToast } from "@/lib/toast/error-toast"

type Saved = { id: string; pinned: boolean; projectId: string | null; projectName: string | null }

/** How often the list asks again while something on it is being read. */
const READING_CHECK_MS = 10_000

/** Reads a tracker's saved tallies again every 10 seconds while one of them is being read. */
export function useFollowReads<Row>(reading: boolean, load: () => Promise<Row[]>, setRows: (rows: Row[]) => void) {
  const latest = React.useRef({ load, setRows })
  React.useEffect(() => {
    latest.current = { load, setRows }
  })
  React.useEffect(() => {
    if (!reading) return
    let gone = false
    const timer = window.setInterval(() => {
      void latest.current
        .load()
        .then((next) => (gone ? undefined : latest.current.setRows(next)))
        .catch(() => {})
    }, READING_CHECK_MS)
    return () => {
      gone = true
      window.clearInterval(timer)
    }
  }, [reading])
}

/**
 * One project's channels, or its accounts on the account trackers
 * (`workspace/docs/tools.md`), at `?project=<id>` or `none`: a row per saved
 * tally. One click shows it on the right, a double click opens it. Select
 * compares two to four side by side (Part 24), or deletes. Each tracker gives
 * its columns, its record and its doors.
 */
export function SavedTallies<Row extends Saved, Column extends string>({
  name,
  icon: Icon,
  tallies,
  setTallies,
  reload,
  search,
  project,
  frame,
  reads,
  newTally,
  nameOf,
  searched,
  sorting: { sort, direction, toggleSort, pickSort },
  startsOn,
  sortBy,
  main,
  columns,
  empty,
  deleteWords,
  pin: savePin,
  remove,
  describeError,
  renderRecord,
}: {
  /** What its columns are saved under. Never renamed. */
  name: string
  icon: LucideIcon
  tallies: Row[]
  setTallies: React.Dispatch<React.SetStateAction<Row[] | null>>
  reload: () => Promise<unknown>
  search: ToolSearch
  /** The project open: its id, or `NO_PROJECT`. */
  project: string
  frame: CrmFrame
  reads: ProjectReads
  newTally: React.ReactNode
  nameOf: (row: Row) => string
  /** The words a search looks in. */
  searched: (row: Row) => string
  sorting: ReturnType<typeof useRememberedTableSort<Column>>
  startsOn: Column
  sortBy: Record<Column, (row: Row) => string | number>
  main: { key: Column; label: string; cell: (row: Row) => { lead: React.ReactNode; line?: React.ReactNode } }
  columns: ListColumn<Row, Column>[]
  empty: string
  deleteWords: string
  pin: (id: string, pinned: boolean) => Promise<unknown>
  remove: (ids: string[]) => Promise<unknown>
  describeError: (error: unknown) => string
  renderRecord: (row: Row, actions: RecordAction[]) => React.ReactNode
}) {
  const navigate = useNavigate()
  const setListSearch = useListSearchNavigate()
  const menu = useReadsMenu(reads)
  const noun = followedWords(search.tool)
  const q = search.q ?? ""
  const needle = q.trim().toLowerCase()
  const here = tallies.filter((row) => tallyProject(row).id === project)
  const rows = pinnedFirst(
    sortRows(
      here.filter((row) => !needle || searched(row).toLowerCase().includes(needle)),
      { sort, direction },
      sortBy
    ),
    (row) => row.pinned
  )
  const openRow = here.find((row) => row.id === search.open) ?? null
  const goTo = (id: string) => void navigate({ to: "/admin/projects", search: { tool: search.tool, tally: id } })

  const work = useRecordWork({ describeError, refresh: reload })
  const { list, shown, pager } = useLocalList({
    noun,
    rows,
    nameOf,
    search,
    known: openRow !== null,
    filterKey: `${q}|${project}`,
    sortKey: `${sort}|${direction}`,
    work,
    describeError,
  })

  /** The row moves at once, and goes back if the save is refused. */
  function pin(row: Row) {
    const show = (pinned: boolean) => setTallies((current) => current?.map((each) => (each.id === row.id ? { ...each, pinned } : each)) ?? current)
    show(!row.pinned)
    void work.run(async () => {
      try {
        await savePin(row.id, !row.pinned)
      } catch (error) {
        show(row.pinned)
        throw error
      }
    })
  }
  function compare(ids: string[]) {
    if (ids.length < 2 || ids.length > COMPARE_MAX) return showErrorToast(`Tick 2 to ${COMPARE_MAX} ${noun.many} to compare them side by side.`)
    void navigate({ to: "/admin/projects", search: { tool: search.tool, compare: ids.join(",") } })
  }
  const deleteThese = (ids: string[], title: string) =>
    deleteAction({
      confirmLabel: ids.length === 1 ? "Delete tally" : "Delete tallies",
      title,
      description: list.withElsewhere(deleteWords),
      describeError,
      work: () => list.deleteMany(async () => (await remove(ids), { done: ids, kept: [] })),
    })
  const actionsOf = (row: Row): RecordAction[] => [
    { tick: "open", label: "Open tally", short: "Open", icon: FolderOpenIcon, primary: true, act: () => goTo(row.id) },
    pinAction(row.pinned, () => pin(row)),
    deleteThese([row.id], `Delete ${askedName(nameOf(row), `this ${noun.one}`)}?`),
  ]
  const one = noun.one[0].toUpperCase() + noun.one.slice(1)

  return frame({
    ids: list.ids,
    showMiddleFor: list.listKey,
    showRightFor: list.showRightFor,
    middle: (
      <RecordsList<Row, Column>
        name={name}
        list={list}
        rows={shown}
        tabs={<ProjectHeading search={search} />}
        notice={readsNotice(reads)}
        search={{ value: q, label: `Search ${noun.many} by name` }}
        menuItems={menu.items}
        primary={
          <>
            {menu.working}
            {newTally}
          </>
        }
        main={{
          key: main.key,
          label: main.label,
          cell: (row) => ({ name: nameOf(row), ...main.cell(row), children: row.pinned ? <PinnedMark /> : null }),
        }}
        columns={columns}
        sort={sort}
        direction={direction}
        onSort={toggleSort}
        onSortReset={() => pickSort(startsOn, "desc")}
        actions={actionsOf}
        rowIcons={["pin"]}
        bulk={{
          actions: [
            { tick: "compare", label: "Compare side by side", icon: ColumnsIcon, act: () => compare(list.ticked) },
            deleteThese(list.ticked, `Delete ${list.these}?`),
          ],
        }}
        onEnter={goTo}
        empty={here.length ? <NoMatches words={q} noun={noun.many} onClear={() => setListSearch({ q: undefined, page: undefined })} /> : <InView>{empty}</InView>}
        pager={pager}
      />
    ),
    right: {
      label: one,
      showLabel: `Show the ${noun.one}`,
      content: openRow ? (
        renderRecord(openRow, actionsOf(openRow))
      ) : (
        <EmptyRecord
          title={one}
          icon={<Icon aria-hidden />}
          line={here.length ? NO_MATCH_LINE : `Tally ${noun.one === "account" ? "an" : "a"} ${noun.one} to see it here.`}
          loading={rows.length > 0}
          hideLabel={`Hide the ${noun.one}`}
        />
      ),
    },
    windows: menu.window,
  })
}
