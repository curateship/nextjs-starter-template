import * as React from "react"
import { isString, keptKey, useKept, useKeptOwner, useKeptPath } from "@/lib/content-app/kept-in-browser"
import { BellIcon, ListIcon, Loader2Icon, PauseIcon, PlayIcon, PlusIcon, RefreshCwIcon, SearchIcon, TagIcon, XIcon } from "lucide-react"

import { CrmTable, CrmTableRow, OpenBar } from "@/components/crm/crm-table"
import { upperFirst } from "@/lib/content-app/edited-when"
import { DetailRow, DetailRows } from "@/components/dashboard-page/detail-rows"
import { ListHeader } from "@/components/content-app/list-header"
import { PanelReopenButton } from "@/components/shared/three-panels"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { useEveryProject } from "@/components/social/project-names"
import { ProjectColumns } from "@/components/social/projects/project-columns"
import { XPanelFrame } from "@/components/social/x/x-panel-frame"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { TableCell } from "@/components/ui/table"
import { useRememberedTableSort } from "@/lib/content-app/remembered-sort"
import { sortRows } from "@/lib/hooks/use-table-sort"
import { useWideScreen } from "@/lib/layout/wide-screen"

type KeywordColumn = "keyword" | "where"
const KEYWORD_COLUMNS: readonly KeywordColumn[] = ["keyword", "where"]

/**
 * A commenting block's Keywords row (Part 24, `workspace/docs/commenting.md`),
 * the same on Reddit, X, Medium and LinkedIn: every keyword of every project
 * in the middle, each with its project, its kind and whether its timed
 * searches are on, and the keyword picked on the right with what the
 * keywords dropdown does to it: search again, its mark or its bell, switch
 * it off, remove it. New keyword asks which project first, since a keyword
 * belongs to one. Pause commenting for the keyword's project sits at the
 * right panel's foot, as it sits at the dropdown's.
 */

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
  /** "3 posts, 1 to look at". */
  found: string
  /** "2 hours ago", "not searched yet". */
  lastSearch: string
  enabled: boolean
  running: boolean
  /** Why its last search failed, or null. */
  failed: string | null
  /** "Search again", or "Read again" for a watch. */
  runWords: string
  /** Its mark, for words: the choices and the one picked. */
  mark: { value: string; choices: { value: string; label: string }[] } | null
  /** A watched account's bell for its new posts. */
  bell: boolean | null
}

export type CommentingKeywordActions = {
  onRun: (id: string) => Promise<void>
  onSwitch: (id: string, enabled: boolean) => Promise<void>
  onMark: (id: string, mark: string) => Promise<void>
  onBell: (id: string, on: boolean) => Promise<void>
  onDelete: (id: string) => Promise<void>
  /** Lists its posts: To look at, Filter on the keyword and its project. */
  onShowPosts: (keyword: CommentingKeyword) => void
  pausedFor: (projectId: string) => boolean
  onPauseProject: (projectId: string, paused: boolean) => Promise<void>
}

export function CommentingKeywordsList({
  network,
  left,
  header,
  keywords,
  loading,
  stalled,
  addForm,
  openId,
  onOpen,
  actions,
  children,
}: {
  /** "Reddit", "X". */
  network: string
  left: React.ReactNode
  /** The list dropdown and Filter the header starts with, as on the block's other lists. */
  header: { tabs: React.ReactNode; filter: React.ReactNode }
  keywords: CommentingKeyword[]
  loading: boolean
  /** The browser program is not running, so a search waits rather than runs. */
  stalled: boolean
  /** The network's own add form, asking for the project first while every project shows. `close` shuts it. */
  addForm: (close: () => void) => React.ReactNode
  openId: string | null
  onOpen: (id: string | null) => void
  actions: CommentingKeywordActions
  /** Windows, drawn beside the columns. */
  children: React.ReactNode
}) {
  const desktop = useWideScreen()
  const everyProject = useEveryProject()
  // Kept per page and network after a reload too (coming-back.md).
  const [search, setSearch] = useKept(keptKey("commenting-keywords-search", useKeptOwner(), useKeptPath(), network), "", isString)
  const [adding, setAdding] = React.useState(false)
  const words = search.trim().toLowerCase()
  // Both headings sort, A to Z first and again to turn round (Tyler, 1 Dec 2026: "Every table header should be
  // sortable"). They showed "Keyword" as the sort and sorted nothing.
  const { sort, direction, toggleSort } = useRememberedTableSort<KeywordColumn>("content-commenting-keywords", KEYWORD_COLUMNS, { sort: "keyword", direction: "asc" })
  const shown = sortRows(
    words ? keywords.filter((row) => `${row.title} ${row.projectName} ${row.where ?? ""}`.toLowerCase().includes(words)) : keywords,
    { sort, direction },
    { keyword: (row) => row.title.toLowerCase(), where: (row) => (row.where ?? "").toLowerCase() }
  )
  // The first keyword opens by itself, so the right panel is never empty.
  const open = keywords.find((row) => row.id === openId) ?? shown[0] ?? null

  const middle = (
    <div className="@container flex min-h-0 flex-1 flex-col">
      <ListHeader
        tabs={
          <>
            <PanelReopenButton side="left" label="Show the Projects page" />
            {header.tabs}
          </>
        }
        search={{ name: "commenting-keyword-search", label: "Search the keywords", placeholder: "Search keywords", value: search, onChange: setSearch }}
        filter={header.filter}
        massSelect={null}
        primary={
          <Popover open={adding} onOpenChange={setAdding}>
            <PopoverTrigger asChild>
              <DashboardToolbarButton type="button">
                <PlusIcon className="size-4" />
                <span className="@max-3xl:sr-only">New keyword</span>
              </DashboardToolbarButton>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-80 p-3">
              {addForm(() => setAdding(false))}
            </PopoverContent>
          </Popover>
        }
        end={<PanelReopenButton side="right" label="Show the keyword" />}
        menuLabel="More for these keywords"
      />
      {loading && !keywords.length ? null : (
        <CrmTable<KeywordColumn>
          columns={[
            { key: "keyword", label: "Keyword", column: "main", className: "min-w-40 @2xl:w-px" },
            { key: "where", label: "Where", column: "preview", className: "hidden w-full max-w-none md:hidden @2xl:table-cell" },
          ]}
          sort={sort}
          direction={direction}
          onSort={toggleSort}
          actions={false}
          select={null}
          empty={
            shown.length
              ? null
              : keywords.length
                ? "No keyword matches that."
                : `No ${network} keywords yet. Click New keyword to add one, and its posts show under To look at.`
          }
        >
          {shown.map((row) => (
            <CrmTableRow key={row.id} open={row.id === open?.id} label={row.title} onOpen={() => onOpen(row.id)}>
              {/* The keyword takes the room it needs, up to 18rem, and Where the rest, cut first: the two shared the
                  room and "back pain from sitting" read "back pain fro..." (Tyler, 19 Dec 2026). */}
              <TableCell column="main" className="min-w-40 @2xl:!w-px @2xl:!max-w-none">
                <span className="flex min-w-0 items-center gap-2">
                  <OpenBar />
                  <span
                    data-row-name=""
                    className="line-clamp-1 min-w-0 font-medium break-all whitespace-normal @2xl:block @2xl:max-w-72 @2xl:truncate @2xl:break-normal"
                  >
                    {row.title}
                  </span>
                  {row.running ? <Loader2Icon className="size-3.5 shrink-0 animate-spin text-muted-foreground" aria-label="Searching now" /> : null}
                  {row.mark?.value ? <TagIcon className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-label="Marked" /> : null}
                </span>
              </TableCell>
              <TableCell column="preview" className="hidden w-full max-w-0 md:hidden @2xl:table-cell">
                <span className="block truncate text-muted-foreground">
                  {[everyProject ? row.projectName : null, row.kind, row.where, row.found, row.enabled ? null : "Off"].filter(Boolean).join(" · ")}
                </span>
              </TableCell>
            </CrmTableRow>
          ))}
        </CrmTable>
      )}
    </div>
  )

  const right = (
    <XPanelFrame title={open ? open.title : "Keyword"} icon={<SearchIcon />} onBack={desktop || !openId ? undefined : () => onOpen(null)}>
      {open ? (
        <KeywordPanel key={open.id} network={network} keyword={open} stalled={stalled} paused={actions.pausedFor(open.projectId)} actions={actions} />
      ) : (
        <p className="p-4 text-sm text-muted-foreground">A keyword you add shows here, with its searches and its switch.</p>
      )}
    </XPanelFrame>
  )

  return (
    <ProjectColumns left={left} middle={middle} right={right} reopenInHeader rightOpen={Boolean(openId)} rightId={openId} onCloseRight={() => onOpen(null)} rightLabel="Show the keyword">
      {children}
    </ProjectColumns>
  )
}

/** One keyword, as its row in the keywords dropdown had it, with its project's commenting pause at the foot. */
function KeywordPanel({
  network,
  keyword,
  stalled,
  paused,
  actions,
}: {
  network: string
  keyword: CommentingKeyword
  stalled: boolean
  paused: boolean
  actions: CommentingKeywordActions
}) {
  const [busy, setBusy] = React.useState<string | null>(null)
  const act = (what: string, run: () => Promise<void>) => async () => {
    setBusy(what)
    try {
      await run()
    } finally {
      setBusy(null)
    }
  }
  const facts: [string, string][] = [
    ["Project", keyword.projectName],
    ["Kind", keyword.kind],
    ...(keyword.where ? [["Where", keyword.where] as [string, string]] : []),
    ["Last search", keyword.running ? (stalled ? "Waiting for the browser program" : "Searching now") : keyword.lastSearch],
    ["Found", keyword.found],
  ]
  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-4 overflow-y-auto p-4 text-sm">
      <DetailRows>
        {facts.map(([label, value]) => (
          <DetailRow key={label} label={label} value={upperFirst(value)} />
        ))}
      </DetailRows>
      {keyword.failed ? <p className="text-destructive">{keyword.failed}</p> : null}
      <label className="flex items-center justify-between gap-3">
        <span className="min-w-0">
          Timed searches
          <span className="block text-xs text-muted-foreground">Off, it searches only when you click {keyword.runWords}.</span>
        </span>
        <Switch checked={keyword.enabled} disabled={busy !== null} onCheckedChange={(enabled) => void act("switch", () => actions.onSwitch(keyword.id, enabled))()} />
      </label>
      {keyword.mark ? (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-2">
          <span>These words are</span>
          <Select value={keyword.mark.value || "plain"} disabled={busy !== null} onValueChange={(next) => void act("mark", () => actions.onMark(keyword.id, next === "plain" ? "" : next))()}>
            <SelectTrigger className="w-full" aria-label="These words are">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {keyword.mark.choices.map((choice) => (
                <SelectItem key={choice.value || "plain"} value={choice.value || "plain"}>
                  {choice.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      ) : null}
      {keyword.bell !== null ? (
        <label className="flex items-center justify-between gap-3">
          <span className="flex min-w-0 items-center gap-2">
            <BellIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            Ring the bell for its new posts
          </span>
          <Switch checked={keyword.bell} disabled={busy !== null} onCheckedChange={(on) => void act("bell", () => actions.onBell(keyword.id, on))()} />
        </label>
      ) : null}
      <div className="flex flex-wrap gap-2 [&>button]:max-w-full">
        <Button type="button" variant="outline" disabled={busy !== null || keyword.running} onClick={() => void act("run", () => actions.onRun(keyword.id))()}>
          {busy === "run" ? <Loader2Icon className="animate-spin" /> : <RefreshCwIcon />}
          {keyword.runWords}
        </Button>
        <Button type="button" variant="outline" onClick={() => actions.onShowPosts(keyword)}>
          <ListIcon />
          Show its posts
        </Button>
        <Button type="button" variant="outline" className="h-auto min-h-8 py-1.5 text-left whitespace-normal text-destructive" disabled={busy !== null} onClick={() => void act("delete", () => actions.onDelete(keyword.id))()}>
          {busy === "delete" ? <Loader2Icon className="animate-spin" /> : <XIcon />}
          Remove it and what it found
        </Button>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-2 border-t pt-4">
        <Button type="button" variant="outline" className="max-w-full justify-self-start" disabled={busy !== null} onClick={() => void act("pause", () => actions.onPauseProject(keyword.projectId, !paused))()}>
          {busy === "pause" ? <Loader2Icon className="animate-spin" /> : paused ? <PlayIcon /> : <PauseIcon />}
          {paused ? "Resume commenting" : "Pause commenting"}
        </Button>
        <p className="text-xs text-muted-foreground">
          {paused
            ? `${network} comments on ${keyword.projectName} are waiting.`
            : `On ${keyword.projectName} only: ${network} comments wait, its own posts still go out.`}
        </p>
      </div>
    </div>
  )
}
