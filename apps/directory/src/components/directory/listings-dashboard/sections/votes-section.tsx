import * as React from "react"
import { AwardIcon, CalendarClockIcon, CopyIcon, ListOrderedIcon, PlusIcon, Trash2Icon, TrophyIcon } from "lucide-react"

import { CrmListHeader, CrmRowMenu, type RowMenuItem } from "@/components/crm/crm-row"
import { Chip, CrmTable, CrmTableRow, MainCell } from "@/components/crm/crm-table"
import { EmptyRecord, FooterState, RecordFrame } from "@/components/crm/record-frame"
import { WrappedTitle } from "@/components/directory/wrapped-title"
import { DetailNote } from "@/components/directory/listings-dashboard/detail-rows"
import { ListingsTabs } from "@/components/directory/listings-dashboard/listings-tabs"
import { ADDRESS_WHY, AddressPartBox, useAddressPart } from "@/components/directory/listings-dashboard/address-part"
import {
  AutoSaveWords,
  ListPager,
  NoMatches,
  PickGroup,
  PrefetchMark,
  RecordMenu,
  makeRecordCache,
  prefetchHandlers,
  useAutoSave,
  useOpenFirstRow,
  type SectionProps,
} from "@/components/directory/listings-dashboard/section-parts"
import { FilterRow } from "@/components/admin-dashboard/list-parts"
import { BoxProblem } from "@/components/shared/box-problem"
import { CharacterCount } from "@/components/shared/character-count"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { FilterPopover } from "@/components/shared/filter-popover"
import { SelectedMenu, SelectedMenuRow } from "@/components/shared/mass-select"
import { NewRecordDropdown } from "@/components/shared/new-record-dropdown"
import { PickMenuRow } from "@/components/shared/notes/pick-rows"
import { PanelCard } from "@/components/shared/panel-card"
import { RecordPreviewLink } from "@/components/shared/record-preview-link"
import { PanelReopenButton } from "@/components/shared/three-panels"
import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { DatePicker } from "@/components/ui/date-picker"
import { ErrorRow } from "@/components/ui/error-row"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { LoadingRow } from "@/components/ui/loading-row"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { TableCell } from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
import {
  getAwardErrorMessage,
  loadAwardForEdit,
  loadAwardsPage,
  removeAwards,
  saveAward,
  saveNewAward,
} from "@/lib/api/directory/awards"
import type { Category } from "@/lib/api/directory/categories"
import {
  AWARD_SORT_COLUMNS,
  awardMoment,
  awardPublishProblem,
  awardSortDirection,
  awardStage,
  awardWhenProblem,
  isAwardClock,
  isAwardDay,
  MAX_AWARD_INTRO,
  MAX_AWARD_QUESTION_TITLE,
  MAX_AWARD_QUESTIONS,
  MAX_AWARD_TITLE,
  type AwardSortColumn,
  type AwardStage,
  type AwardStatus,
} from "@/lib/directory/awards"
import { statusIn } from "@/lib/directory/listings-dashboard-search"
import { formatEventClock, formatEventDay, shortDayWithYear, timeZoneLabel } from "@/lib/events/event-time"
import { dayForPicker, dayFromPicker } from "@/lib/events/picker-day"
import { formatDate } from "@/lib/format/format-time"
import { plural } from "@/lib/format/plural"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useClearSelectionOnListChange } from "@/lib/hooks/use-clear-selection"
import { useLastValue } from "@/lib/hooks/use-last-value"
import { useLoad } from "@/lib/hooks/use-load"
import { useNeededBoxes } from "@/lib/hooks/use-needed-boxes"
import { useSelection } from "@/lib/hooks/use-selection"
import { useListSearchNavigate, useListSort, useOpenRecord } from "@/lib/nav/list-search"
import { showErrorToast } from "@/lib/toast/error-toast"

type Data = Awaited<ReturnType<typeof loadAwardsPage>>
type AwardRow = Data["awards"][number]
type ForEdit = NonNullable<Awaited<ReturnType<typeof loadAwardForEdit>>>

/** One read per vote, shared by a hover and the open. */
const awardCache = makeRecordCache((id: string) => loadAwardForEdit(id))

const STATUS_LABELS: Record<AwardStatus, string> = { draft: "Draft", published: "Published" }
/** Where a published vote stands, as the list's Status column says it. */
const STAGE_LABELS: Record<AwardStage, string> = { upcoming: "Coming up", open: "Voting now", closed: "Closed" }

function statusWord(award: { status: AwardStatus; stage: AwardStage }) {
  return award.status === "draft" ? "Draft" : STAGE_LABELS[award.stage]
}

/**
 * The Awards row: the readers' choice awards (directory task 50, Part 2; Tyler,
 * 13 Dec 2026: "Votes row on the Listings dashboard after Promotions"). Named
 * Awards on screen since 14 Dec 2026, because each row is an award and the
 * votes are what visitors cast in it (Tyler: "vote is a vote and awards is
 * the prize"). The address and the code keep the old `votes` name.
 *
 * - **Header:** "N selected" (Delete), search, Select, Filter (Status),
 *   New award.
 * - **Rows:** the award, where it stands, its questions, when voting opens.
 *   Right-click holds Mass select, Duplicate and Delete.
 * - **Right:** the open award, saving by itself: its words, its voting days,
 *   its questions each asking about one category, and once voting has closed
 *   the counts behind each winner. The footer publishes it.
 */
export function VotesSection({ data, categories, search, frame, onChanged }: SectionProps<Data> & { categories: Category[] }) {
  const setListSearch = useListSearchNavigate()
  const setOpen = useOpenRecord()
  const q = search.q ?? ""
  const status = statusIn(search.status, ["draft", "published"] as const)
  const sort = statusIn(search.sort, AWARD_SORT_COLUMNS) ?? "updated"
  const direction = search.direction ?? "desc"
  const toggleSort = useListSort<AwardSortColumn>({ sort, direction }, awardSortDirection)
  const [massSelect, setMassSelect] = React.useState(false)
  const selection = useSelection()
  const [rightClick, setRightClick] = React.useState<{ id: string; x: number; y: number } | null>(null)
  const [confirm, setConfirm] = React.useState<AwardRow[] | null>(null)
  // Held through the window's closing fade, so its words stay.
  const lastConfirm = useLastValue(confirm)
  const [run, busy] = useAsyncAction(getAwardErrorMessage)
  const [pressedId, setPressedId] = React.useState<string>()

  const listKey = `${q}|${status ?? ""}|${sort}|${direction}|${data.page}`
  useClearSelectionOnListChange(selection.setSelected, listKey)
  const ids = data.awards.map((award) => award.id)
  const openId = search.open
  useOpenFirstRow(ids, openId, listKey)
  const openRow = data.awards.find((award) => award.id === openId) ?? null

  const refresh = async () => {
    awardCache.forget()
    await onChanged()
  }

  /** A copy to start next year's from: the same words and questions, new days, a draft. It opens on the right. */
  const duplicate = (award: AwardRow) =>
    void run(async () => {
      const whole = await loadAwardForEdit(award.id)
      if (!whole) throw new Error("That award no longer exists.")
      const made = await saveNewAward({ title: `${award.title} copy` })
      await saveAward({
        id: made.id,
        intro: whole.award.intro,
        questions: whole.questions.map((question) => ({ title: question.title, categoryId: question.categoryId })),
      })
      await refresh()
      setOpen(made.id)
    })

  const actionsFor = (award: AwardRow): RowMenuItem[] => [
    { label: "Duplicate", icon: <CopyIcon className="size-4" />, onSelect: () => duplicate(award) },
    { label: "Delete", icon: <Trash2Icon className="size-4" />, destructive: true, onSelect: () => setConfirm([award]) },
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
  const ticked = data.awards.filter((award) => selection.selected.has(award.id))
  const rightClicked = rightClick ? data.awards.find((award) => award.id === rightClick.id) : undefined

  const middle = (
    <div className="@container flex h-full min-h-0 flex-col overflow-hidden bg-card" {...prefetchHandlers((id) => awardCache.prefetch(id))}>
      <CrmListHeader
        tabs={<ListingsTabs value="votes" />}
        end={<PanelReopenButton side="right" label="Show the award" />}
        selected={
          massSelect && ticked.length ? (
            <SelectedMenu
              count={ticked.length}
              busy={busy}
              onClear={selection.clear}
              pages={{}}
              main={(menu) => (
                <SelectedMenuRow
                  className="text-destructive"
                  onClick={() => {
                    menu.close()
                    setConfirm(ticked)
                  }}
                >
                  <Trash2Icon className="size-4" />
                  Delete
                </SelectedMenuRow>
              )}
            />
          ) : null
        }
        menuLabel="More for awards"
        search={{
          name: "vote-search",
          label: "Search awards",
          placeholder: "Search awards",
          value: q,
          onChange: (text) => setListSearch({ q: text.trim() ? text : undefined, page: undefined }),
        }}
        massSelect={{ on: massSelect, onToggle: () => toggleMassSelect() }}
        filter={
          <FilterPopover contentClassName="w-60" count={status ? 1 : 0} onClear={() => setListSearch({ status: undefined, page: undefined })} save={null}>
            <FilterRow id="votes-status" label="Status">
              <Select value={status ?? "all"} onValueChange={(value) => setListSearch({ status: value === "all" ? undefined : value, page: undefined })}>
                <SelectTrigger id="votes-status" className="h-8 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All statuses</SelectItem>
                  <SelectItem value="published">Published</SelectItem>
                  <SelectItem value="draft">Draft</SelectItem>
                </SelectContent>
              </Select>
            </FilterRow>
          </FilterPopover>
        }
        primary={
          <NewVoteDropdown
            onCreated={async (id) => {
              await refresh()
              setOpen(id)
            }}
          />
        }
      />
      <CrmTable<AwardSortColumn>
        columns={[
          { key: "title", label: "Award", column: "main", className: "min-w-40" },
          { key: "status", label: "Status", column: "meta", className: "hidden md:hidden @lg:table-cell" },
          { key: "questions", label: "Questions", sortable: false, column: "meta", className: "hidden md:hidden @xl:table-cell" },
          { key: "opens", label: "Opens", column: "meta" },
          { key: "updated", label: "Updated", column: "meta", className: "hidden md:hidden @2xl:table-cell" },
        ]}
        sort={sort}
        direction={direction}
        onSort={toggleSort}
        select={
          massSelect
            ? { noun: "awards", disabled: ids.length === 0, checked: selection.selectAllState(ids), onToggle: () => selection.toggleVisible(ids) }
            : null
        }
        empty={
          data.awards.length > 0 ? null : q.trim() || status ? (
            <NoMatches words={q} noun="awards" onClear={() => setListSearch({ q: undefined, status: undefined, page: undefined })} />
          ) : (
            "No awards yet. An award asks readers to vote for the best place in a category, like Best patio. Make one with New award."
          )
        }
      >
        {data.awards.map((award) => (
          <CrmTableRow
            key={award.id}
            open={award.id === openId}
            label={award.title}
            tick={{ shown: massSelect, ticked: selection.selected.has(award.id), onToggle: () => selection.toggle(award.id) }}
            onOpen={() => {
              setPressedId(award.id)
              setOpen(award.id)
            }}
            onDelete={() => setConfirm([award])}
            onRightClick={(x, y) => setRightClick({ id: award.id, x, y })}
          >
            <MainCell name={award.title} line={`/awards/${award.slug}`}>
              <PrefetchMark id={award.id} />
            </MainCell>
            <TableCell column="meta" className="hidden md:hidden @lg:table-cell">
              <Chip muted>{statusWord(award)}</Chip>
            </TableCell>
            <TableCell column="mutedMeta" className="hidden tabular-nums md:hidden @xl:table-cell">
              {award.questions}
            </TableCell>
            <TableCell column="mutedMeta">{shortDayWithYear(award.opensDate, data.today)}</TableCell>
            <TableCell column="mutedMeta" className="hidden md:hidden @2xl:table-cell">
              {formatDate(award.updatedAt)}
            </TableCell>
          </CrmTableRow>
        ))}
      </CrmTable>
      <ListPager page={data.page} pageSize={data.pageSize} total={data.total} />
      {rightClick && rightClicked ? (
        <CrmRowMenu
          key={`${rightClick.id}-${rightClick.x}-${rightClick.y}`}
          at={rightClick}
          massSelect={{ on: massSelect, onToggle: () => toggleMassSelect(!massSelect ? rightClick.id : undefined) }}
          items={actionsFor(rightClicked)}
          onClose={() => setRightClick(null)}
        />
      ) : null}
    </div>
  )

  return frame({
    ids,
    showMiddleFor: listKey,
    showRightFor: pressedId && pressedId === openId ? pressedId : undefined,
    middle,
    right: {
      label: "Award",
      showLabel: "Show the award",
      content: openId ? (
        <VoteRecord
          key={openId}
          awardId={openId}
          title={openRow?.title ?? "Award"}
          categories={categories}
          actions={openRow ? actionsFor(openRow) : []}
          busy={busy}
          onSaved={() => {
            awardCache.forget(openId)
            void onChanged()
          }}
        />
      ) : (
        <EmptyRecord
          title="Award"
          icon={<AwardIcon aria-hidden />}
          line={data.total ? "Click an award to see it here." : "Make an award with New award to see it here."}
          hideLabel="Hide the award"
        />
      ),
    },
    windows: (
      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(open) => {
          if (!open) setConfirm(null)
        }}
        title={lastConfirm && lastConfirm.length > 1 ? `Delete ${lastConfirm.length} awards?` : "Delete this award?"}
        description={
          lastConfirm
            ? lastConfirm.length === 1
              ? `${lastConfirm[0]!.title} goes for good with its page, every vote cast in it, and the Winner and Finalist badges it gave. The listings stay.`
              : `${lastConfirm.length} awards go for good with their pages, every vote cast in them, and the Winner and Finalist badges they gave. The listings stay.`
            : null
        }
        confirmLabel={lastConfirm && lastConfirm.length > 1 ? `Delete ${lastConfirm.length} awards` : "Delete award"}
        destructive
        loading={busy}
        onConfirm={() =>
          void run(async () => {
            if (!confirm) return
            const { done, kept } = await removeAwards(confirm.map((award) => award.id))
            // The list is read again first: moving to another record at the same
            // moment would call that reading off and leave the deleted award there.
            await refresh()
            // The open award gone, the first row opens in its place.
            if (openId && done.includes(openId)) setOpen(undefined)
            selection.setSelected(new Set(kept))
            if (done.length === 0) throw new Error("No awards were deleted. They may already be gone, and the list has been read again.")
            setConfirm(null)
          })
        }
      />
    ),
  })
}

/** New vote: a title, as a dropdown under its button. It starts as a draft and opens on the right. */
function NewVoteDropdown({ onCreated }: { onCreated: (id: string) => Promise<void> }) {
  const [open, setOpen] = React.useState(false)
  const [title, setTitle] = React.useState("")
  const [run, saving] = useAsyncAction(getAwardErrorMessage)
  const needed = useNeededBoxes({ "new-vote-title": title.trim() ? undefined : "Give the award a title." })
  return (
    <NewRecordDropdown
      label="New award"
      open={open}
      onOpenChange={(next) => {
        needed.startAgain()
        setOpen(next)
      }}
      submitLabel="Create award"
      busy={saving}
      onSubmit={() => {
        if (needed.refused()) return
        void run(async () => {
          const made = await saveNewAward({ title: title.trim() })
          setTitle("")
          needed.startAgain()
          setOpen(false)
          await onCreated(made.id)
        })
      }}
      trigger={
        <DashboardToolbarButton type="button" aria-label="New award">
          <PlusIcon className="size-4" />
          <span className="@max-3xl:sr-only">New award</span>
        </DashboardToolbarButton>
      }
    >
      <div className="grid gap-2">
        <div className="flex items-center justify-between gap-2">
          <FieldLabel htmlFor="new-vote-title" hint="Like Best of Toronto 2026. It starts as a draft, with voting a week from today for four weeks.">
            Title
          </FieldLabel>
          <CharacterCount value={title} max={MAX_AWARD_TITLE} />
        </div>
        <Input
          id="new-vote-title"
          autoFocus
          value={title}
          maxLength={MAX_AWARD_TITLE}
          disabled={saving}
          {...needed.mark("new-vote-title")}
          onChange={(event) => setTitle(event.target.value)}
        />
        <BoxProblem id="new-vote-title" words={needed.words("new-vote-title")} />
      </div>
    </NewRecordDropdown>
  )
}

function VoteRecord({
  awardId,
  title,
  categories,
  actions,
  busy,
  onSaved,
}: {
  awardId: string
  title: string
  categories: Category[]
  actions: RowMenuItem[]
  busy: boolean
  onSaved: () => void
}) {
  const read = useLoad(() => awardCache.get(awardId).then((record) => ({ record })), getAwardErrorMessage, { keys: [awardId] })
  const record = read.data?.record
  if (!record) {
    return (
      <RecordFrame
        avatar={<AwardIcon aria-hidden />}
        title={title}
        hideLabel="Hide the award"
        body={
          read.error ? (
            <ErrorRow message={read.error} onRetry={read.retry} />
          ) : read.data ? (
            <DetailNote>That award no longer exists.</DetailNote>
          ) : (
            <LoadingRow label="Opening the award…" />
          )
        }
      />
    )
  }
  return (
    <VoteForm key={awardId} record={record} categories={categories} actions={actions} busy={busy} onSaved={onSaved} onMoved={read.retry} />
  )
}

type QuestionDraft = { id: string; title: string; categoryId: string | null }

/** "Patios", or "Food › Patios" for a category inside another, so two Patios can be told apart. */
function categoryNames(categories: Category[]) {
  const byId = new Map(categories.map((category) => [category.id, category]))
  return categories
    .map((category) => {
      const parent = category.parentId ? byId.get(category.parentId) : undefined
      return { id: category.id, name: parent ? `${parent.name} › ${category.name}` : category.name }
    })
    .sort((a, b) => a.name.localeCompare(b.name))
}

/**
 * One vote on the right: its words, days and questions, saving by themselves;
 * its status in the ⋮ and the footer. While voting is open, a closing time
 * that has already gone and Unpublish both ask first. Until the answer, a past
 * closing time stays out of what saves by itself (task polish/21, Part 1).
 */
function VoteForm({
  record,
  categories,
  actions,
  busy,
  onSaved,
  onMoved,
}: {
  record: ForEdit
  categories: Category[]
  actions: RowMenuItem[]
  busy: boolean
  onSaved: () => void
  /** Its status or closing time was saved, so where voting stands is read again. */
  onMoved: () => void
}) {
  const award = record.award
  const started = record.started
  const counted = award.resultsAt !== null
  const [title, setTitle] = React.useState(award.title)
  const [intro, setIntro] = React.useState(award.intro)
  const [status, setStatus] = React.useState<AwardStatus>(award.status)
  const [opensDate, setOpensDate] = React.useState(award.opensDate)
  const [opensTime, setOpensTime] = React.useState(award.opensTime)
  const [closesDate, setClosesDate] = React.useState(award.closesDate)
  const [closesTime, setClosesTime] = React.useState(award.closesTime)
  /** The two closing boxes as they show, which can hold a time that has not been confirmed. */
  const [closing, setClosing] = React.useState({ date: award.closesDate, time: award.closesTime })
  const [endsVotingAt, setEndsVotingAt] = React.useState<string | null>(null)
  const [asking, setAsking] = React.useState<"close" | "unpublish" | null>(null)
  const asked = useLastValue(asking)
  const [askCategories, setAskCategories] = React.useState(false)
  const savedStanding = React.useRef(`${award.status}|${award.closesDate}|${award.closesTime}`)
  const [questions, setQuestions] = React.useState<QuestionDraft[]>(
    record.questions.map((question) => ({ id: question.id, title: question.title, categoryId: question.categoryId }))
  )
  const ballots = new Map(record.questions.map((question) => [question.id, question.ballot]))
  const names = React.useMemo(() => categoryNames(categories), [categories])

  const daysProblem = awardWhenProblem({ opensDate, opensTime, closesDate, closesTime })
  const opensReady = isAwardDay(opensDate) && isAwardClock(opensTime)
  /** The last closing time that was a real one, which is when voting ends until another is saved. */
  const closesAt = React.useRef({ date: award.closesDate, time: award.closesTime })
  const closesWrong = Boolean(daysProblem) && opensReady
  const questionsReady = questions.every((question) => question.title.trim().length > 0)
  const ready = title.trim().length > 0 && !daysProblem && questionsReady
  const why = !title.trim() ? "Give it a title to save" : daysProblem ? daysProblem : "Give every question a title to save"
  const auto = useAutoSave({
    value: { title, intro, status, opensDate, opensTime, closesDate, closesTime, endsVotingAt, questions },
    ready,
    message: getAwardErrorMessage,
    save: async (next) => {
      await saveAward({ id: award.id, ...next })
      onSaved()
      const standing = `${next.status}|${next.closesDate}|${next.closesTime}`
      if (standing === savedStanding.current) return
      savedStanding.current = standing
      onMoved()
    },
  })
  const address = useAddressPart({
    id: "vote-slug",
    saved: award.slug,
    save: async (slug) => {
      const saved = await saveAward({ id: award.id, slug })
      onSaved()
      return saved.slug
    },
    message: getAwardErrorMessage,
  })

  const publish = () => {
    const problem = awardPublishProblem(questions, started)
    if (problem) {
      setAskCategories(true)
      showErrorToast(problem)
      return
    }
    setAskCategories(false)
    setStatus("published")
  }
  const votingIsOpen = () =>
    status === "published" &&
    awardStage({ opensDate, opensTime, closesDate: closesAt.current.date, closesTime: closesAt.current.time }, record.timeZone, new Date()) === "open"
  const unpublish = () => (votingIsOpen() ? setAsking("unpublish") : setStatus("draft"))
  /** Whether this closing time has already gone while voting is open, so saving it would end the vote. */
  const endsVoting = (next: { date: string; time: string }) =>
    isAwardDay(next.date) &&
    isAwardClock(next.time) &&
    awardMoment(next.date, next.time) > awardMoment(opensDate, opensTime) &&
    votingIsOpen() &&
    awardStage({ opensDate, opensTime, closesDate: next.date, closesTime: next.time }, record.timeZone, new Date()) === "closed"
  const moveClosing = (next: { date: string; time: string }) => {
    setClosing(next)
    if (endsVoting(next)) return true
    setClosesDate(next.date)
    setClosesTime(next.time)
    // One that comes before voting opens is marked and never saved, so
    // voting still ends when it did.
    if (!awardWhenProblem({ opensDate, opensTime, closesDate: next.date, closesTime: next.time })) closesAt.current = next
    return false
  }
  const setQuestion = (id: string, patch: Partial<QuestionDraft>) =>
    setQuestions((was) => was.map((question) => (question.id === id ? { ...question, ...patch } : question)))
  const zone = timeZoneLabel(record.timeZone)
  const closingWords = useLastValue(
    asking === "close" ? `${formatEventClock(closing.time)} on ${formatEventDay(closing.date)}` : null
  )
  const stageLine = status === "draft" ? STATUS_LABELS.draft : STAGE_LABELS[record.stage]

  return (
    <RecordFrame
      avatar={<AwardIcon aria-hidden />}
      title={title.trim() || "Untitled award"}
      line={`${stageLine} · /awards/${address.address}`}
      hideLabel="Hide the award"
      actions={
        <>
          <RecordPreviewLink word="award" path={`/awards/${address.address}`} published={status === "published"} />
          <RecordMenu
            label="Award menu"
            groups={
              <PickGroup title="Award">
                <PickMenuRow
                  label="Status"
                  value={STATUS_LABELS[status]}
                  options={[
                    { value: "draft", label: "Draft" },
                    { value: "published", label: "Published" },
                  ]}
                  selected={status}
                  onPick={(value) => (value === "published" ? publish() : unpublish())}
                />
              </PickGroup>
            }
            actions={actions.map((action) => ({ ...action, disabled: busy }))}
          />
        </>
      }
      body={
        <>
          {record.results ? (
            <PanelCard storageId="vote-results" icon={<TrophyIcon />} title="Results" meta={record.voters ?? undefined}>
              <div className="grid gap-4">
                <p className="text-sm text-muted-foreground">
                  {record.voters === 1 ? "1 person voted." : `${record.voters ?? 0} people voted.`} The award's page shows the winners
                  and finalists in order, without these numbers.
                </p>
                {record.results.map((result) => {
                  const question = record.questions.find((row) => row.id === result.questionId)
                  return (
                    <div key={result.questionId} className="grid gap-1">
                      <h3 className="text-sm font-medium">{question?.title ?? "Question"}</h3>
                      {result.rows.length === 0 ? (
                        <p className="text-sm text-muted-foreground">No votes were counted.</p>
                      ) : (
                        <ol className="grid gap-1 text-sm">
                          {result.rows.map((row) => (
                            <li key={row.listingId} className="flex items-baseline justify-between gap-3">
                              <span className="min-w-0 truncate">
                                {row.title}
                                {row.place ? <span className="text-muted-foreground"> · {row.place === "winner" ? "Winner" : "Finalist"}</span> : null}
                              </span>
                              <span className="shrink-0 text-muted-foreground tabular-nums">
                                {row.votes} {plural(row.votes, "vote", "votes")}
                              </span>
                            </li>
                          ))}
                        </ol>
                      )}
                    </div>
                  )
                })}
              </div>
            </PanelCard>
          ) : null}
          <PanelCard storageId="vote-basics" icon={<AwardIcon />} title="The award" openWhen={!title.trim()}>
            <div className="grid gap-4">
              <div className="grid gap-2">
                <div className="flex items-center justify-between gap-2">
                  <FieldLabel htmlFor="vote-title">Title</FieldLabel>
                  <CharacterCount value={title} max={MAX_AWARD_TITLE} />
                </div>
                <Input id="vote-title" value={title} maxLength={MAX_AWARD_TITLE} aria-invalid={!title.trim()} onChange={(event) => setTitle(event.target.value)} />
              </div>
              <AddressPartBox
                part={address}
                title={title}
                disabled={started}
                hint={
                  started
                    ? "The part after /awards/ in the award's address. It stays as it is now that voting has started, because owners' posters point at it."
                    : "The part after /awards/ in the award's address. It is fixed once voting starts, because owners' posters point at it."
                }
              />
              <div className="grid gap-2">
                <div className="flex items-center justify-between gap-2">
                  <FieldLabel htmlFor="vote-intro" hint="A sentence or two at the top of the award's page and on its card on the Awards page.">
                    Intro
                  </FieldLabel>
                  <CharacterCount value={intro} max={MAX_AWARD_INTRO} />
                </div>
                <Textarea id="vote-intro" rows={3} maxLength={MAX_AWARD_INTRO} value={intro} onChange={(event) => setIntro(event.target.value)} />
              </div>
            </div>
          </PanelCard>
          <PanelCard storageId="vote-days" icon={<CalendarClockIcon />} title="Voting days" openWhen={Boolean(daysProblem)}>
            <div className="@container grid gap-4">
              <p className="text-sm text-muted-foreground">
                In the site's time zone, {zone}. Owners are emailed when voting opens and when the results are in.
              </p>
              {/* One box a line in the narrow panel, as the deal window's
                  days do; a day and its time side by side once it is wide. */}
              <div className="grid gap-3 @md:grid-cols-2 [&>div]:min-w-0">
                <div className="grid gap-2">
                  <FieldLabel htmlFor="vote-opens-day">Opens</FieldLabel>
                  <DatePicker
                    id="vote-opens-day"
                    short
                    value={dayForPicker(opensDate)}
                    disabled={started}
                    aria-invalid={!isAwardDay(opensDate)}
                    onChange={(date) => setOpensDate(dayFromPicker(date))}
                  />
                </div>
                <div className="grid gap-2">
                  <FieldLabel htmlFor="vote-opens-time">At</FieldLabel>
                  <Input
                    id="vote-opens-time"
                    type="time"
                    value={opensTime}
                    disabled={started}
                    aria-invalid={!isAwardClock(opensTime) || undefined}
                    onChange={(event) => setOpensTime(event.target.value)}
                  />
                </div>
                {opensReady ? null : (
                  <p className="text-xs text-destructive @md:col-span-2">{daysProblem}</p>
                )}
                <div className="grid gap-2">
                  <FieldLabel htmlFor="vote-closes-day">Closes</FieldLabel>
                  <DatePicker
                    id="vote-closes-day"
                    short
                    value={dayForPicker(closing.date)}
                    disabled={counted}
                    aria-invalid={closesWrong}
                    onChange={(date) => {
                      if (moveClosing({ ...closing, date: dayFromPicker(date) })) setAsking("close")
                    }}
                  />
                </div>
                <div className="grid gap-2">
                  <FieldLabel htmlFor="vote-closes-time">At</FieldLabel>
                  {/* Typing 10:30 over 20:00 passes through 01:00, so the question waits until the box is left. */}
                  <Input
                    id="vote-closes-time"
                    type="time"
                    value={closing.time}
                    disabled={counted}
                    aria-invalid={closesWrong || undefined}
                    aria-describedby={closesWrong ? "vote-closes-problem" : undefined}
                    onChange={(event) => moveClosing({ ...closing, time: event.target.value })}
                    onBlur={() => {
                      if (endsVoting(closing)) setAsking("close")
                    }}
                    onKeyDown={(event) => {
                      if (event.key !== "Enter") return
                      // Leaving can ask to end the voting, and the same key
                      // press would then answer it.
                      event.preventDefault()
                      event.currentTarget.blur()
                    }}
                  />
                </div>
                {closesWrong ? (
                  <p id="vote-closes-problem" className="text-xs text-destructive @md:col-span-2">
                    {daysProblem}
                  </p>
                ) : null}
              </div>
              {started && !counted ? (
                <p className="text-sm text-muted-foreground">Voting has started, so the opening time is fixed. Closing can still move.</p>
              ) : null}
            </div>
          </PanelCard>
          <PanelCard storageId="vote-questions" icon={<ListOrderedIcon />} title="Questions" meta={questions.length || undefined} openWhen={!questionsReady || askCategories}>
            <div className="grid gap-4">
              <p className="text-sm text-muted-foreground">
                {started
                  ? "Voting has started, so questions can be renamed but not added, taken away or pointed at another category."
                  : "Each question asks about one category. Its ballot is every published listing filed in that category, not the ones inside it."}
              </p>
              {questions.length === 0 ? <p className="text-sm text-muted-foreground">No questions yet.</p> : null}
              <ol className="grid gap-4">
                {questions.map((question, index) => {
                  const ballot = ballots.get(question.id)
                  const needsCategory = askCategories && !started && !question.categoryId
                  return (
                    <li key={question.id} className="grid gap-2">
                      <div className="flex items-center justify-between gap-2">
                        <FieldLabel htmlFor={`vote-question-${question.id}`}>Question {index + 1}</FieldLabel>
                        <CharacterCount value={question.title} max={MAX_AWARD_QUESTION_TITLE} className="ml-auto" />
                        {started ? null : (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="text-muted-foreground"
                            aria-label={`Remove question ${index + 1}${question.title.trim() ? `, ${question.title.trim()}` : ""}`}
                            onClick={() => setQuestions((was) => was.filter((row) => row.id !== question.id))}
                          >
                            Remove
                          </Button>
                        )}
                      </div>
                      <Input
                        id={`vote-question-${question.id}`}
                        value={question.title}
                        placeholder="Best patio"
                        maxLength={MAX_AWARD_QUESTION_TITLE}
                        aria-invalid={!question.title.trim()}
                        onChange={(event) => setQuestion(question.id, { title: event.target.value })}
                      />
                      <Select
                        value={question.categoryId ?? ""}
                        disabled={started}
                        onValueChange={(value) => setQuestion(question.id, { categoryId: value || null })}
                      >
                        <SelectTrigger
                          aria-label={`Category for question ${index + 1}`}
                          aria-invalid={needsCategory || undefined}
                          aria-describedby={question.categoryId || !(needsCategory || status === "published") ? undefined : `vote-question-${question.id}-category`}
                          className="w-full"
                        >
                          <SelectValue placeholder="Pick a category" />
                        </SelectTrigger>
                        <SelectContent>
                          {names.map((category) => (
                            <SelectItem key={category.id} value={category.id}>
                              {category.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      {question.categoryId ? null : needsCategory ? (
                        <p id={`vote-question-${question.id}-category`} className="text-xs text-destructive">
                          Pick a category
                        </p>
                      ) : status === "published" ? (
                        <p id={`vote-question-${question.id}-category`} className="text-xs text-muted-foreground">
                          {started ? "It has no category, so it is left off the award's page." : "Left off the award's page until it has a category."}
                        </p>
                      ) : null}
                      {question.categoryId && ballot !== undefined && question.categoryId === record.questions.find((row) => row.id === question.id)?.categoryId ? (
                        <p className="text-xs text-muted-foreground">
                          {ballot === 1 ? "1 place on the ballot now" : `${ballot} places on the ballot now`}
                        </p>
                      ) : null}
                    </li>
                  )
                })}
              </ol>
              {started || questions.length >= MAX_AWARD_QUESTIONS ? null : (
                <Button
                  type="button"
                  variant="outline"
                  className="w-fit"
                  onClick={() => setQuestions((was) => [...was, { id: crypto.randomUUID(), title: "", categoryId: null }])}
                >
                  <PlusIcon className="size-4" />
                  Add question
                </Button>
              )}
            </div>
          </PanelCard>
        </>
      }
      footer={
        <>
          <FooterState>
            <AutoSaveWords
              state={address.saving ? "saving" : auto.state}
              ready={ready && !address.problem}
              why={ready ? ADDRESS_WHY : why}
            />
            <span className="text-muted-foreground">
              · {questions.length} {plural(questions.length, "question", "questions")}
            </span>
          </FooterState>
          {status === "published" ? (
            <Button type="button" variant="outline" onClick={unpublish}>
              Unpublish
            </Button>
          ) : (
            <Button type="button" onClick={publish}>
              Publish
            </Button>
          )}
          <ConfirmDialog
            open={asking !== null}
            onOpenChange={(open) => {
              if (open) return
              // Cancel puts back the closing time voting still ends at. The
              // boxes can hold nothing by then, emptied on the way to this one.
              if (asking === "close") {
                setClosing(closesAt.current)
                setClosesDate(closesAt.current.date)
                setClosesTime(closesAt.current.time)
              }
              setAsking(null)
            }}
            title={
              <WrappedTitle>
                {asked === "unpublish" ? `Unpublish ${title.trim() || "this award"}?` : `End voting in ${title.trim() || "this award"} now?`}
              </WrappedTitle>
            }
            description={
              asked === "unpublish"
                ? "Voting is open. The award's page goes, and vote links people have not opened yet stop working. Votes already counted stay."
                : `${closingWords} has already gone, so voting ends now. The winners are picked and their owners are emailed, and the closing time can't be moved after that.`
            }
            confirmLabel={asked === "unpublish" ? "Unpublish" : "End voting"}
            onConfirm={() => {
              if (asking === "unpublish") {
                setStatus("draft")
              } else {
                setClosesDate(closing.date)
                setClosesTime(closing.time)
                setEndsVotingAt(awardMoment(closing.date, closing.time))
                closesAt.current = closing
              }
              setAsking(null)
            }}
          />
        </>
      }
    />
  )
}
