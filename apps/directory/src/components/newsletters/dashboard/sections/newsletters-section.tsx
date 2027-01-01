import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import { Loader2Icon, MailIcon, SkipForwardIcon, Undo2Icon } from "lucide-react"

import { BROADCAST_STATUS_LABELS } from "@/components/crm/broadcast-records"
import { Chip, CrmWideRow, Dot, DOT } from "@/components/crm/crm-table"
import { EmptyRecord } from "@/components/crm/record-frame"
import { deleteBulk } from "@/components/directory/record-bulk"
import { DraftRecord, newsletterProgress } from "@/components/newsletters/dashboard/draft-record"
import { newsletterSort, newsletterSortDirection, pageOf, type NewsletterLoaded, type NewsletterSectionProps } from "@/components/newsletters/dashboard/load-section"
import { WriteDraftDropdown } from "@/components/newsletters/dashboard/write-draft"
import { FilterChoice } from "@/components/shared/filter-choice"
import { FilterPopover } from "@/components/shared/filter-popover"
import type { RecordAction } from "@/components/shared/record-footer"
import { NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import { ListTabs } from "@/components/shared/three-panel/list-tabs"
import { deleteAction, useRecordWork } from "@/components/shared/three-panel/record-actions"
import { RecordsList, useRecordsList } from "@/components/shared/three-panel/records-list"
import { Button } from "@/components/ui/button"
import { deleteBroadcasts } from "@/lib/api/email/broadcasts"
import { getNewsletterErrorMessage } from "@/lib/api/newsletters/errors"
import { dismissNewsletterJob, loadNewsletterJob, skipNewsletter, type NewsletterJobRow, type NewsletterRow } from "@/lib/api/newsletters/newsletters"
import { changeOneAtATime } from "@/lib/bulk-change"
import { formatDate, formatDateTime } from "@/lib/format/format-time"
import { quoteOneLine } from "@/lib/format/quote-text"
import { useListSearchNavigate, useListSort } from "@/lib/nav/list-search"
import { NEWSLETTER_VIEW_LABELS, NEWSLETTER_VIEWS, type NewsletterSortColumn, type NewsletterView } from "@/lib/newsletters/dashboard-search"

type Data = Extract<NewsletterLoaded, { tab: "newsletters" }>

const NOUN = { one: "newsletter", many: "newsletters" }
const EMPTY: Record<NewsletterView, string> = {
  all: "No newsletters yet. Write a draft starts one.",
  drafts: "No draft is waiting.",
  scheduled: "Nothing is waiting to go out.",
  sent: "Nothing has been sent yet.",
  skipped: "No draft was skipped.",
}
const STATUSES = NEWSLETTER_VIEWS.flatMap((view) => (view === "all" ? [] : [{ value: view, label: NEWSLETTER_VIEW_LABELS[view] }]))

/** All of them or none: one that is no longer a draft stops the others. */
async function removeDrafts(ids: string[]) {
  await deleteBroadcasts(ids)
  return { done: ids, kept: [] }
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
 * newsletter of the site, with one being written on top. Only a draft can be
 * skipped or deleted, so only drafts can be ticked.
 */
export function NewslettersSection({
  data,
  search,
  frame,
  myAddress,
  startedId,
  onStarted,
  onChanged,
}: NewsletterSectionProps<Data> & {
  /** The job Write a draft started here last. */
  startedId: string | null
  onStarted: (job: NewsletterJobRow) => Promise<unknown>
}) {
  const setListSearch = useListSearchNavigate()
  const navigate = useNavigate()
  const { rows, total, jobs } = data.page
  const q = search.q ?? ""
  const { view, open: openId } = search
  const { sort, direction } = newsletterSort(search)
  const toggleSort = useListSort<NewsletterSortColumn>({ sort, direction }, newsletterSortDirection)
  const { page, size } = pageOf(search)
  const filterKey = `${q}|${view}`
  const work = useRecordWork({ describeError: getNewsletterErrorMessage, refresh: onChanged })
  const list = useRecordsList({
    noun: NOUN,
    rows: rows.map((row) => ({ id: row.id, name: row.subject || "A draft with no subject" })),
    tickable: rows.filter((row) => row.status === "draft").map((row) => row.id),
    openId,
    filterKey,
    listKey: [filterKey, sort, direction, page, size].join("|"),
    work,
    describeError: getNewsletterErrorMessage,
  })
  const { ticked } = list

  // The draft written here opens by itself, unless the list was left, another one was opened or something is being typed.
  const wentElsewhere = React.useRef(false)
  React.useEffect(() => {
    wentElsewhere.current = false
    return () => {
      wentElsewhere.current = true
    }
  }, [startedId])
  useDraftJobs(jobs, startedId, onChanged, (id) => {
    if (wentElsewhere.current || view || q || document.activeElement?.closest("input, textarea, [contenteditable=true]")) return
    void navigate({ to: "/admin/newsletters", search: { open: id } })
  })

  const skipTicked = (skipped: boolean): RecordAction => ({
    tick: skipped ? "skip" : "bring-back",
    label: skipped ? "Skip" : "Bring back",
    icon: skipped ? SkipForwardIcon : Undo2Icon,
    act: () => list.change(() => changeOneAtATime(ticked, (id) => skipNewsletter(id, skipped), getNewsletterErrorMessage)),
  })

  const actionsOf = ({ id, status, skippedAt, subject }: NewsletterRow): RecordAction[] =>
    status !== "draft"
      ? []
      : [
          {
            tick: "skip",
            label: skippedAt ? "Bring back" : "Skip this draft",
            icon: skippedAt ? Undo2Icon : SkipForwardIcon,
            act: () => work.act(id, () => skipNewsletter(id, !skippedAt)),
          },
          deleteAction({
            title: subject ? `Delete ${quoteOneLine(subject)}?` : "Delete this draft?",
            description: "It goes for good, with every change made in it. The places in it stay on the site.",
            describeError: getNewsletterErrorMessage,
            work: () => list.deleteMany(() => removeDrafts([id])),
          }),
        ]

  const dismiss = (id: string) =>
    void work.run(async () => {
      await dismissNewsletterJob(id)
      await onChanged()
    })

  const middle = (
    <RecordsList<NewsletterRow, NewsletterSortColumn | "status" | "template" | "progress">
      name="newsletters"
      list={{
        ...list,
        open: (id) => {
          wentElsewhere.current = true
          list.open(id)
        },
      }}
      rows={rows}
      tabs={<ListTabs value="newsletters" />}
      search={{ value: q, label: "Search newsletters by subject" }}
      filter={
        <FilterPopover contentClassName="w-60" count={view ? 1 : 0} onClear={() => setListSearch({ view: undefined, page: undefined })} save={null}>
          <FilterChoice
            id="newsletters-status"
            label="Status"
            value={view}
            all="All statuses"
            options={STATUSES}
            onPick={(next) => setListSearch({ view: next, page: undefined })}
          />
        </FilterPopover>
      }
      primary={<WriteDraftDropdown onStarted={(job) => void onStarted(job)} />}
      above={jobs.length ? jobs.map((job) => <JobRow key={job.id} job={job} onDismiss={() => dismiss(job.id)} />) : undefined}
      main={{
        key: "subject",
        label: "Subject",
        cell: (row) => ({
          name: row.subject,
          line: row.testRun ? "Test run" : undefined,
          lead: <Dot className={row.skippedAt ? DOT.quiet : DOT.broadcast[row.status]} />,
        }),
      }}
      columns={[
        {
          key: "status",
          label: "Status",
          sortable: false,
          cell: (row) => <Chip muted={row.skippedAt !== null}>{row.skippedAt ? "Skipped" : BROADCAST_STATUS_LABELS[row.status]}</Chip>,
        },
        {
          key: "template",
          label: "Template",
          sortable: false,
          className: "hidden md:hidden @3xl:table-cell",
          cellClassName: "max-w-44 truncate",
          cell: (row) => row.templateName || "Deleted",
        },
        { key: "written", label: "Written", className: "hidden md:hidden @lg:table-cell", cell: (row) => formatDate(row.writtenAt) },
        {
          key: "progress",
          label: "Progress",
          sortable: false,
          className: "hidden md:hidden @4xl:table-cell",
          cell: (row) => <span className="block max-w-56 truncate">{newsletterProgress(row)}</span>,
        },
      ]}
      sort={sort}
      direction={direction}
      onSort={(column) => {
        if (column === "subject" || column === "written") toggleSort(column)
      }}
      actions={actionsOf}
      bulk={{
        actions: [
          skipTicked(true),
          skipTicked(false),
          deleteBulk(list, "They go for good, with every change made in them. The places in them stay on the site.", () => removeDrafts(ticked)),
        ],
      }}
      empty={q.trim() ? <NoMatches words={q} noun="newsletters" onClear={() => setListSearch({ q: undefined })} /> : EMPTY[view ?? "all"]}
      pager={{ page, pageSize: size, total }}
    />
  )

  return frame({
    ids: list.ids,
    showMiddleFor: list.listKey,
    showRightFor: list.showRightFor,
    middle,
    right: {
      label: "Newsletter",
      showLabel: "Show the newsletter",
      content: openId ? (
        <DraftRecord
          // Skipped from the list, it is read again. Its own changes never do that.
          key={`${openId}-${work.version}`}
          draftId={openId}
          at={search.at}
          myAddress={myAddress}
          openForm={work.openForm}
          onListChanged={() => void onChanged()}
          onDeleted={list.answered}
        />
      ) : (
        <EmptyRecord
          hideLabel="Hide the newsletter"
          title="Newsletter"
          icon={<MailIcon aria-hidden />}
          line={q.trim() ? NO_MATCH_LINE : "Write a draft to see it here."}
        />
      ),
    },
  })
}

/** One being written, or one that couldn't be, with why (Part 27). Neither opens. */
function JobRow({ job, onDismiss }: { job: NewsletterJobRow; onDismiss: () => void }) {
  const failed = job.status === "failed"
  return (
    <CrmWideRow>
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
    </CrmWideRow>
  )
}
