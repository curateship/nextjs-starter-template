import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import { Loader2Icon, MailIcon, SkipForwardIcon, Trash2Icon, Undo2Icon } from "lucide-react"

import { BROADCAST_STATUS_LABELS } from "@/components/crm/broadcast-records"
import { CrmListHeader, CrmRowMenu, type RowMenuItem } from "@/components/crm/crm-row"
import { Chip, CrmTable, CrmTableRow, Dot, DOT, MainCell } from "@/components/crm/crm-table"
import { EmptyRecord } from "@/components/crm/record-frame"
import { ListPager, NO_MATCH_LINE, NoMatches, useOpenFirstRow } from "@/components/directory/listings-dashboard/section-parts"
import { DraftRecord, newsletterProgress } from "@/components/newsletters/dashboard/draft-record"
import { newsletterSort, newsletterSortDirection, pageOf, type NewsletterLoaded, type NewsletterSectionProps } from "@/components/newsletters/dashboard/load-section"
import { NewslettersTabs } from "@/components/newsletters/dashboard/newsletters-tabs"
import { WriteDraftDropdown } from "@/components/newsletters/dashboard/write-draft"
import { QuestionDropdown } from "@/components/shared/clicked-dropdown"
import { SelectedMenu, SelectedMenuRow, SelectedMenuSeparator } from "@/components/shared/mass-select"
import { PanelReopenButton } from "@/components/shared/three-panels"
import { ViewMenu } from "@/components/shared/view-menu"
import { Button } from "@/components/ui/button"
import { TableCell, TableRow } from "@/components/ui/table"
import { deleteBroadcasts } from "@/lib/api/email/broadcasts"
import type { NewsletterCounts } from "@/lib/api/newsletters/dashboard"
import { getNewsletterErrorMessage } from "@/lib/api/newsletters/errors"
import { dismissNewsletterJob, loadNewsletterJob, skipNewsletter, type NewsletterJobRow, type NewsletterRow } from "@/lib/api/newsletters/newsletters"
import { formatDate, formatDateTime } from "@/lib/format/format-time"
import { plural } from "@/lib/format/plural"
import { quoteOneLine } from "@/lib/format/quote-text"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useClearSelectionOnListChange } from "@/lib/hooks/use-clear-selection"
import { useLastValue } from "@/lib/hooks/use-last-value"
import { useSelection } from "@/lib/hooks/use-selection"
import { useListSearchNavigate, useListSort, useOpenRecord } from "@/lib/nav/list-search"
import { NEWSLETTER_VIEW_LABELS, NEWSLETTER_VIEWS, type NewsletterSortColumn, type NewsletterView } from "@/lib/newsletters/dashboard-search"

type Data = Extract<NewsletterLoaded, { tab: "newsletters" }>

const EMPTY: Record<NewsletterView, string> = {
  all: "No newsletters yet. Write a draft starts one.",
  drafts: "No draft is waiting.",
  scheduled: "Nothing is waiting to go out.",
  sent: "Nothing has been sent yet.",
  skipped: "No draft was skipped.",
}

const POLL_MS = 2500

/** Reads each job being written until it is done or has failed. `onWritten` hears of the one started here. */
function useDraftJobs(jobs: NewsletterJobRow[], startedId: string | null, onChanged: () => Promise<unknown>, onWritten: (id: string) => void) {
  const latest = React.useRef({ onChanged, onWritten, startedId })
  React.useLayoutEffect(() => {
    latest.current = { onChanged, onWritten, startedId }
  })
  const writing = jobs.flatMap((job) => (job.status === "writing" ? [job.id] : [])).join(" ")
  React.useEffect(() => {
    if (!writing) return
    let gone = false
    let timer: ReturnType<typeof setTimeout>
    const look = async () => {
      const read = await Promise.all(writing.split(" ").map(async (id) => ({ id, job: await loadNewsletterJob(id).catch(() => undefined) })))
      if (gone) return
      const over = read.filter(({ job }) => job !== undefined && job?.status !== "writing")
      if (!over.length) {
        timer = setTimeout(() => void look(), POLL_MS)
        return
      }
      const { onChanged, onWritten, startedId } = latest.current
      const written = over.find(({ id }) => id === startedId)?.job?.broadcastId
      await onChanged()
      if (written) onWritten(written)
    }
    timer = setTimeout(() => void look(), POLL_MS)
    return () => {
      gone = true
      clearTimeout(timer)
    }
  }, [writing])
}

/**
 * The Newsletters tab (task newsletters/01, Parts 4, 27, 28 and 30): every
 * newsletter of the site, with one being written on top. The newest opens on the
 * right by itself.
 */
export function NewslettersSection({
  data,
  search,
  frame,
  myAddress,
  counts,
  startedId,
  onStarted,
  onChanged,
}: NewsletterSectionProps<Data> & {
  counts: NewsletterCounts | undefined
  /** The job Write a draft started here last. */
  startedId: string | null
  onStarted: (job: NewsletterJobRow) => Promise<unknown>
}) {
  const setListSearch = useListSearchNavigate()
  const openRecord = useOpenRecord()
  const navigate = useNavigate()
  const { rows, total, jobs } = data.page
  const q = search.q ?? ""
  const view = search.view ?? "all"
  const openId = search.open
  const { sort, direction } = newsletterSort(search)
  const toggleSort = useListSort<NewsletterSortColumn>({ sort, direction }, newsletterSortDirection)
  const { page, size } = pageOf(search)
  const ids = rows.map((row) => row.id)
  const listKey = `${q}|${view}|${sort}|${direction}|${page}|${size}`
  useOpenFirstRow(ids, openId, listKey)

  const [selecting, setSelecting] = React.useState(false)
  const selection = useSelection()
  useClearSelectionOnListChange(selection.setSelected, listKey)
  const [rightClick, setRightClick] = React.useState<{ id: string; x: number; y: number } | null>(null)
  const [asking, setAsking] = React.useState<NewsletterRow[] | null>(null)
  const asked = useLastValue(asking)
  const [run, busy] = useAsyncAction(getNewsletterErrorMessage)
  // Skip in a row's menu changes what the open draft's own Details say.
  const [reads, setReads] = React.useState(0)

  // The draft written here opens by itself, unless the list was left, another one was opened or something is being typed.
  const wentElsewhere = React.useRef(false)
  React.useEffect(() => {
    wentElsewhere.current = false
    return () => {
      wentElsewhere.current = true
    }
  }, [startedId])
  useDraftJobs(jobs, startedId, onChanged, (id) => {
    if (wentElsewhere.current || search.view || q || document.activeElement?.closest("input, textarea, [contenteditable=true]")) return
    void navigate({ to: "/admin/newsletters", search: { open: id } })
  })

  const drafts = (list: NewsletterRow[]) => list.filter((row) => row.status === "draft")
  const skip = (list: NewsletterRow[], skipped: boolean) =>
    void run(async () => {
      for (const row of list) await skipNewsletter(row.id, skipped)
      selection.clear()
      await onChanged()
      if (list.some((row) => row.id === openId)) setReads((count) => count + 1)
    })
  const remove = async (list: string[]) => {
    await deleteBroadcasts(list)
    selection.clear()
    setAsking(null)
    // The list first: letting go of the open one before it would open the old list's first row.
    await onChanged()
    if (openId && list.includes(openId)) openRecord(undefined)
  }

  const toggleSelect = (tickId?: string) => {
    selection.setSelected(new Set(selecting || !tickId ? [] : [tickId]))
    setSelecting(!selecting)
  }
  const ticked = rows.filter((row) => selection.selected.has(row.id))
  const tickedDrafts = drafts(ticked)
  const toSkip = tickedDrafts.filter((row) => !row.skippedAt)
  const toBringBack = tickedDrafts.filter((row) => row.skippedAt)
  const clicked = rightClick ? rows.find((row) => row.id === rightClick.id) : undefined
  const open = rows.find((row) => row.id === openId)

  const rowActions = (row: NewsletterRow): RowMenuItem[] =>
    row.status !== "draft"
      ? []
      : [
          row.skippedAt
            ? { label: "Bring back", icon: <Undo2Icon className="size-4" />, onSelect: () => skip([row], false) }
            : { label: "Skip this draft", icon: <SkipForwardIcon className="size-4" />, onSelect: () => skip([row], true) },
          { label: "Delete", icon: <Trash2Icon className="size-4" />, destructive: true, onSelect: () => setAsking([row]) },
        ]

  return frame({
    ids,
    showMiddleFor: listKey,
    showRightFor: openId,
    middle: (
      <div className="@container flex h-full min-h-0 flex-col overflow-hidden bg-card">
        <CrmListHeader
          tabs={<NewslettersTabs tab="newsletters" counts={counts} />}
          end={<PanelReopenButton side="right" label="Show the newsletter" />}
          selected={
            selecting && ticked.length ? (
              <SelectedMenu
                count={ticked.length}
                busy={busy}
                onClear={selection.clear}
                pages={{}}
                main={(menu) =>
                  tickedDrafts.length ? (
                    <>
                      {toSkip.length ? (
                        <SelectedMenuRow
                          onClick={() => {
                            menu.close()
                            skip(toSkip, true)
                          }}
                        >
                          <SkipForwardIcon className="size-4" />
                          Skip {toSkip.length} {plural(toSkip.length, "draft", "drafts")}
                        </SelectedMenuRow>
                      ) : null}
                      {toBringBack.length ? (
                        <SelectedMenuRow
                          onClick={() => {
                            menu.close()
                            skip(toBringBack, false)
                          }}
                        >
                          <Undo2Icon className="size-4" />
                          Bring back {toBringBack.length} {plural(toBringBack.length, "draft", "drafts")}
                        </SelectedMenuRow>
                      ) : null}
                      <SelectedMenuSeparator />
                      <SelectedMenuRow
                        className="text-destructive"
                        onClick={() => {
                          menu.close()
                          setAsking(tickedDrafts)
                        }}
                      >
                        <Trash2Icon className="size-4" />
                        Delete {tickedDrafts.length} {plural(tickedDrafts.length, "draft", "drafts")}
                      </SelectedMenuRow>
                    </>
                  ) : (
                    <p className="px-1.5 py-1 text-sm text-muted-foreground">Only drafts can be skipped or deleted.</p>
                  )
                }
              />
            ) : null
          }
          menuLabel="More for newsletters"
          search={{
            name: "newsletters-search",
            label: "Search newsletters by subject",
            placeholder: "Search newsletters",
            value: q,
            onChange: (words) => setListSearch({ q: words.trim() ? words : undefined, page: undefined }),
          }}
          massSelect={{ on: selecting, onToggle: () => toggleSelect() }}
          view={
            <ViewMenu
              label="Which newsletters"
              value={view}
              onValueChange={(next) => setListSearch({ view: next === "all" ? undefined : next, page: undefined })}
              choices={NEWSLETTER_VIEWS.map((value) => ({ value, label: NEWSLETTER_VIEW_LABELS[value], count: counts?.views[value] }))}
            />
          }
          primary={
            <WriteDraftDropdown onStarted={(job) => void onStarted(job)} />
          }
        />
        <CrmTable<NewsletterSortColumn | "status" | "template" | "progress">
          columns={[
            { key: "subject", label: "Subject", column: "main", className: "min-w-40" },
            { key: "status", label: "Status", column: "preview", sortable: false },
            { key: "template", label: "Template", column: "meta", sortable: false, className: "hidden md:hidden @3xl:table-cell" },
            { key: "written", label: "Written", column: "meta", className: "hidden md:hidden @lg:table-cell" },
            { key: "progress", label: "Progress", column: "meta", sortable: false, className: "hidden md:hidden @4xl:table-cell" },
          ]}
          sort={sort}
          direction={direction}
          onSort={(column) => {
            if (column === "subject" || column === "written") toggleSort(column)
          }}
          select={selecting ? { noun: "newsletters", disabled: !ids.length, checked: selection.selectAllState(ids), onToggle: () => selection.toggleVisible(ids) } : null}
          empty={rows.length || jobs.length ? null : q.trim() ? <NoMatches words={q} noun="newsletters" onClear={() => setListSearch({ q: undefined })} /> : EMPTY[view]}
        >
          {jobs.map((job) => (
            <JobRow
              key={job.id}
              job={job}
              columns={selecting ? 7 : 6}
              onDismiss={() =>
                void run(async () => {
                  await dismissNewsletterJob(job.id)
                  await onChanged()
                })
              }
            />
          ))}
          {rows.map((row) => (
            <CrmTableRow
              key={row.id}
              open={row.id === openId}
              label={row.subject}
              tick={{ shown: selecting, ticked: selection.selected.has(row.id), onToggle: () => selection.toggle(row.id) }}
              onOpen={() => {
                wentElsewhere.current = true
                openRecord(row.id)
              }}
              onDelete={row.status === "draft" ? () => setAsking([row]) : undefined}
              onRightClick={(x, y) => setRightClick({ id: row.id, x, y })}
            >
              <MainCell name={row.subject} line={row.testRun ? "Test run" : undefined} lead={<Dot className={row.skippedAt ? DOT.quiet : DOT.broadcast[row.status]} />} />
              <TableCell column="preview">
                <Chip muted={row.skippedAt !== null}>{row.skippedAt ? "Skipped" : BROADCAST_STATUS_LABELS[row.status]}</Chip>
              </TableCell>
              <TableCell column="mutedMeta" className="hidden max-w-44 truncate md:hidden @3xl:table-cell">
                {row.templateName || "Deleted"}
              </TableCell>
              <TableCell column="mutedMeta" className="hidden md:hidden @lg:table-cell">
                {formatDate(row.writtenAt)}
              </TableCell>
              <TableCell column="mutedMeta" className="hidden md:hidden @4xl:table-cell">
                <span className="block max-w-56 truncate">{newsletterProgress(row)}</span>
              </TableCell>
            </CrmTableRow>
          ))}
        </CrmTable>
        <ListPager page={page} pageSize={size} total={total} />
        {rightClick && clicked ? (
          <CrmRowMenu
            key={`${rightClick.id}-${rightClick.x}-${rightClick.y}`}
            at={rightClick}
            massSelect={{ on: selecting, onToggle: () => toggleSelect(clicked.id) }}
            items={rowActions(clicked)}
            onClose={() => setRightClick(null)}
          />
        ) : null}
      </div>
    ),
    right: {
      label: "Newsletter",
      showLabel: "Show the newsletter",
      content: openId ? (
        <DraftRecord
          // Skipped from the list or sent by the clock, it is read again. Its own changes never do that.
          key={`${openId}-${reads}`}
          draftId={openId}
          at={search.at}
          myAddress={myAddress}
          onListChanged={() => void onChanged()}
          onDeleted={async () => {
            await onChanged()
            openRecord(undefined)
          }}
        />
      ) : (
        <EmptyRecord
          hideLabel="Hide the newsletter"
          title="Newsletter"
          icon={<MailIcon aria-hidden />}
          line={open || rows.length ? "Click a newsletter to see it here." : q.trim() ? NO_MATCH_LINE : "Write a draft to see it here."}
        />
      ),
    },
    windows: (
      <QuestionDropdown
        open={asking !== null}
        onOpenChange={(next) => {
          if (!next) setAsking(null)
        }}
        title={asked?.length === 1 ? (asked[0].subject ? `Delete ${quoteOneLine(asked[0].subject)}?` : "Delete this draft?") : `Delete ${asked?.length ?? 0} drafts?`}
        description={`${asked?.length === 1 ? "It goes" : "They go"} for good, with every change made in ${asked?.length === 1 ? "it. The places in it" : "them. The places in them"} stay on the site.`}
        confirmLabel="Delete"
        destructive
        loading={busy}
        onConfirm={() => {
          if (asking) void run(() => remove(asking.map((row) => row.id)))
        }}
      />
    ),
  })
}

/** One being written, or one that couldn't be, with why (Part 27). Neither opens. */
function JobRow({ job, columns, onDismiss }: { job: NewsletterJobRow; columns: number; onDismiss: () => void }) {
  const failed = job.status === "failed"
  return (
    <TableRow>
      <TableCell colSpan={columns} className="px-4">
        <span className="flex min-w-0 items-center gap-2" role="status">
          {failed ? <Dot className="bg-red-500" /> : <Loader2Icon aria-hidden className="size-4 shrink-0 animate-spin text-muted-foreground" />}
          <span className="grid min-w-0 flex-1 leading-tight">
            <span className="font-medium">{failed ? "A draft could not be written" : "Writing…"}</span>
            <span className="text-xs text-muted-foreground">{failed ? job.error : `Started ${formatDateTime(job.createdAt)}. It shows here when it is ready.`}</span>
          </span>
          {failed ? (
            <Button type="button" variant="outline" size="sm" onClick={onDismiss}>
              Dismiss
            </Button>
          ) : null}
        </span>
      </TableCell>
    </TableRow>
  )
}
