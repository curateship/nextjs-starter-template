import * as React from "react"
import { BriefcaseBusinessIcon, CircleXIcon, RefreshCwIcon, ShapesIcon } from "lucide-react"

import { EmptyRecord } from "@/components/crm/record-frame"
import { ViewsFilter, viewsHeading } from "@/components/directory/listings-dashboard/views-filter"
import { ListingTypeChip } from "@/components/directory/listing-type-chip"
import { RowThumbnail } from "@/components/directory/row-thumbnail"
import { deleteBulk } from "@/components/directory/record-bulk"
import { type ActionJob, closeJobsWords, JobRecord } from "@/components/jobs/jobs-dashboard/job-record"
import type { JobsLoaded, JobsSectionProps } from "@/components/jobs/jobs-dashboard/load-section"
import { NewJobDropdown } from "@/components/jobs/jobs-dashboard/new-job-dropdown"
import { useNewsletterPicks } from "@/components/newsletters/newsletter-picks"
import { ActionQuestion } from "@/components/shared/action-question"
import { DashboardTabs } from "@/components/shared/dashboard-tabs"
import { FilterChoice } from "@/components/shared/filter-choice"
import { FilterPopover } from "@/components/shared/filter-popover"
import type { ActionView, RecordAction } from "@/components/shared/record-footer"
import { ChoiceCell, NoneCell } from "@/components/shared/table-cells"
import { makeRecordCache, NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import {
  changeOne,
  deleteAction,
  duplicateAction,
  pageAction,
  publishAction,
  useRecordWork,
} from "@/components/shared/three-panel/record-actions"
import { type BulkPick, BulkPickRows, RecordsList, useRecordsList } from "@/components/shared/three-panel/records-list"
import { useKeptNotes } from "@/components/shared/three-panel/request-answer"
import { WaitingLabel } from "@/components/shared/three-panel/requests-list"
import {
  closeJobsNow,
  copyJob,
  getJobErrorMessage,
  type JobListRow,
  loadJob,
  loadJobDeleteImpact,
  publishDraftJob,
  removeJobs,
  saveJobsKind,
  type SiteJob,
} from "@/lib/api/jobs/jobs"
import type { JobKind } from "@/lib/api/jobs/kinds"
import { NO_KIND } from "@/lib/directory/listing-types"
import { formatDate } from "@/lib/format/format-time"
import { plural } from "@/lib/format/plural"
import { payText } from "@/lib/jobs/job-fields"
import { JOB_SORT_COLUMNS, JOB_TAB_DATE_LABELS, JOB_TAB_LABELS, JOB_TABS, type JobSortColumn, jobSortDirection, type JobTab } from "@/lib/jobs/job-sort"
import type { JobsSearch } from "@/lib/jobs/jobs-dashboard-search"
import { readOneOf, useListSearchNavigate, useListSort } from "@/lib/nav/list-search"

type Data = Extract<JobsLoaded, { section: "jobs" }>

const NOUN = { one: "job", many: "jobs" }

/** One read per job, shared by a hover and the open, and dropped when the row is left. */
const jobCache = makeRecordCache((id: string) => loadJob(id))

/** What Clear empties: the filters, and never the tab or the sort. */
const NO_FILTERS = { kind: undefined, days: undefined, page: undefined } satisfies JobsSearch

/** What waits is for the admin to answer, or for the owner to pay. Only the first is counted. */
const NEEDS_GROUPS = [
  { key: "you", label: "Waiting for you", has: (job: SiteJob) => job.status === "waiting" },
  { key: "owner", label: "Waiting for the owner", has: () => true },
]

/**
 * The Jobs row (task jobs/01, Part 1): the site's jobs behind Open, Needs you,
 * Closed and Draft tabs, each with its count, searched, sorted and paged on
 * the server. Needs you also lists the changes owners sent to live jobs, and
 * under them the jobs an owner has still to pay for.
 *
 * - **Select** sets a type, closes and deletes. What waits can only be deleted
 *   together: approving stays one at a time.
 * - **Right:** the open job, which saves itself (`job-record.tsx`).
 */
export function JobsSection({ data, search, frame, onChanged }: JobsSectionProps<Data>) {
  const setListSearch = useListSearchNavigate()
  const { page, kinds } = data
  const { jobs, tabCounts } = page
  const q = search.q ?? ""
  const tab: JobTab = search.tab ?? "open"
  const sort = readOneOf(search.sort, JOB_SORT_COLUMNS) ?? "date"
  const startsWith = (column: JobSortColumn) => jobSortDirection(column, tab)
  const direction = search.direction ?? startsWith(sort)
  const toggleSort = useListSort<JobSortColumn>({ sort, direction }, startsWith)

  const openId = search.open
  const filterKey = [tab, q, search.kind].join("|")
  const work = useRecordWork({
    describeError: getJobErrorMessage,
    refresh: () => {
      jobCache.forget()
      return onChanged()
    },
  })
  const list = useRecordsList({
    noun: NOUN,
    rows: jobs.map(({ id, title }) => ({ id, name: title })),
    openId,
    filterKey,
    listKey: [filterKey, sort, direction, page.page, page.pageSize].join("|"),
    work,
    describeError: getJobErrorMessage,
  })
  const { ticked, these } = list
  const newsletters = useNewsletterPicks("jobs")
  const notes = useKeptNotes()
  React.useEffect(() => () => jobCache.forget(), [])

  const copy = (id: string) =>
    void work.run(async () => {
      const made = await work.many([id], () => copyJob(id))
      await work.refresh()
      setListSearch({ tab: "draft", open: made.id, sort: undefined, direction: undefined, page: undefined })
    })

  const actionsOf = ({ id, title, slug, status, changesJobId }: ActionJob): RecordAction[] => {
    const editable = status === "draft" || status === "open" || status === "closed"
    return [
      // A change has no page of its own; its record opens the live job's.
      ...(changesJobId ? [] : [pageAction({ word: "job", path: `/jobs/${slug}`, published: status === "open" || status === "closed" })]),
      ...(status === "draft" ? [publishAction(false, () => work.act(id, () => publishDraftJob(id)))] : []),
      ...(status === "open"
        ? [
            {
              tick: "close",
              label: "Close job",
              short: "Close",
              icon: CircleXIcon,
              primary: true,
              view: (dropdown: ActionView) => (
                <ActionQuestion
                  {...dropdown}
                  title={`Close ${title}?`}
                  description={closeJobsWords(1)}
                  confirmLabel="Close job"
                  destructive={false}
                  describeError={getJobErrorMessage}
                  work={() => work.work(id, () => changeOne(closeJobsNow([id])))}
                />
              ),
            },
          ]
        : []),
      ...(status === "closed"
        ? [{ tick: "again", label: "Post again", icon: RefreshCwIcon, primary: true, act: () => copy(id) }]
        : []),
      ...(editable ? [duplicateAction(() => copy(id)), ...newsletters.actions(id)] : []),
      deleteAction({
        title: changesJobId ? `Delete the change to ${title}?` : `Delete ${title}?`,
        description: () => goesWith([id]),
        describeError: getJobErrorMessage,
        work: () => list.deleteMany(() => removeJobs([id])),
      }),
    ]
  }

  const bulk = {
    picks: tab === "waiting" ? [] : [
      {
        key: "kind",
        label: "Set a type",
        icon: ShapesIcon,
        content: (menu) => (
          <BulkPickRows
            menu={menu}
            none={NO_TYPES}
            rows={kinds.length ? [...kinds, null].map((kind) => ({ key: kind?.id ?? "none", label: kind ? <ListingTypeChip type={kind} /> : NO_KIND, value: kind })) : []}
            onPick={(kind) =>
              list.rowActions.start(
                list.ask({
                  tick: "kind",
                  label: "Set a type",
                  icon: ShapesIcon,
                  title: `Set ${these} to ${kind?.name ?? NO_KIND}?`,
                  description: "It takes the place of the type each has now.",
                  confirmLabel: `Set ${these}`,
                  job: () => list.changeMany(ticked, () => saveJobsKind(ticked, kind?.id ?? null)),
                })
              )
            }
          />
        ),
      } satisfies BulkPick,
      newsletters.pick(ticked),
    ],
    actions: [
      ...(tab === "open"
        ? [
            list.ask({
              tick: "close",
              label: "Close",
              icon: CircleXIcon,
              title: `Close ${these}?`,
              description: closeJobsWords(ticked.length),
              confirmLabel: `Close ${these}`,
              job: () => list.changeMany(ticked, () => closeJobsNow(ticked)),
            }),
          ]
        : []),
      deleteBulk(list, () => goesWith(ticked), () => removeJobs(ticked)),
    ],
  }

  const narrowed = Boolean(q.trim() || search.kind)
  const anyJobs = page.total > 0 || JOB_TABS.some((each) => tabCounts[each] > 0)
  const openRow = jobs.find((job) => job.id === openId)

  // A list sorted by views always shows them. On a narrow one they take the place of Type, so the names can be read.
  const byViews = sort === "views"

  const middle = (
    <RecordsList<JobListRow, JobSortColumn>
      name="jobs"
      list={list}
      rows={jobs}
      tabs={
        <DashboardTabs
          value={tab}
          onValueChange={(value) =>
            setListSearch({ tab: value === "open" ? undefined : value, sort: undefined, direction: undefined, page: undefined })
          }
          tabs={JOB_TABS.map((each) => ({ value: each, label: JOB_TAB_LABELS[each], count: tabCounts[each] }))}
        />
      }
      search={{ value: q, label: "Search jobs by title or place" }}
      filter={
        <FilterPopover contentClassName="w-60" count={[search.kind, search.days].filter(Boolean).length} onClear={() => setListSearch(NO_FILTERS)} save={null}>
          <FilterChoice
            id="jobs-kind"
            label="Type"
            value={search.kind}
            all="All types"
            options={kinds.map((kind) => ({ value: kind.id, label: kind.name }))}
            onPick={(kind) => setListSearch({ kind, page: undefined })}
          />
          <ViewsFilter id="jobs-views" days={search.days} onPick={(days) => setListSearch({ days, page: undefined })} />
        </FilterPopover>
      }
      primary={<NewJobDropdown />}
      main={{
        key: "title",
        label: "Job",
        cell: (job) => ({
          lead: <RowThumbnail url={job.place.image} icon={BriefcaseBusinessIcon} />,
          name: job.title,
          narrow: payText(job, { tips: false }) || undefined,
          line: [job.changesJobId ? "Change to a live job" : "", job.place.name || "No employer yet"].filter(Boolean).join(" · "),
        }),
      }}
      columns={[
        {
          key: "kind",
          label: "Type",
          className: byViews ? "hidden md:hidden @4xl:table-cell" : "hidden md:hidden @xl:table-cell",
          cell: (job) =>
            tab === "waiting" ? (
              <TypeChip type={job.kind} />
            ) : (
              <ChoiceCell
                label={`Type of ${job.title}`}
                value={job.kindId ?? ""}
                options={kinds.length ? [{ value: "", label: "None" }, ...kinds.map((kind) => ({ value: kind.id, label: kind.name }))] : []}
                empty={NO_TYPES}
                onPick={(kindId) => work.saves(job.id, () => changeOne(saveJobsKind([job.id], kindId || null)))}
              >
                {(kindId) => <TypeChip type={kinds.find((kind) => kind.id === kindId)} />}
              </ChoiceCell>
            ),
        },
        { key: "pay", label: "Pay", className: "hidden md:hidden @2xl:table-cell", cell: (job) => payText(job, { tips: false }) || <NoneCell /> },
        {
          key: "applications",
          label: "Applications",
          className: "hidden md:hidden @4xl:table-cell",
          cellClassName: "tabular-nums",
          // A job with a link takes its applications on the employer's site, as its record says.
          cell: (job) => (job.applyBy === "link" && !job.applications ? "Their site" : job.applications.toLocaleString()),
        },
        // Only a job that has, or had, a page on the site has views.
        ...(tab === "open" || tab === "closed"
          ? [
              {
                key: "views" as const,
                label: viewsHeading(search.days ?? "all"),
                className: byViews ? "hidden md:hidden @xl:table-cell" : "hidden md:hidden @5xl:table-cell",
                cellClassName: "tabular-nums",
                cell: (job: JobListRow) => job.views.toLocaleString(),
              },
            ]
          : []),
        {
          key: "date",
          label: JOB_TAB_DATE_LABELS[tab],
          className: "hidden md:hidden @lg:table-cell",
          cell: (job) => <JobDate job={job} tab={tab} />,
        },
      ]}
      sort={sort}
      direction={direction}
      onSort={toggleSort}
      groups={tab === "waiting" ? NEEDS_GROUPS : undefined}
      actions={actionsOf}
      bulk={bulk}
      empty={
        narrowed ? (
          <NoMatches words={q} noun="jobs" onClear={() => setListSearch({ q: undefined, ...NO_FILTERS })} />
        ) : tab === "waiting" ? (
          "Nothing needs you. Jobs and changes that owners send land here."
        ) : anyJobs ? (
          `No ${JOB_TAB_LABELS[tab].toLowerCase()} jobs.`
        ) : (
          "No jobs yet. Make the first one with New job."
        )
      }
      pager={page}
      prefetch={(id) => jobCache.prefetch(id)}
    />
  )

  return frame({
    ids: list.ids,
    showMiddleFor: list.listKey,
    showRightFor: list.showRightFor,
    middle,
    right: {
      label: "Job",
      showLabel: "Show the job",
      content: openId ? (
        <JobRecord
          key={openId}
          jobId={openId}
          title={openRow?.title ?? "Job"}
          read={jobCache.get.bind(jobCache)}
          kinds={kinds}
          work={work}
          actionsOf={actionsOf}
          note={notes.noteFor(openId)}
          onSaved={() => {
            jobCache.forget(openId)
            void onChanged()
          }}
          onAnswered={() => {
            notes.drop([openId])
            return list.answered()
          }}
          onGone={list.skip}
        />
      ) : (
        <EmptyRecord
          title="Job"
          icon={<BriefcaseBusinessIcon aria-hidden />}
          line={narrowed ? NO_MATCH_LINE : tab === "waiting" ? "What waits for your answer shows here." : "Make a job with New job to see it here."}
          hideLabel="Hide the job"
        />
      ),
    },
  })
}

const NO_TYPES = "Make a type first, under Job types on the left."

const TypeChip = ({ type }: { type: JobKind | SiteJob["kind"] | undefined }) => (type ? <ListingTypeChip small type={type} /> : <NoneCell />)

/**
 * The last column: when it closes, how long it has waited, when it closed, or
 * when it was last saved. One waiting for its owner to pay asks nothing of the
 * admin, so it gives the day it was approved and never turns orange.
 */
function JobDate({ job, tab }: { job: SiteJob; tab: JobTab }) {
  if (job.status === "unpaid" && job.reviewedAt) return `Approved ${formatDate(job.reviewedAt)}`
  if (tab === "waiting") return <WaitingLabel since={job.submittedAt ?? job.createdAt} />
  const at = tab === "open" ? job.closesAt : tab === "closed" ? job.closedAt : job.updatedAt
  return at ? formatDate(at) : <NoneCell />
}

/** What goes with these jobs, read before the question is asked. */
async function goesWith(ids: string[]) {
  const { jobs, changes, applications } = await loadJobDeleteImpact(ids)
  if (!jobs) return `The live ${changes === 1 ? "job stays as it was" : "jobs stay as they were"}. The owner is not told.`
  const people = applications
    ? `${applications.toLocaleString()} ${plural(applications, "application goes", "applications go")} with ${jobs === 1 ? "it" : "them"}, résumés included. `
    : ""
  const waiting = changes ? `${changes} ${plural(changes, "change", "changes")} an owner sent ${plural(changes, "goes", "go")} too. ` : ""
  return `${people}${waiting}This can't be undone.`
}
