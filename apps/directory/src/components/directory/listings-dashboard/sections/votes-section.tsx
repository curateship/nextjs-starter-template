import * as React from "react"
import { AwardIcon, EyeIcon, EyeOffIcon } from "lucide-react"

import { EmptyRecord } from "@/components/crm/record-frame"
import { DayTimeBox } from "@/components/directory/day-time-row"
import { NewAwardDropdown } from "@/components/directory/listings-dashboard/new-award-dropdown"
import {
  type ActionAward,
  AWARD_STATUS_OPTIONS,
  AwardRecord,
  awardStatusWord,
  awardTone,
  UNPUBLISH_OPEN,
} from "@/components/directory/listings-dashboard/records/award-record"
import type { SectionProps } from "@/components/directory/listings-dashboard/section-parts"
import { deleteBulk } from "@/components/directory/record-bulk"
import { ActionQuestion } from "@/components/shared/action-question"
import type { RecordAction } from "@/components/shared/record-footer"
import { oneName } from "@/components/shared/rename-box"
import { StatusLabel } from "@/components/shared/status-label"
import { FormCell } from "@/components/shared/table-cells"
import { makeRecordCache, NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import { ListTabs } from "@/components/shared/three-panel/list-tabs"
import {
  changeOne,
  deleteAction,
  duplicateAction,
  pageAction,
  publishAction,
  useRecordWork,
} from "@/components/shared/three-panel/record-actions"
import { RecordsList, useRecordsList } from "@/components/shared/three-panel/records-list"
import {
  type AwardsPage,
  type AwardSummary,
  changeAwardsStatus,
  getAwardErrorMessage,
  loadAwardFilterCounts,
  loadAwardForEdit,
  loadAwardOpeningEmails,
  loadMatchingAwards,
  removeAwards,
  saveAward,
  saveNewAward,
} from "@/lib/api/directory/awards"
import type { Category } from "@/lib/api/directory/categories"
import { AWARD_SORT_COLUMNS, type AwardSortColumn, awardSortDirection, type AwardStatus, awardWhenProblem, MAX_AWARD_TITLE } from "@/lib/directory/awards"
import { copyName } from "@/lib/directory/copy-name"
import { type ListingsSearch, statusIn } from "@/lib/directory/listings-dashboard-search"
import { formatDate, formatUtcDate } from "@/lib/format/format-time"
import { useLoad } from "@/lib/hooks/use-load"
import { useListSearchNavigate, useListSort } from "@/lib/nav/list-search"

const NOUN = { one: "award", many: "awards" }

/** One read per award, shared by a hover and the open, and dropped when Awards is left. */
const awardCache = makeRecordCache((id: string) => loadAwardForEdit(id))

/** What Clear empties. */
const NO_FILTERS = { status: undefined, page: undefined } satisfies ListingsSearch

/** Who hears about it when these are published, read when the question opens. */
const whoIsEmailed = (ids: string[]) => async () => {
  const owners = await loadAwardOpeningEmails(ids)
  const start = "Visitors can see each of them at once. One with a question that has no category stays a draft, and is named."
  if (!owners) return `${start} No owner is emailed about them.`
  return `${start} ${owners === 1 ? "1 owner gets" : `${owners.toLocaleString("en-US")} owners get`} an email when voting opens, or in the next minute if it is already open.`
}

/**
 * The Awards tab: the readers' choice awards (directory task 50, Part 2; Tyler,
 * 13 Dec 2026: "Votes row on the Listings dashboard after Promotions"). Named
 * Awards on screen since 14 Dec 2026, because each row is an award and the
 * votes are what visitors cast in it (Tyler: "vote is a vote and awards is
 * the prize"). The address and the code keep the old `votes` name.
 *
 * Select publishes, unpublishes and deletes. The open one saves itself
 * (`award-record.tsx`).
 */
export function VotesSection({ data, categories, search, frame, onChanged }: SectionProps<AwardsPage> & { categories: Category[] }) {
  const setListSearch = useListSearchNavigate()
  const q = search.q ?? ""
  const status = statusIn(search.status, ["draft", "published"] as const)
  const sort = statusIn(search.sort, AWARD_SORT_COLUMNS) ?? "updated"
  const direction = search.direction ?? "desc"
  const toggleSort = useListSort<AwardSortColumn>({ sort, direction }, awardSortDirection)
  const rows = data.awards
  const openId = search.open
  const filterKey = [q, status].join("|")
  const work = useRecordWork({
    describeError: getAwardErrorMessage,
    refresh: () => {
      awardCache.forget()
      return onChanged()
    },
  })
  const list = useRecordsList({
    noun: NOUN,
    rows: rows.map(({ id, title }) => ({ id, name: title })),
    openId,
    filterKey,
    listKey: [filterKey, sort, direction, data.page, data.pageSize].join("|"),
    work,
    describeError: getAwardErrorMessage,
  })
  const { ticked, these } = list
  const found = { search: search.q, status }
  const narrowed = Boolean(q.trim() || status)
  // An award keeps its questions' ballots, and those change under Listings and Categories.
  React.useEffect(() => () => awardCache.forget(), [])

  /** A copy to start next year's from: the same words and questions, new days, a draft. It opens on the right. */
  const duplicate = (id: string, title: string) =>
    void work.run(async () => {
      const whole = await work.many([id], () => loadAwardForEdit(id))
      if (!whole) throw new Error("That award no longer exists.")
      const made = await saveNewAward({ title: copyName(title, MAX_AWARD_TITLE) })
      await saveAward({
        id: made.id,
        intro: whole.award.intro,
        questions: whole.questions.map((question) => ({ title: question.title, categoryId: question.categoryId })),
      })
      await work.refresh()
      setListSearch({ open: made.id })
    })

  const actionsOf = ({ id, title, slug, status: now, stage }: ActionAward): RecordAction[] => {
    const published = now === "published"
    const setStatus = () => changeOne(changeAwardsStatus([id], published ? "draft" : "published"))
    const publish = publishAction(published, () => work.act(id, setStatus))
    return [
      pageAction({ word: "award", path: `/awards/${slug}`, published }),
      published && stage === "open"
        ? {
            ...publish,
            act: undefined,
            view: (dropdown) => (
              <ActionQuestion
                {...dropdown}
                title={`Unpublish ${title}?`}
                description={UNPUBLISH_OPEN}
                confirmLabel="Unpublish"
                describeError={getAwardErrorMessage}
                work={() => work.work(id, setStatus)}
              />
            ),
          }
        : publish,
      duplicateAction(() => duplicate(id, title)),
      deleteAction({
        title: `Delete ${title}?`,
        description: "It goes for good with its page, every vote cast in it, and the Winner and Finalist badges it gave. The listings stay.",
        describeError: getAwardErrorMessage,
        work: () => list.deleteMany(() => removeAwards([id])),
      }),
    ]
  }

  const middle = (
    <RecordsList<AwardSummary, AwardSortColumn>
      name="awards"
      list={list}
      rows={rows}
      tabs={<ListTabs value="votes" />}
      search={{ value: q, label: "Search awards by name or address" }}
      filters={{
        filters: [
          {
            id: "status",
            label: "Status",
            all: "All statuses",
            value: status,
            options: AWARD_STATUS_OPTIONS,
            onPick: (next) => setListSearch({ status: next as AwardStatus | undefined, page: undefined }),
          },
        ],
        onClear: () => setListSearch(NO_FILTERS),
        counts: () => loadAwardFilterCounts(found),
      }}
      primary={
        <NewAwardDropdown
          onCreated={async (id) => {
            await work.refresh()
            setListSearch({ open: id })
          }}
        />
      }
      main={{
        key: "title",
        label: "Award",
        cell: (award) => ({
          name: award.title,
          line: `${award.resultsAt ? "Closed" : "Closes"} ${formatUtcDate(award.closesDate)}`,
          lineFor: "closes",
        }),
      }}
      columns={[
        {
          key: "status",
          label: "Status",
          width: 130,
          narrow: true,
          change: (award) => ({
            label: `Status of ${award.title}`,
            value: award.status,
            options: AWARD_STATUS_OPTIONS,
            ask: (next) =>
              next === "published"
                ? { title: `Publish ${award.title}?`, description: <WhoIsEmailed id={award.id} />, confirmLabel: "Publish" }
                : award.stage === "open"
                  ? { title: `Unpublish ${award.title}?`, description: UNPUBLISH_OPEN, confirmLabel: "Unpublish", destructive: true }
                  : null,
            onPick: (next) => work.saves(award.id, () => changeOne(changeAwardsStatus([award.id], next as AwardStatus))),
            children: (shown) => {
              const now = { ...award, status: shown as AwardStatus }
              return <StatusLabel tone={awardTone(now)}>{awardStatusWord(now)}</StatusLabel>
            },
          }),
        },
        {
          key: "questions",
          label: "Questions",
          sortable: false,
          width: 110,
          cellClassName: "tabular-nums",
          cell: (award) => award.questions,
        },
        {
          key: "opens",
          label: "Opens",
          width: 130,
          cell: (award) =>
            hasStarted(award) ? (
              formatUtcDate(award.opensDate)
            ) : (
              <AwardDayCell award={award} end="opens" onSave={(job) => work.saves(award.id, job)} />
            ),
          why: (award) => (hasStarted(award) ? "Voting has started, so the opening time is fixed." : null),
        },
        {
          key: "closes",
          label: "Closes",
          width: 130,
          sortable: false,
          startsHidden: true,
          cell: (award) =>
            award.resultsAt ? (
              formatUtcDate(award.closesDate)
            ) : (
              <AwardDayCell award={award} end="closes" onSave={(job) => work.saves(award.id, job)} />
            ),
          why: (award) => (award.resultsAt ? "The results are in, so the time it closed stays as it is." : null),
        },
        { key: "updated", label: "Updated", width: 120, cell: (award) => formatDate(award.updatedAt) },
      ]}
      rename={(award) => oneName(award.title, MAX_AWARD_TITLE, (title) => work.saves(award.id, () => saveAward({ id: award.id, title })))}
      sort={sort}
      direction={direction}
      onSort={toggleSort}
      usualSort={{ sort: "updated", direction: "desc" }}
      actions={actionsOf}
      bulk={{
        actions: [
          list.ask({
            tick: "publish",
            label: "Publish",
            icon: EyeIcon,
            title: `Publish ${these}?`,
            description: whoIsEmailed(ticked),
            confirmLabel: `Publish ${these}`,
            job: () => list.changeMany(ticked, (ids) => changeAwardsStatus(ids, "published")),
          }),
          list.ask({
            tick: "unpublish",
            label: "Unpublish",
            icon: EyeOffIcon,
            title: `Unpublish ${these}?`,
            description:
              "Each goes back to a draft, and its page stops opening. Where voting is open, vote links people have not opened yet stop working. Votes already counted stay.",
            confirmLabel: `Unpublish ${these}`,
            job: () => list.changeMany(ticked, (ids) => changeAwardsStatus(ids, "draft")),
          }),
          deleteBulk(
            list,
            "They go for good with their pages, every vote cast in them, and the Winner and Finalist badges they gave. The listings stay.",
            () => removeAwards(ticked)
          ),
        ],
        matching: () => loadMatchingAwards(found),
      }}
      empty={
        narrowed ? (
          <NoMatches words={q} noun="awards" onClear={() => setListSearch({ q: undefined, ...NO_FILTERS })} />
        ) : (
          "No awards yet. An award asks readers to vote for the best place in a category, like Best patio. Make one with New award."
        )
      }
      pager={data}
      prefetch={(id) => awardCache.prefetch(id)}
    />
  )

  return frame({
    ids: list.ids,
    showMiddleFor: list.listKey,
    showRightFor: list.showRightFor,
    middle,
    right: {
      label: "Award",
      showLabel: "Show the award",
      content: openId ? (
        <AwardRecord
          key={openId}
          awardId={openId}
          title={rows.find((award) => award.id === openId)?.title ?? "Award"}
          read={awardCache.get.bind(awardCache)}
          categories={categories}
          work={work}
          actionsOf={actionsOf}
          onSaved={() => {
            awardCache.forget(openId)
            void onChanged()
          }}
          onGone={list.skip}
        />
      ) : (
        <EmptyRecord
          title="Award"
          icon={<AwardIcon aria-hidden />}
          line={narrowed ? NO_MATCH_LINE : "Make an award with New award to see it here."}
          hideLabel="Hide the award"
        />
      ),
    },
  })
}

/** Once voting has opened on a published award, the day it opened is fixed. */
const hasStarted = (award: AwardSummary) => award.status === "published" && award.stage !== "upcoming"

/** What publishing one award does, with the count of who hears about it, read as the question opens. */
function WhoIsEmailed({ id }: { id: string }) {
  const read = useLoad(() => loadAwardOpeningEmails([id]), getAwardErrorMessage, { keys: [id] })
  const owners = read.data
  const emailed =
    owners === undefined || owners === null
      ? read.error
        ? "The owners of its listings can be emailed when voting opens."
        : "Counting who is emailed…"
      : !owners
        ? "No owner is emailed about it."
        : `${owners === 1 ? "1 owner gets" : `${owners.toLocaleString("en-US")} owners get`} an email when voting opens, or in the next minute if it is already open.`
  return <>Visitors can see it at once. {emailed}</>
}

/** The day and time voting opens or closes. One that would end voting now is refused, with how to do that. */
function AwardDayCell({
  award,
  end,
  onSave,
}: {
  award: AwardSummary
  end: "opens" | "closes"
  onSave: (job: () => Promise<unknown>) => Promise<unknown>
}) {
  const label = end === "opens" ? "Opens" : "Closes"
  const patch = ({ date, time }: { date: string; time: string }) =>
    end === "opens" ? { opensDate: date, opensTime: time } : { closesDate: date, closesTime: time }
  return (
    <FormCell
      label={`${label} of ${award.title}`}
      value={end === "opens" ? { date: award.opensDate, time: award.opensTime } : { date: award.closesDate, time: award.closesTime }}
      problem={(draft) => awardWhenProblem({ ...award, ...patch(draft) })}
      onSave={(draft) => onSave(() => saveAward({ id: award.id, ...patch(draft) }))}
      box={({ date, time }, update) => (
        <DayTimeBox
          id="award-cell"
          label={label}
          date={date}
          time={time}
          problem={awardWhenProblem({ ...award, ...patch({ date, time }) }) ?? undefined}
          onDate={(next) => update({ date: next })}
          onTime={(next) => update({ time: next })}
        />
      )}
    >
      {({ date }) => formatUtcDate(date)}
    </FormCell>
  )
}
