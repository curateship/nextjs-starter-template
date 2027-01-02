import * as React from "react"
import {
  BellIcon,
  CircleDotIcon,
  ClockIcon,
  FolderIcon,
  ListIcon,
  MessagesSquareIcon,
  PauseIcon,
  PlayIcon,
  RefreshCwIcon,
  SearchIcon,
  TagIcon,
  TimerIcon,
  XIcon,
} from "lucide-react"

import { EmptyLine, EmptyLineButton, InView } from "@/components/content-app/empty-line"
import { useLocalList } from "@/components/content-app/local-list"
import type { NewKeywordOpen } from "@/components/content-app/new-keyword"
import { PageList } from "@/components/content-app/page-list"
import { When } from "@/components/content-app/when"
import type { CrmFrame } from "@/components/crm/crm-frame"
import { EmptyRecord, RecordFrame } from "@/components/crm/record-frame"
import { PropertyDate, PropertyFact, PropertyMenuRow, PropertyRows } from "@/components/shared/property-rows"
import { RecordDetails } from "@/components/shared/record-details"
import { type RecordAction, RecordFooter } from "@/components/shared/record-footer"
import { RecordNotice } from "@/components/shared/record-status"
import { STATUS_DOT, StatusLabel, type StatusTone } from "@/components/shared/status-label"
import { NoneCell } from "@/components/shared/table-cells"
import { NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import { deleteAction, useRecordWork } from "@/components/shared/three-panel/record-actions"
import { Hint } from "@/components/social/hint"
import { useEveryProject } from "@/components/social/project-names"
import { deleteOneByOne } from "@/lib/content-app/delete-each"
import { useRememberedTableSort } from "@/lib/content-app/remembered-sort"
import { sortRows } from "@/lib/hooks/use-table-sort"
import { useListSearchNavigate } from "@/lib/nav/list-search"

const COLUMNS = ["keyword", "project", "where", "found", "searched", "status"] as const
type KeywordColumn = (typeof COLUMNS)[number]
const directionFor = (column: KeywordColumn) => (column === "found" || column === "searched" ? "desc" : "asc")

const NOUN = { one: "keyword", many: "keywords" }
const nameOf = (row: CommentingKeyword) => row.title

/** One keyword as the list and the right panel show it, whatever its network. */
export type CommentingKeyword = {
  id: string
  title: string
  projectId: string
  projectName: string
  /** "Search words", "Watch one subreddit's new posts", "A watched account". */
  kind: string
  /** Where it searches, when it says more than its title. */
  where: string | null
  /** How many of its posts wait on To look at. */
  toLook: number
  /** "3 posts, 1 to look at". */
  found: string
  lastRunAt: Date | null
  enabled: boolean
  running: boolean
  /** Why its last search failed, or null. */
  failed: string | null
  /** "Search again", or "Read again" for a watch. */
  runWords: string
  /** What goes with it when it is removed, for the question. */
  goes: string
  /** Its mark, for words: the choices and the one picked. */
  mark: { value: string; choices: readonly { value: string; label: string }[] } | null
  /** A watched account's bell for its new posts. */
  bell: boolean | null
}

/** Each throws with why when it is refused. The list is read again after. */
export type CommentingKeywordChanges = {
  run: (id: string) => Promise<unknown>
  switch: (id: string, enabled: boolean) => Promise<unknown>
  mark: (id: string, mark: string) => Promise<unknown>
  bell: (id: string, on: boolean) => Promise<unknown>
  remove: (id: string) => Promise<unknown>
  pause: (projectId: string, paused: boolean) => Promise<unknown>
}

/** How a keyword stands: one word and its colour, in its row and its dot. */
function keywordStatus(row: CommentingKeyword, stalled: boolean): { label: string; tone: StatusTone } {
  if (row.running) return stalled ? { label: "Waiting", tone: "waiting" } : { label: row.runWords === "Read again" ? "Reading" : "Searching", tone: "coming" }
  if (row.failed) return { label: "Failed", tone: "wrong" }
  return row.enabled ? { label: "On", tone: "live" } : { label: "Off", tone: "quiet" }
}

/**
 * A commenting block's Keywords tab (Part 24, `workspace/docs/commenting.md`),
 * the same on Reddit, X, Medium and LinkedIn: every keyword of every project
 * in the middle, and the one picked on the right with its project, its kind,
 * its timed searches, its mark or its bell. Search again, Show its posts,
 * Pause commenting for its project and Remove are in its footer and its
 * right-click. New keyword asks which project first, since a keyword belongs
 * to one.
 */
export function CommentingKeywordsList({
  network,
  frame,
  tabs,
  filter,
  search,
  keywords,
  loading,
  stalled,
  newKeyword,
  onShowPosts,
  pausedFor,
  changes,
  refresh,
  describeError,
  windows,
}: {
  /** "Reddit", "X". */
  network: string
  frame: CrmFrame
  tabs: React.ReactNode
  /** Filter's Project row, as on the block's other lists. */
  filter: React.ReactNode
  search: { q?: string; open?: string; page?: number; size?: number }
  keywords: CommentingKeyword[]
  loading: boolean
  /** The browser program is not running, so a search waits rather than runs. */
  stalled: boolean
  /** The network's New keyword, which asks for the project first while every project shows. */
  newKeyword: (open: NewKeywordOpen) => React.ReactNode
  /** Lists its posts: To look at, Filter on the keyword and its project. */
  onShowPosts: (keyword: CommentingKeyword) => void
  pausedFor: (projectId: string) => boolean
  changes: CommentingKeywordChanges
  refresh: () => Promise<unknown>
  describeError: (error: unknown) => string
  windows: React.ReactNode
}) {
  const everyProject = useEveryProject()
  const setListSearch = useListSearchNavigate()
  const [adding, setAdding] = React.useState(false)
  const q = search.q ?? ""
  const words = q.trim().toLowerCase()
  // Every heading sorts, A to Z first and again to turn round (Tyler, 1 Dec 2026: "Every table header should be sortable").
  const { sort, direction, toggleSort, usualSort, resetSort } = useRememberedTableSort<KeywordColumn>("content-commenting-keywords", COLUMNS, { sort: "keyword", direction: "asc" }, directionFor)
  const status = (row: CommentingKeyword) => keywordStatus(row, stalled)
  const rows = sortRows(
    words ? keywords.filter((row) => `${row.title} ${row.projectName} ${row.where ?? ""}`.toLowerCase().includes(words)) : keywords,
    { sort, direction },
    {
      keyword: (row) => row.title.toLowerCase(),
      project: (row) => row.projectName.toLowerCase(),
      where: (row) => (row.where ?? row.kind).toLowerCase(),
      found: (row) => row.toLook,
      searched: (row) => (row.lastRunAt ? new Date(row.lastRunAt).getTime() : 0),
      status: (row) => status(row).label,
    }
  )
  const openRow = keywords.find((row) => row.id === search.open) ?? null
  const work = useRecordWork({ describeError, refresh })
  const { list, shown, pager } = useLocalList({
    noun: NOUN,
    rows,
    nameOf,
    search,
    known: loading || openRow !== null,
    filterKey: q,
    sortKey: `${sort}|${direction}`,
    work,
    describeError,
  })

  const removeThese = (these: CommentingKeyword[], title: string): RecordAction => ({
    ...deleteAction({
      confirmLabel: these.length === 1 ? "Remove keyword" : "Remove keywords",
      title,
      description: list.withElsewhere(these[0]?.goes ?? ""),
      describeError,
      work: () => list.deleteMany(async () => {
        const { done, kept } = await deleteOneByOne(these.map((row) => row.id), changes.remove, describeError)
        return { done, kept: kept.map((refusal) => refusal.id) }
      }),
    }),
    tick: "remove",
    label: "Remove",
    icon: XIcon,
  })
  const actionsOf = (row: CommentingKeyword): RecordAction[] => {
    const paused = pausedFor(row.projectId)
    return [
      { tick: "run", label: row.runWords, icon: RefreshCwIcon, primary: true, busy: row.running, refusal: row.running ? "It is searching already." : null, act: () => work.act(row.id, () => changes.run(row.id)) },
      { tick: "posts", label: "Show its posts", short: "Posts", icon: ListIcon, act: () => onShowPosts(row) },
      {
        tick: "pause",
        label: paused ? `Resume ${network} on ${row.projectName}` : `Pause ${network} on ${row.projectName}`,
        short: paused ? "Resume" : "Pause",
        icon: paused ? PlayIcon : PauseIcon,
        act: () => work.act(row.id, () => changes.pause(row.projectId, !paused)),
      },
      removeThese([row], `Remove "${row.title}"?`),
    ]
  }
  const ticked = rows.filter((row) => list.ticked.includes(row.id))

  return frame({
    ids: list.ids,
    showMiddleFor: list.listKey,
    showRightFor: list.showRightFor,
    windows,
    middle: (
      <PageList<CommentingKeyword, KeywordColumn>
        name="content-commenting-keywords"
        list={list}
        rows={shown}
        tabs={tabs}
        search={{ value: q, label: "Search keywords by their words, project or place" }}
        filter={filter}
        primary={newKeyword({ open: adding, onOpenChange: setAdding })}
        main={{
          key: "keyword",
          label: "Keyword",
          cell: (row) => ({
            name: row.title,
            // A phone has no other column, so the row says its project and what it found (Part 52).
            line: (
              <span className="@lg:hidden">{[everyProject ? row.projectName : null, row.found].filter(Boolean).join(" · ")}</span>
            ),
            children: row.mark?.value ? (
              <Hint label={row.mark.choices.find((choice) => choice.value === row.mark?.value)?.label ?? "Marked"}>
                <TagIcon className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-label="Marked" />
              </Hint>
            ) : null,
          }),
        }}
        columns={[
          ...(everyProject
            ? [{ key: "project" as const, label: "Project", className: "hidden md:hidden @2xl:table-cell", cellClassName: "max-w-40", cell: (row: CommentingKeyword) => <span className="block truncate">{row.projectName}</span> }]
            : []),
          {
            key: "where",
            label: "Where",
            className: "hidden md:hidden @4xl:table-cell",
            cellClassName: "max-w-48",
            cell: (row) => <span className="block truncate">{row.where ?? row.kind}</span>,
          },
          { key: "found", label: "To look at", className: "hidden md:hidden @lg:table-cell", cell: (row) => (row.toLook ? <span className="tabular-nums">{row.toLook.toLocaleString()}</span> : <NoneCell />) },
          { key: "searched", label: "Last search", className: "hidden md:hidden @3xl:table-cell", cell: (row) => <When at={row.lastRunAt} /> },
          { key: "status", label: "Status", cell: (row) => <StatusLabel tone={status(row).tone}>{status(row).label}</StatusLabel> },
        ]}
        sort={sort}
        direction={direction}
        onSort={toggleSort}
        usualSort={usualSort}
        onSortReset={resetSort}
        actions={actionsOf}
        bulk={{
          actions: [
            {
              tick: "run",
              label: "Search again",
              icon: RefreshCwIcon,
              act: () =>
                void work.run(() =>
                  list.changeMany(list.ticked, () => deleteOneByOne(list.ticked, changes.run, describeError), { could: "could not be searched" })
                ),
            },
            removeThese(ticked, `Remove ${list.these}?`),
          ],
        }}
        empty={
          loading ? null : words ? (
            <NoMatches words={q} noun="keywords" onClear={() => setListSearch({ q: undefined, page: undefined })} />
          ) : (
            <InView>
              <EmptyLine line={`No ${network} keywords yet. What a keyword finds shows under To look at.`} action={<EmptyLineButton label="New keyword" onClick={() => setAdding(true)} />} />
            </InView>
          )
        }
        pager={pager}
      />
    ),
    right: {
      label: "Keyword",
      showLabel: "Show the keyword",
      content: openRow ? (
        <KeywordRecord
          key={openRow.id}
          network={network}
          keyword={openRow}
          status={status(openRow)}
          stalled={stalled}
          paused={pausedFor(openRow.projectId)}
          busy={work.busy}
          actions={actionsOf(openRow)}
          onChange={(job) => work.act(openRow.id, job)}
          changes={changes}
        />
      ) : loading ? null : (
        <EmptyRecord
          title="Keyword"
          icon={<SearchIcon aria-hidden />}
          line={words ? NO_MATCH_LINE : "Make one with New keyword to see its searches here."}
          hideLabel="Hide the keyword"
        />
      ),
    },
  })
}

/** One keyword: what it searches and how its searches stand, each line that can change changing where it stands. */
function KeywordRecord({
  network,
  keyword,
  status,
  stalled,
  paused,
  busy,
  actions,
  onChange,
  changes,
}: {
  network: string
  keyword: CommentingKeyword
  status: { label: string; tone: StatusTone }
  stalled: boolean
  paused: boolean
  busy: boolean
  actions: RecordAction[]
  onChange: (job: () => Promise<unknown>) => void
  changes: CommentingKeywordChanges
}) {
  const { mark } = keyword
  const onOff = [
    { value: "on", label: "On" },
    { value: "off", label: "Off" },
  ]
  return (
    <RecordFrame
      avatar={<SearchIcon aria-hidden />}
      title={keyword.title}
      status={{ label: status.label, dot: STATUS_DOT[status.tone] }}
      hideLabel="Hide the keyword"
      body={
        <>
          {keyword.failed ? <RecordNotice>The last search failed: {keyword.failed}</RecordNotice> : null}
          {keyword.running && stalled ? <RecordNotice>Its search waits for the browser program, which is not running.</RecordNotice> : null}
          <RecordDetails storageId="content-commenting-keyword">
            <PropertyRows>
              <PropertyFact icon={<CircleDotIcon />} label="Status" value={<StatusLabel tone={status.tone}>{status.label}</StatusLabel>} />
              <PropertyFact icon={<FolderIcon />} label="Project" value={keyword.projectName} />
              <PropertyFact icon={<TagIcon />} label="Type" value={keyword.kind} />
              {keyword.where ? <PropertyFact icon={<SearchIcon />} label="Where" value={keyword.where} /> : null}
              <PropertyFact icon={<ListIcon />} label="Found" value={keyword.found} />
              <PropertyFact
                icon={<ClockIcon />}
                label="Last search"
                value={keyword.lastRunAt ? <PropertyDate value={keyword.lastRunAt} time /> : "Never"}
                tone={keyword.lastRunAt ? "plain" : "empty"}
              />
              <PropertyMenuRow
                icon={<TimerIcon />}
                label="Timed searches"
                tip={`Off, it searches only when you click ${keyword.runWords}.`}
                value={keyword.enabled ? "On" : "Off"}
                options={onOff}
                selected={keyword.enabled ? "on" : "off"}
                busy={busy}
                onPick={(next) => onChange(() => changes.switch(keyword.id, next === "on"))}
              />
              {mark ? (
                <PropertyMenuRow
                  icon={<TagIcon />}
                  label="These words are"
                  value={mark.choices.find((choice) => choice.value === mark.value)?.label ?? mark.choices[0].label}
                  options={mark.choices.map((choice) => ({ value: choice.value, label: choice.label }))}
                  selected={mark.value}
                  busy={busy}
                  onPick={(next) => onChange(() => changes.mark(keyword.id, next))}
                />
              ) : null}
              {keyword.bell !== null ? (
                <PropertyMenuRow
                  icon={<BellIcon />}
                  label="Bell"
                  tip="On, the bell rings for each of its new posts."
                  value={keyword.bell ? "On" : "Off"}
                  options={onOff}
                  selected={keyword.bell ? "on" : "off"}
                  busy={busy}
                  onPick={(next) => onChange(() => changes.bell(keyword.id, next === "on"))}
                />
              ) : null}
              <PropertyFact
                icon={<MessagesSquareIcon />}
                label="Commenting"
                value={paused ? "Paused" : "On"}
                tip={
                  paused
                    ? `${network} comments on ${keyword.projectName} are waiting. Resume is in the ⋮ at the foot.`
                    : `Pause in the ⋮ at the foot holds ${network} comments on ${keyword.projectName}. Its own posts still go out.`
                }
              />
            </PropertyRows>
          </RecordDetails>
        </>
      }
      footer={<RecordFooter kind="content-commenting-keyword" defaults={["run", "posts"]} label="More for this keyword" actions={actions} />}
    />
  )
}
