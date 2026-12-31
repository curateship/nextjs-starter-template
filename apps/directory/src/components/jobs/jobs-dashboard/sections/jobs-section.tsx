import * as React from "react"
import { BriefcaseBusinessIcon, CircleXIcon, CopyIcon, ShapesIcon, Trash2Icon } from "lucide-react"

import { FilterRow } from "@/components/admin-dashboard/list-parts"
import { CrmListHeader, CrmRowMenu, type RowMenuItem } from "@/components/crm/crm-row"
import { CrmTable, CrmTableRow, MainCell } from "@/components/crm/crm-table"
import { EmptyRecord } from "@/components/crm/record-frame"
import { ListingTypeChip } from "@/components/directory/listing-type-chip"
import { ListingThumbnail } from "@/components/directory/listings-dashboard/listing-thumbnail"
import { WaitedChip } from "@/components/directory/listings-dashboard/queue-parts"
import {
  ListPager,
  NO_MATCH_LINE,
  NoMatches,
  useOpenFirstRow,
} from "@/components/directory/listings-dashboard/section-parts"
import { closeJobsWords, JobRecord } from "@/components/jobs/jobs-dashboard/job-record"
import type { JobsLoaded, JobsSectionProps } from "@/components/jobs/jobs-dashboard/load-section"
import { NewJobDropdown } from "@/components/jobs/jobs-dashboard/new-job-dropdown"
import { NewsletterMenuRow, useNewsletterPicks } from "@/components/newsletters/newsletter-picks"
import { DashboardTabs } from "@/components/shared/dashboard-tabs"
import { FilterPopover } from "@/components/shared/filter-popover"
import { SelectedMenu, SelectedMenuRow, SelectedMenuSeparator } from "@/components/shared/mass-select"
import { PanelReopenButton } from "@/components/shared/three-panels"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { TableCell } from "@/components/ui/table"
import {
  closeJobsNow,
  copyJob,
  getJobErrorMessage,
  loadJobDeleteImpact,
  removeJobs,
  saveJobsKind,
  type SiteJob,
} from "@/lib/api/jobs/jobs"
import { describeBulkRefusals, type BulkChange } from "@/lib/bulk-change"
import { NO_KIND } from "@/lib/directory/listing-types"
import { formatDate } from "@/lib/format/format-time"
import { plural } from "@/lib/format/plural"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useClearSelectionOnListChange } from "@/lib/hooks/use-clear-selection"
import { useSelection } from "@/lib/hooks/use-selection"
import { useLastValue } from "@/lib/hooks/use-last-value"
import { payText } from "@/lib/jobs/job-fields"
import {
  JOB_TAB_DATE_LABELS,
  JOB_TAB_LABELS,
  JOB_TABS,
  jobSortDirection,
  type JobSortColumn,
  type JobTab,
} from "@/lib/jobs/job-sort"
import { useListSearchNavigate, useListSort, useOpenRecord } from "@/lib/nav/list-search"
import { showErrorToast } from "@/lib/toast/error-toast"

type Data = Extract<JobsLoaded, { section: "jobs" }>

type Asked =
  | {
      what: "delete"
      ids: string[]
      /** The one job's title, for the window's question. Null for several. */
      title: string | null
      impact: Awaited<ReturnType<typeof loadJobDeleteImpact>>
    }
  | { what: "close"; ids: string[] }

const ANY_KIND = "any"

/**
 * The Jobs row (task jobs/01, Part 1): the site's jobs behind Open, Waiting,
 * Closed and Draft tabs, each with its count, searched, sorted and paged on
 * the server. Waiting also lists the changes owners sent to live jobs.
 *
 * - **Header:** the tabs, the "N selected" menu (Set a kind, Close, Delete),
 *   the search box, Select, Filter (one kind) and New job. What waits can only
 *   be deleted together: approving stays one at a time.
 * - **Rows:** Duplicate and the bin; a right-click menu of Mass select,
 *   Duplicate and Delete.
 * - **Right:** the open job, which saves itself (`job-record.tsx`).
 */
export function JobsSection({ data, search, frame, onChanged }: JobsSectionProps<Data>) {
  const setListSearch = useListSearchNavigate()
  const setOpen = useOpenRecord()
  const { page, kinds } = data
  const q = search.q ?? ""
  const tab: JobTab = search.tab ?? "open"
  const sort = search.sort ?? "date"
  const startsWith = (column: JobSortColumn) => jobSortDirection(column, tab)
  const direction = search.direction ?? startsWith(sort)
  const toggleSort = useListSort<JobSortColumn>({ sort, direction }, startsWith)

  const [massSelect, setMassSelect] = React.useState(false)
  const selection = useSelection()
  const [rightClick, setRightClick] = React.useState<{ id: string; x: number; y: number } | null>(null)
  const newsletters = useNewsletterPicks("jobs")
  const [asked, setAsked] = React.useState<Asked | null>(null)
  // Held through the window's closing fade, so its words stay.
  const lastAsked = useLastValue(asked)
  const [run, busy] = useAsyncAction(getJobErrorMessage)
  const [pressedId, setPressedId] = React.useState<string>()
  /** Bumped when something other than its own fields changed the open job, so it is read again. */
  const [recordRead, setRecordRead] = React.useState(0)

  const listKey = `${q}|${tab}|${search.kind ?? ""}|${sort}|${direction}|${page.page}|${page.pageSize}`
  useClearSelectionOnListChange(selection.setSelected, listKey)
  const rows = page.jobs
  const ids = rows.map((job) => job.id)
  const openId = search.open
  useOpenFirstRow(ids, openId, listKey)
  const openRow = rows.find((job) => job.id === openId) ?? null
  const ticked = [...selection.selected]

  /** One change to the ticked jobs, the refused ones named and left ticked. */
  const changeMany = (list: string[], send: () => Promise<BulkChange>) =>
    run(async () => {
      const { done, same, kept } = await send()
      setAsked(null)
      await onChanged()
      if (openId && list.includes(openId)) setRecordRead((count) => count + 1)
      selection.setSelected(new Set(kept.map((each) => each.id)))
      const refusals = describeBulkRefusals(kept, (id) => rows.find((job) => job.id === id)?.title ?? "One job")
      if (!done.length && !same.length) throw new Error(refusals || "Nothing changed. The list has been read again.")
      if (refusals) showErrorToast(refusals)
    })

  const duplicate = (id: string) =>
    void run(async () => {
      const made = await copyJob(id)
      await onChanged()
      setListSearch({ tab: "draft", open: made.id, page: undefined })
    })

  const askToDelete = (list: string[]) => {
    const title = list.length === 1 ? (rows.find((job) => job.id === list[0])?.title ?? null) : null
    void run(async () => setAsked({ what: "delete", ids: list, title, impact: await loadJobDeleteImpact(list) }))
  }

  const actionsFor = (job: SiteJob): RowMenuItem[] => [
    ...(job.status === "waiting"
      ? []
      : [{ label: "Duplicate", icon: <CopyIcon className="size-4" />, onSelect: () => duplicate(job.id) }]),
    { label: "Delete", icon: <Trash2Icon className="size-4" />, destructive: true, onSelect: () => askToDelete([job.id]) },
  ]

  const toggleMassSelect = (tickId?: string) => {
    if (massSelect) {
      selection.clear()
      setMassSelect(false)
      return
    }
    setMassSelect(true)
    if (tickId) selection.setSelected(new Set([tickId]))
  }

  const rightClicked = rightClick ? rows.find((job) => job.id === rightClick.id) : undefined
  const anyJobs = JOB_TABS.some((each) => page.tabCounts[each] > 0)
  const narrowed = Boolean(q.trim() || search.kind)

  const middle = (
    <div className="@container flex h-full min-h-0 flex-col overflow-hidden bg-card">
      <CrmListHeader
        tabs={
          <>
            <PanelReopenButton side="left" label="Show the page" />
            <DashboardTabs
              value={tab}
              onValueChange={(value) =>
                setListSearch({
                  tab: value === "open" ? undefined : value,
                  sort: undefined,
                  direction: undefined,
                  page: undefined,
                })
              }
              tabs={JOB_TABS.map((each) => ({ value: each, label: JOB_TAB_LABELS[each], count: page.tabCounts[each] }))}
            />
          </>
        }
        end={<PanelReopenButton side="right" label="Show the job" />}
        selected={
          massSelect && ticked.length ? (
            <SelectedMenu
              count={ticked.length}
              busy={busy}
              onClear={selection.clear}
              main={(menu) => (
                <>
                  {tab === "waiting" ? null : (
                    <>
                      <SelectedMenuRow page="kind" onClick={() => menu.step("kind")}>
                        <ShapesIcon className="size-4" />
                        Set a kind
                      </SelectedMenuRow>
                      {tab === "open" ? (
                        <SelectedMenuRow
                          onClick={() => {
                            menu.close()
                            setAsked({ what: "close", ids: ticked })
                          }}
                        >
                          <CircleXIcon className="size-4" />
                          Close
                        </SelectedMenuRow>
                      ) : null}
                      <NewsletterMenuRow menu={menu} />
                      <SelectedMenuSeparator />
                    </>
                  )}
                  <SelectedMenuRow
                    className="text-destructive"
                    onClick={() => {
                      menu.close()
                      askToDelete(ticked)
                    }}
                  >
                    <Trash2Icon className="size-4" />
                    Delete
                  </SelectedMenuRow>
                </>
              )}
              pages={{
                newsletters: newsletters.page(ticked),
                kind: {
                  title: "Set a kind",
                  content: (menu) =>
                    [...kinds, null].map((kind) => (
                      <SelectedMenuRow
                        key={kind?.id ?? "none"}
                        onClick={() => {
                          menu.close()
                          void changeMany(ticked, () => saveJobsKind(ticked, kind?.id ?? null))
                        }}
                      >
                        {kind ? <ListingTypeChip type={kind} /> : NO_KIND}
                      </SelectedMenuRow>
                    )),
                },
              }}
            />
          ) : null
        }
        menuLabel="More for jobs"
        search={{
          name: "job-search",
          label: "Search jobs by title or place",
          placeholder: "Search jobs",
          value: q,
          onChange: (text) => setListSearch({ q: text.trim() ? text : undefined, page: undefined }),
        }}
        massSelect={{ on: massSelect, onToggle: () => toggleMassSelect() }}
        filter={
          <FilterPopover
            contentClassName="w-60"
            count={search.kind ? 1 : 0}
            onClear={() => setListSearch({ kind: undefined, page: undefined })}
            save={null}
          >
            <FilterRow id="jobs-kind" label="Kind">
              <Select
                value={search.kind ?? ANY_KIND}
                onValueChange={(value) => setListSearch({ kind: value === ANY_KIND ? undefined : value, page: undefined })}
              >
                <SelectTrigger id="jobs-kind" className="h-8 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ANY_KIND}>Any kind</SelectItem>
                  {kinds.map((kind) => (
                    <SelectItem key={kind.id} value={kind.id}>
                      {kind.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FilterRow>
          </FilterPopover>
        }
        primary={<NewJobDropdown />}
      />
      <CrmTable<JobSortColumn>
        columns={[
          { key: "title", label: "Job", column: "main", className: "min-w-40" },
          { key: "kind", label: "Kind", column: "meta", className: "hidden md:hidden @xl:table-cell" },
          { key: "pay", label: "Pay", column: "meta", className: "hidden md:hidden @2xl:table-cell" },
          { key: "applications", label: "Applications", column: "meta", className: "hidden md:hidden @4xl:table-cell" },
          { key: "date", label: JOB_TAB_DATE_LABELS[tab], column: "meta", className: "hidden md:hidden @lg:table-cell" },
        ]}
        sort={sort}
        direction={direction}
        onSort={toggleSort}
        select={
          massSelect
            ? {
                noun: "jobs",
                disabled: ids.length === 0,
                checked: selection.selectAllState(ids),
                onToggle: () => selection.toggleVisible(ids),
              }
            : null
        }
        empty={
          rows.length > 0 ? null : narrowed ? (
            <NoMatches words={q} noun="jobs" onClear={() => setListSearch({ q: undefined, kind: undefined, page: undefined })} />
          ) : tab === "waiting" ? (
            "Nothing is waiting. Jobs and changes that owners send land here."
          ) : anyJobs ? (
            `No ${JOB_TAB_LABELS[tab].toLowerCase()} jobs.`
          ) : (
            "No jobs yet. Make the first one with New job."
          )
        }
      >
        {rows.map((job) => (
          <CrmTableRow
            key={job.id}
            open={job.id === openId}
            label={job.title}
            tick={{ shown: massSelect, ticked: selection.selected.has(job.id), onToggle: () => selection.toggle(job.id) }}
            onOpen={() => {
              setPressedId(job.id)
              setOpen(job.id)
            }}
            buttons={
              job.status === "waiting"
                ? []
                : [{ label: `Duplicate ${job.title}`, icon: <CopyIcon className="size-4" />, onPress: () => duplicate(job.id) }]
            }
            onDelete={() => askToDelete([job.id])}
            onRightClick={(x, y) => setRightClick({ id: job.id, x, y })}
          >
            <MainCell
              lead={<ListingThumbnail url={job.place.image} />}
              name={job.title}
              line={[job.changesJobId ? "Change to a live job" : "", job.place.name || "No employer yet"].filter(Boolean).join(" · ")}
            />
            <TableCell column="mutedMeta" className="hidden md:hidden @xl:table-cell">
              {job.kind ? <ListingTypeChip type={job.kind} /> : NO_KIND}
            </TableCell>
            <TableCell column="mutedMeta" className="hidden md:hidden @2xl:table-cell">
              {payText(job, { tips: false }) || "None"}
            </TableCell>
            <TableCell column="mutedMeta" className="hidden tabular-nums md:hidden @4xl:table-cell">
              {/* A job with a link takes its applications on the employer's site, as its record says. */}
              {job.applyBy === "link" && !job.applications ? "Their site" : job.applications.toLocaleString()}
            </TableCell>
            <TableCell column="mutedMeta" className="hidden md:hidden @lg:table-cell">
              <JobDate job={job} tab={tab} />
            </TableCell>
          </CrmTableRow>
        ))}
      </CrmTable>
      <ListPager page={page.page} pageSize={page.pageSize} total={page.total} />
      {rightClick && rightClicked ? (
        <CrmRowMenu
          key={`${rightClick.id}-${rightClick.x}-${rightClick.y}`}
          at={rightClick}
          massSelect={{ on: massSelect, onToggle: () => toggleMassSelect(!massSelect ? rightClick.id : undefined) }}
          items={[...actionsFor(rightClicked), ...(tab === "waiting" ? [] : newsletters.items(rightClicked.id))]}
          onClose={() => setRightClick(null)}
        />
      ) : null}
    </div>
  )

  const words = lastAsked ? askedWords(lastAsked) : null

  return frame({
    ids,
    showMiddleFor: listKey,
    showRightFor: pressedId && pressedId === openId ? pressedId : undefined,
    middle,
    right: {
      label: "Job",
      showLabel: "Show the job",
      content: openId ? (
        <JobRecord
          key={`${openId}:${recordRead}`}
          jobId={openId}
          title={openRow?.title ?? "Job"}
          kinds={kinds}
          actions={{
            busy,
            duplicate: () => duplicate(openId),
            remove: () => askToDelete([openId]),
            moved: async (to) => {
              if (to) setListSearch({ tab: to.tab, open: to.open, sort: undefined, direction: undefined, page: undefined })
              await onChanged()
              // A rejected job is in no list, so the first row opens once the list is read, as after a delete.
              if (!to) setOpen(undefined)
              setRecordRead((count) => count + 1)
            },
          }}
          onSaved={() => void onChanged()}
        />
      ) : (
        <EmptyRecord
          title="Job"
          icon={<BriefcaseBusinessIcon aria-hidden />}
          line={
            narrowed
              ? NO_MATCH_LINE
              : anyJobs
                ? "Click a job to see it here."
                : "Make a job with New job to see it here."
          }
          hideLabel="Hide the job"
        />
      ),
    },
    windows: (
      <ConfirmDialog
        open={asked !== null}
        onOpenChange={(open) => {
          if (!open) setAsked(null)
        }}
        title={words?.title ?? ""}
        description={words?.description}
        confirmLabel={words?.confirm ?? "Delete"}
        destructive={lastAsked?.what === "delete"}
        loading={busy}
        onConfirm={() => {
          if (!asked) return
          const list = asked.ids
          if (asked.what === "close") {
            void changeMany(list, () => closeJobsNow(list))
            return
          }
          void run(async () => {
            const { done, kept } = await removeJobs(list)
            setAsked(null)
            // The list is read again first: moving to another record at the same
            // moment would call that reading off and leave the deleted job there.
            await onChanged()
            // The open job gone, the first row opens in its place.
            if (openId && done.includes(openId)) setOpen(undefined)
            selection.setSelected(new Set(kept))
            if (!done.length) throw new Error("No jobs were deleted. They may already be gone, and the list has been read again.")
          })
        }}
      />
    ),
  })
}

/** The last column: when it closes, how long it has waited, when it closed, or when it was last saved. */
function JobDate({ job, tab }: { job: SiteJob; tab: JobTab }) {
  if (tab === "waiting") return <WaitedChip since={job.submittedAt ?? job.createdAt} />
  const at = tab === "open" ? job.closesAt : tab === "closed" ? job.closedAt : job.updatedAt
  return at ? formatDate(at) : "None"
}

/** What goes with the ticked jobs, said before anything does. */
function askedWords(asked: Asked): { title: string; description: string; confirm: string } {
  const count = asked.ids.length
  if (asked.what === "close") {
    return {
      title: count === 1 ? "Close this job?" : `Close ${count} jobs?`,
      description: closeJobsWords(count),
      confirm: count === 1 ? "Close job" : `Close ${count} jobs`,
    }
  }
  const { jobs, changes, applications } = asked.impact
  if (!jobs) {
    return {
      title: count === 1 ? "Delete this change?" : `Delete ${count} changes?`,
      description: `The live ${count === 1 ? "job stays as it was" : "jobs stay as they were"}. The owner is not told.`,
      confirm: count === 1 ? "Delete change" : `Delete ${count} changes`,
    }
  }
  const what = [`${jobs} ${plural(jobs, "job")}`, changes ? `${changes} ${plural(changes, "change")}` : ""].filter(Boolean).join(" and ")
  const people = applications
    ? `${applications.toLocaleString()} ${plural(applications, "application goes", "applications go")} with ${count === 1 ? "it" : "them"}, résumés included. `
    : ""
  return {
    title: count === 1 ? (asked.title ? `Delete ${asked.title}?` : "Delete this job?") : `Delete ${what}?`,
    description: `${people}This can't be undone.`,
    confirm: count === 1 ? "Delete job" : `Delete ${what}`,
  }
}
