import * as React from "react"
import { BriefcaseBusinessIcon, CircleXIcon, RefreshCwIcon } from "lucide-react"

import { EmptyRecord } from "@/components/crm/record-frame"
import { allTab, filledFilter } from "@/components/directory/filled-filter"
import { LastDayCell } from "@/components/directory/last-day-cell"
import { viewsFilter, viewsHeading } from "@/components/directory/listings-dashboard/views-filter"
import { RowThumbnail } from "@/components/directory/row-thumbnail"
import { deleteBulk, typeBulk } from "@/components/directory/record-bulk"
import { typeChange, typeFilter, TypeValue } from "@/components/directory/type-choices"
import { JobPayFields } from "@/components/jobs/job-form-fields"
import { type ActionJob, closeJobsWords, JobRecord } from "@/components/jobs/jobs-dashboard/job-record"
import type { JobsLoaded, JobsSectionProps } from "@/components/jobs/jobs-dashboard/load-section"
import { NewJobDropdown } from "@/components/jobs/jobs-dashboard/new-job-dropdown"
import { useNewsletterPicks } from "@/components/newsletters/newsletter-picks"
import { ActionQuestion } from "@/components/shared/action-question"
import { DashboardTabs } from "@/components/shared/dashboard-tabs"
import type { ActionView, RecordAction } from "@/components/shared/record-footer"
import { oneName } from "@/components/shared/rename-box"
import { FormCell, LinkCell, NoneCell } from "@/components/shared/table-cells"
import { makeRecordCache, NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import {
  changeOne,
  deleteAction,
  duplicateAction,
  pageAction,
  publishAction,
  useRecordWork,
} from "@/components/shared/three-panel/record-actions"
import { RecordsList, useRecordsList } from "@/components/shared/three-panel/records-list"
import { useKeptNotes } from "@/components/shared/three-panel/request-answer"
import { WaitingLabel } from "@/components/shared/three-panel/requests-list"
import {
  closeJobsNow,
  copyJob,
  getJobErrorMessage,
  type JobListRow,
  loadJob,
  loadJobDeleteImpact,
  loadJobFilterCounts,
  loadMatchingJobs,
  publishDraftJob,
  removeJobs,
  saveJob,
  saveJobsKind,
  type SiteJob,
} from "@/lib/api/jobs/jobs"
import { saveNewJobKind } from "@/lib/api/jobs/kinds"
import { ALL_TAB, oneTab, type OrAll } from "@/lib/directory/all-tab"
import { formatDate } from "@/lib/format/format-time"
import { plural } from "@/lib/format/plural"
import { type JobDraft, jobDraft, readJobDraft } from "@/lib/jobs/job-draft"
import { copyOfDetails, JOB_STATUS_LABELS, JOB_TITLE_MAX, type JobDetails, payText } from "@/lib/jobs/job-fields"
import { JOB_SORT_COLUMNS, JOB_TAB_DATE_LABELS, JOB_TAB_LABELS, JOB_TABS, type JobSortColumn, jobSortDirection, type JobTab } from "@/lib/jobs/job-sort"
import type { JobsSearch } from "@/lib/jobs/jobs-dashboard-search"
import { readOneOf, useListSearchNavigate, useListSort } from "@/lib/nav/list-search"

type Data = Extract<JobsLoaded, { section: "jobs" }>

const NOUN = { one: "job", many: "jobs" }

/** One read per job, shared by a hover and the open, and dropped when the row is left. */
const jobCache = makeRecordCache((id: string) => loadJob(id))

/** What Clear empties: the filters, and never the tab or the sort. */
const NO_FILTERS = { kind: undefined, filled: undefined, days: undefined, page: undefined } satisfies JobsSearch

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
  const { page, kinds, sections } = data
  const { jobs, tabCounts } = page
  const q = search.q ?? ""
  const tab: OrAll<JobTab> = search.tab ?? "open"
  const sort = readOneOf(search.sort, JOB_SORT_COLUMNS) ?? "date"
  const startsWith = (column: JobSortColumn) => jobSortDirection(column, oneTab(tab) ?? "draft")
  const direction = search.direction ?? startsWith(sort)
  const toggleSort = useListSort<JobSortColumn>({ sort, direction }, startsWith)

  const openId = search.open
  const filterKey = [tab, q, search.kind, search.filled].join("|")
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
    picks: tab === "waiting" || tab === ALL_TAB ? [] : [
      typeBulk(list, kinds, saveJobsKind),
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
              job: () => list.changeMany(ticked, closeJobsNow),
            }),
          ]
        : []),
      deleteBulk(list, () => goesWith(ticked), () => removeJobs(ticked)),
    ],
    matching: () => loadMatchingJobs({ tab, kindId: search.kind, filled: search.filled, q: search.q }),
  }

  const narrowed = Boolean(q.trim() || search.kind || search.filled)
  const anyJobs = page.total > 0 || JOB_TABS.some((each) => tabCounts[each] > 0)
  const openRow = jobs.find((job) => job.id === openId)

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
          tabs={[
            ...JOB_TABS.map((each) => ({ value: each, label: JOB_TAB_LABELS[each], count: tabCounts[each] })),
            ...allTab(tab, page.total).map(({ key, ...rest }) => ({ value: key, ...rest })),
          ]}
        />
      }
      search={{ value: q, label: "Search jobs by title or place" }}
      filters={{
        filters: [
          typeFilter("kind", kinds, search.kind, (kind) => setListSearch({ kind, page: undefined })),
          ...filledFilter(sections, search.filled, (filled) => setListSearch({ filled, page: undefined })),
          viewsFilter("days", search.days, (days) => setListSearch({ days, page: undefined })),
        ],
        onClear: () => setListSearch(NO_FILTERS),
        counts: () => loadJobFilterCounts({ tab, filled: search.filled, q: search.q }),
      }}
      primary={<NewJobDropdown kinds={kinds} filtered={search.kind} />}
      main={{
        key: "title",
        label: "Job",
        cell: (job) => ({
          lead: <RowThumbnail url={job.place.image} icon={BriefcaseBusinessIcon} />,
          name: job.title,
          line: [tab === ALL_TAB ? JOB_STATUS_LABELS[job.status] : "", job.changesJobId ? "Change to a live job" : "", job.place.name || "No employer yet"].filter(Boolean).join(" · "),
        }),
      }}
      columns={[
        {
          key: "kind",
          label: "Type",
          width: 150,
          cell: (job) => <TypeValue type={job.kind} />,
          change: (job) =>
            canChange(job)
              ? typeChange({
                  of: job.title,
                  kindId: job.kindId,
                  kinds,
                  onPick: (kindId) => work.saves(job.id, () => changeOne(saveJobsKind([job.id], kindId))),
                  onMake: (name) =>
                    work.saves(job.id, async () => {
                      const kind = await saveNewJobKind({ name, color: "slate" })
                      await changeOne(saveJobsKind([job.id], kind.id))
                    }),
                })
              : null,
        },
        {
          key: "pay",
          label: "Pay",
          width: 160,
          narrow: true,
          cell: (job) => (canChange(job) ? <PayCell job={job} onSave={(pay) => work.saves(job.id, () => saveJob(job.id, pay))} /> : payText(job, { tips: false }) || <NoneCell />),
        },
        {
          key: "applications",
          label: "Applications",
          width: 120,
          cellClassName: "tabular-nums",
          // A job with a link takes its applications on the employer's site, as its record says.
          cell: (job) =>
            job.applicationsKept ? (
              <LinkCell to="/admin/jobs" search={{ section: "applications", job: job.id }} aria-label={`Open the ${job.applicationsKept} ${plural(job.applicationsKept, "application", "applications")} for ${job.title}`}>
                {job.applicationsKept === job.applications ? job.applications.toLocaleString() : `${job.applicationsKept} of ${job.applications.toLocaleString()} kept`}
              </LinkCell>
            ) : job.applications ? (
              // All of them were deleted 90 days after the job closed, so there is no list to open.
              job.applications.toLocaleString()
            ) : job.applyBy === "link" ? (
              "Their site"
            ) : (
              "0"
            ),
        },
        // Only a job that has, or had, a page on the site has views.
        ...(tab === "open" || tab === "closed"
          ? [
              {
                key: "views" as const,
                label: viewsHeading(search.days ?? "all"),
                width: 120,
                cellClassName: "tabular-nums",
                cell: (job: JobListRow) => job.views.toLocaleString(),
              },
            ]
          : []),
        {
          key: "date",
          label: tab === ALL_TAB ? "Updated" : JOB_TAB_DATE_LABELS[tab],
          width: 135,
          cell: (job) =>
            tab === "open" && job.closesAt ? (
              <LastDayCell
                label={`Closing day of ${job.title}`}
                at={job.closesAt}
                note="Only this job's day changes. It stays open until the end of it."
                onPick={(closesOn) => work.saves(job.id, () => saveJob(job.id, { closesOn }))}
              />
            ) : (
              <JobDate job={job} tab={tab} />
            ),
        },
      ]}
      sort={sort}
      direction={direction}
      onSort={toggleSort}
      usualSort={{ sort: "date", direction: startsWith("date") }}
      rename={(job) => (canChange(job) ? oneName(job.title, JOB_TITLE_MAX, (title) => work.saves(job.id, () => saveJob(job.id, { title }))) : null)}
      groups={tab === "waiting" ? NEEDS_GROUPS : undefined}
      actions={actionsOf}
      bulk={bulk}
      empty={
        narrowed ? (
          <NoMatches words={q} noun="jobs" onClear={() => setListSearch({ q: undefined, ...NO_FILTERS })} />
        ) : tab === "waiting" ? (
          "Nothing needs you. Jobs and changes that owners send land here."
        ) : anyJobs ? (
          tab === ALL_TAB ? "No jobs." : `No ${JOB_TAB_LABELS[tab].toLowerCase()} jobs.`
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

/** One that waits was sent by somebody, and is answered in its record. */
const canChange = (job: JobListRow) => job.status === "draft" || job.status === "open" || job.status === "closed"

/** Pay, in the boxes the open job has. */
function PayCell({ job, onSave }: { job: JobListRow; onSave: (pay: Pick<JobDetails, "payFromCents" | "payToCents" | "payPer" | "payTips">) => Promise<unknown> }) {
  const readOnly = copyOfDetails(job)
  const draftOf = (pay: Partial<JobDraft>) => ({ ...jobDraft(readOnly), applyEmail: "", applyUrl: "", ...pay })
  const { payFrom, payTo, payPer, payTips } = jobDraft(readOnly)
  return (
    <FormCell
      label={`Pay of ${job.title}`}
      value={{ payFrom, payTo, payPer, payTips }}
      problem={(pay) => readJobDraft(draftOf(pay)).problem}
      onSave={(pay) => {
        const { details } = readJobDraft(draftOf(pay))
        if (details) return onSave({ payFromCents: details.payFromCents, payToCents: details.payToCents, payPer: details.payPer, payTips: details.payTips })
      }}
      box={(pay, update) => <JobPayFields idPrefix={`pay-${job.id}`} draft={draftOf(pay)} update={update} />}
    >
      {(pay) => {
        const { details } = readJobDraft(draftOf(pay))
        return (details && payText(details, { tips: false })) || <NoneCell />
      }}
    </FormCell>
  )
}

/**
 * The last column: when it closes, how long it has waited, when it closed, or
 * when it was last saved. One waiting for its owner to pay asks nothing of the
 * admin, so it gives the day it was approved and never turns orange.
 */
function JobDate({ job, tab }: { job: SiteJob; tab: OrAll<JobTab> }) {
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
