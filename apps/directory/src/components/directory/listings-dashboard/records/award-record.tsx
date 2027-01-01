import * as React from "react"
import {
  AwardIcon,
  CalendarCheckIcon,
  CalendarClockIcon,
  CircleDotIcon,
  CircleHelpIcon,
  LinkIcon,
  ListOrderedIcon,
  PlusIcon,
  TextIcon,
  TrophyIcon,
} from "lucide-react"

import { OpeningRecord, RecordFrame } from "@/components/crm/record-frame"
import { DayTimeRow, dayTimeValue } from "@/components/directory/day-time-row"
import { ADDRESS_WHY, PageAddressRow, useAddressPart } from "@/components/directory/listings-dashboard/address-part"
import { CharacterCount } from "@/components/shared/character-count"
import { QuestionDropdown } from "@/components/shared/clicked-dropdown"
import { PanelCard } from "@/components/shared/panel-card"
import { PropertyBoxRow, PropertyFact, PropertyMenuRow, PropertyRows, PropertySaveRow } from "@/components/shared/property-rows"
import { PropertyTextRow } from "@/components/shared/property-text-row"
import { RecordDetails } from "@/components/shared/record-details"
import { type RecordAction, RecordFooter } from "@/components/shared/record-footer"
import { STATUS_DOT, type StatusTone } from "@/components/shared/status-label"
import { type RecordWork, useOpenForm } from "@/components/shared/three-panel/record-actions"
import { Button } from "@/components/ui/button"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { type AwardForEdit, type AwardSummary, getAwardErrorMessage, saveAward } from "@/lib/api/directory/awards"
import type { Category } from "@/lib/api/directory/categories"
import {
  awardMoment,
  awardPublishProblem,
  type AwardStage,
  awardStage,
  type AwardStatus,
  awardWhenProblem,
  isAwardClock,
  isAwardDay,
  MAX_AWARD_INTRO,
  MAX_AWARD_QUESTION_TITLE,
  MAX_AWARD_QUESTIONS,
  MAX_AWARD_TITLE,
} from "@/lib/directory/awards"
import { formatEventClock, formatEventDay, timeZoneLabel } from "@/lib/events/event-time"
import { plural } from "@/lib/format/plural"
import { useFormAutoSave } from "@/lib/hooks/use-auto-save"
import { useLoad } from "@/lib/hooks/use-load"
import { showErrorToast } from "@/lib/toast/error-toast"

const AWARD_STATUS_LABELS: Record<AwardStatus, string> = { draft: "Draft", published: "Published" }
export const AWARD_STATUS_OPTIONS = (["published", "draft"] as const).map((value) => ({ value, label: AWARD_STATUS_LABELS[value] }))
/** Where a published award stands, as the list's Status column says it. */
const STAGE_LABELS: Record<AwardStage, string> = { upcoming: "Coming up", open: "Voting now", closed: "Closed" }

const STAGE_TONES = { upcoming: "coming", open: "live", closed: "quiet" } as const

export function awardStatusWord(award: { status: AwardStatus; stage: AwardStage }) {
  return award.status === "draft" ? AWARD_STATUS_LABELS.draft : STAGE_LABELS[award.stage]
}

/** Its colour, in the list and as the dot on its record. */
export function awardTone(award: { status: AwardStatus; stage: AwardStage }): StatusTone {
  return award.status === "draft" ? "quiet" : STAGE_TONES[award.stage]
}

/** What taking an award down while its voting is open does. */
export const UNPUBLISH_OPEN = "Voting is open. The award's page goes, and vote links people have not opened yet stop working. Votes already counted stay."

/** What the actions need to know of an award. */
export type ActionAward = Pick<AwardSummary, "id" | "title" | "slug" | "status" | "stage">

type AwardRecordProps = {
  categories: Category[]
  work: RecordWork
  /** What can be done to any award, the same from its row. */
  actionsOf: (award: ActionAward) => RecordAction[]
  onSaved: () => void
}

/** One award on the right of the Listings dashboard: its lines, its questions, and the counts once voting has closed. */
export function AwardRecord({
  awardId,
  title,
  read: readAward,
  onGone,
  ...rest
}: AwardRecordProps & {
  awardId: string
  /** The row's name, for the header while the record is read. */
  title: string
  /** The row's own read, which a hover may have started already. */
  read: (id: string) => Promise<AwardForEdit | null>
  onGone: () => void
}) {
  const { version } = rest.work
  // Wrapped, so an award that is gone (an answer of null) is told apart from one still being read.
  const read = useLoad(() => readAward(awardId).then((record) => ({ record, version })), getAwardErrorMessage, { keys: [awardId, version] })
  const record = read.data?.record
  if (!record) {
    return (
      <OpeningRecord
        icon={<AwardIcon aria-hidden />}
        title={title}
        noun="award"
        error={read.error}
        onRetry={read.retry}
        gone={Boolean(read.data)}
        onGone={onGone}
      />
    )
  }
  return <AwardForm key={`${awardId}-${read.data!.version}`} record={record} onMoved={read.retry} {...rest} />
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
 * The award, saving itself 700ms after the last change. While voting is open,
 * a closing time that has already gone and Unpublish both ask first. Until the
 * answer, a past closing time stays out of what saves by itself (task
 * polish/21, Part 1).
 */
function AwardForm({
  record,
  categories,
  work,
  actionsOf,
  onSaved,
  onMoved,
}: AwardRecordProps & {
  record: AwardForEdit
  /** Its status or closing time was saved, so where voting stands is read again. */
  onMoved: () => void
}) {
  const award = record.award
  const started = record.started
  const counted = award.resultsAt !== null
  const [title, setTitle] = React.useState(award.title)
  const [intro, setIntro] = React.useState(award.intro)
  const [status, setStatus] = React.useState<AwardStatus>(award.status)
  const [opens, setOpens] = React.useState({ date: award.opensDate, time: award.opensTime })
  /** What saves. */
  const [closes, setCloses] = React.useState({ date: award.closesDate, time: award.closesTime })
  /** The closing time as its box shows it, which can hold one that has not been confirmed. */
  const [closing, setClosing] = React.useState(closes)
  const [endsVotingAt, setEndsVotingAt] = React.useState<string | null>(null)
  const [asking, setAsking] = React.useState<"close" | "unpublish" | null>(null)
  const [askCategories, setAskCategories] = React.useState(false)
  const [questions, setQuestions] = React.useState<QuestionDraft[]>(
    record.questions.map((question) => ({ id: question.id, title: question.title, categoryId: question.categoryId }))
  )
  /** The line that is open: one of the names below, or a question's id. */
  const [openRow, setOpenRow] = React.useState<string | null>(null)
  const rowState = (row: string) => ({ open: openRow === row, onOpenChange: (open: boolean) => setOpenRow(open ? row : null) })
  const savedStanding = React.useRef(`${award.status}|${award.closesDate}|${award.closesTime}`)
  const names = React.useMemo(() => categoryNames(categories), [categories])
  const nameOf = (id: string | null) => names.find((category) => category.id === id)?.name ?? null

  const when = { opensDate: opens.date, opensTime: opens.time, closesDate: closes.date, closesTime: closes.time }
  const daysProblem = awardWhenProblem(when)
  const opensReady = isAwardDay(opens.date) && isAwardClock(opens.time)
  /** The last closing time that was a real one, which is when voting ends until another is saved. */
  const closesAt = React.useRef({ date: award.closesDate, time: award.closesTime })
  const untitled = questions.find((question) => !question.title.trim())
  const ready = title.trim().length > 0 && !daysProblem && !untitled
  const auto = useFormAutoSave({
    value: { title, intro, status, ...when, endsVotingAt, questions },
    ready,
    describeError: getAwardErrorMessage,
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
    id: "award-slug",
    saved: award.slug,
    save: async (slug) => {
      const saved = await saveAward({ id: award.id, slug })
      onSaved()
      return saved.slug
    },
    message: getAwardErrorMessage,
  })
  useOpenForm(work.openForm, award.id, auto.flush)
  const stopped = !title.trim()
    ? { row: "title", words: "Give it a name to save" }
    : daysProblem
      ? { row: opensReady ? "closes" : "opens", words: opensReady ? "It closes before it opens" : "Finish when it opens" }
      : untitled
        ? { row: untitled.id, words: "Name every question to save" }
        : address.problem
          ? { row: "page-address", words: ADDRESS_WHY }
          : null

  const publish = () => {
    const problem = awardPublishProblem(questions, started)
    setAskCategories(Boolean(problem))
    if (problem) showErrorToast(problem)
    else setStatus("published")
  }
  const stageOf = (closesNow: { date: string; time: string }) =>
    awardStage({ opensDate: opens.date, opensTime: opens.time, closesDate: closesNow.date, closesTime: closesNow.time }, record.timeZone, new Date())
  const votingIsOpen = () => status === "published" && stageOf(closesAt.current) === "open"
  const unpublish = () => (votingIsOpen() ? setAsking("unpublish") : setStatus("draft"))
  /** Whether this closing time has already gone while voting is open, so saving it would end the vote. */
  const endsVoting = (next: { date: string; time: string }) =>
    isAwardDay(next.date) &&
    isAwardClock(next.time) &&
    awardMoment(next.date, next.time) > awardMoment(opens.date, opens.time) &&
    votingIsOpen() &&
    stageOf(next) === "closed"
  const moveClosing = (next: { date: string; time: string }) => {
    setClosing(next)
    if (endsVoting(next)) return true
    setCloses(next)
    // One that comes before voting opens is marked and never saved, so
    // voting still ends when it did.
    if (!awardWhenProblem({ ...when, closesDate: next.date, closesTime: next.time })) closesAt.current = next
    return false
  }
  const askToClose = () => {
    setOpenRow(null)
    setAsking("close")
  }
  const setQuestion = (id: string, patch: Partial<QuestionDraft>) =>
    setQuestions((was) => was.map((question) => (question.id === id ? { ...question, ...patch } : question)))

  const name = title.trim() || "Untitled award"
  const zone = timeZoneLabel(record.timeZone)
  const word = awardStatusWord({ status, stage: record.stage })
  const actions = actionsOf({ id: award.id, title: name, slug: address.address, status, stage: record.stage }).map((action) =>
    // Saved with the rest of the form. Here a refusal opens the questions it needs.
    action.tick === "publish" ? { ...action, view: undefined, act: status === "published" ? unpublish : publish } : action
  )

  return (
    <>
      <RecordFrame
        avatar={<AwardIcon aria-hidden />}
        title={name}
        line={`${word} · ${questions.length} ${plural(questions.length, "question", "questions")}`}
        onRename={async (next) => setTitle(next.slice(0, MAX_AWARD_TITLE))}
        hideLabel="Hide the award"
        status={{ label: status === "published" ? `Published, ${word.toLowerCase()}` : word, dot: STATUS_DOT[awardTone({ status, stage: record.stage })] }}
        body={
          <>
            <RecordDetails storageId="award-details">
              <PropertyRows>
                <PropertyTextRow
                  {...rowState("title")}
                  icon={<AwardIcon />}
                  label="Name"
                  value={title}
                  shown={title.trim() ? undefined : "Missing"}
                  tone={title.trim() ? "plain" : "wrong"}
                  maxLength={MAX_AWARD_TITLE}
                  counted
                  onType={setTitle}
                />
                <PropertyMenuRow
                  icon={<CircleDotIcon />}
                  label="Status"
                  value={status === "published" ? `Published, ${word.toLowerCase()}` : word}
                  options={AWARD_STATUS_OPTIONS}
                  selected={status}
                  onPick={(next) => (next === "published" ? publish() : unpublish())}
                />
                {started ? (
                  <PropertyFact
                    icon={<CalendarClockIcon />}
                    label="Opened"
                    value={dayTimeValue(opens.date, opens.time)}
                    tip="Voting has started, so the opening time is fixed. Closing can still move until the results are in."
                  />
                ) : (
                  <DayTimeRow
                    {...rowState("opens")}
                    id="award-opens"
                    icon={<CalendarClockIcon />}
                    label="Opens"
                    tip={`In the site's time zone, ${zone}. Owners are emailed when voting opens and when the results are in.`}
                    date={opens.date}
                    time={opens.time}
                    empty="Missing"
                    tone={opensReady ? "plain" : "wrong"}
                    problem={opensReady ? undefined : (daysProblem ?? undefined)}
                    onDate={(date) => setOpens({ ...opens, date })}
                    onTime={(time) => setOpens({ ...opens, time })}
                  />
                )}
                {counted ? (
                  <PropertyFact
                    icon={<CalendarCheckIcon />}
                    label="Closed"
                    value={dayTimeValue(closes.date, closes.time)}
                    tip="The results are in, so the time it closed stays as it is."
                  />
                ) : (
                  <DayTimeRow
                    {...rowState("closes")}
                    id="award-closes"
                    icon={<CalendarCheckIcon />}
                    label="Closes"
                    tip={`In the site's time zone, ${zone}. The winners are picked then, and their owners are emailed.`}
                    date={closing.date}
                    time={closing.time}
                    empty="Missing"
                    tone={daysProblem && opensReady ? "wrong" : "plain"}
                    problem={daysProblem && opensReady ? daysProblem : undefined}
                    onDate={(date) => {
                      if (moveClosing({ ...closing, date })) askToClose()
                    }}
                    onTime={(time) => moveClosing({ ...closing, time })}
                    onLeaveTime={() => {
                      if (endsVoting(closing)) askToClose()
                    }}
                  />
                )}
                <PropertyTextRow
                  icon={<TextIcon />}
                  label="Intro"
                  value={intro}
                  tip="A sentence or two at the top of the award's page and on its card on the Awards page."
                  multiline
                  maxLength={MAX_AWARD_INTRO}
                  counted
                  onType={setIntro}
                />
                {started ? (
                  <PropertyFact
                    icon={<LinkIcon />}
                    label="Page address"
                    value={address.address}
                    tip="It stays as it is now that voting has started, because owners' posters point at it."
                  />
                ) : (
                  <PageAddressRow
                    {...rowState("page-address")}
                    part={address}
                    title={title}
                    hint="The part after /awards/ in the award's address. It is fixed once voting starts, because owners' posters point at it."
                  />
                )}
                <PropertySaveRow
                  state={address.saving ? "saving" : auto.state}
                  stopped={stopped ? { words: stopped.words, fix: () => setOpenRow(stopped.row) } : null}
                />
              </PropertyRows>
            </RecordDetails>
            <PanelCard
              storageId="award-questions"
              icon={<ListOrderedIcon />}
              title="Questions"
              meta={questions.length || undefined}
              tip={
                started
                  ? "Voting has started, so questions can be renamed but not added, taken away or pointed at another category."
                  : "Each question asks about one category. Its ballot is every published listing filed in that category, not the ones inside it."
              }
              openWhen={Boolean(untitled) || askCategories}
            >
              {questions.length === 0 ? (
                <p className="text-sm text-muted-foreground">None yet. Each one asks about a category, like Best patio.</p>
              ) : (
                <PropertyRows>
                  {questions.map((question, index) => (
                    <QuestionRow
                      key={question.id}
                      {...rowState(question.id)}
                      question={question}
                      number={index + 1}
                      saved={record.questions.find((row) => row.id === question.id)}
                      category={nameOf(question.categoryId)}
                      categories={names}
                      started={started}
                      published={status === "published"}
                      asked={askCategories}
                      onChange={(patch) => setQuestion(question.id, patch)}
                      onRemove={() => {
                        setOpenRow(null)
                        setQuestions((was) => was.filter((row) => row.id !== question.id))
                      }}
                    />
                  ))}
                </PropertyRows>
              )}
              {started || questions.length >= MAX_AWARD_QUESTIONS ? null : (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="w-fit"
                  onClick={() => {
                    const id = crypto.randomUUID()
                    setQuestions((was) => [...was, { id, title: "", categoryId: null }])
                    setOpenRow(id)
                  }}
                >
                  <PlusIcon className="size-4" />
                  Add question
                </Button>
              )}
            </PanelCard>
            {record.results ? (
              <PanelCard
                storageId="award-results"
                icon={<TrophyIcon />}
                title="Results"
                meta={`${(record.voters ?? 0).toLocaleString("en-US")} ${plural(record.voters ?? 0, "voter", "voters")}`}
                tip="The award's page shows the winners and finalists in order, without these numbers."
              >
                <Results record={record} />
              </PanelCard>
            ) : null}
          </>
        }
        footer={<RecordFooter kind="award" defaults={["publish", "page"]} label="More for this award" actions={actions} />}
      />
      <QuestionDropdown
        open={asking !== null}
        onOpenChange={(open) => {
          if (open) return
          // Cancel puts back the closing time voting still ends at. The box
          // can hold nothing by then, emptied on the way to this one.
          if (asking === "close") {
            setClosing(closesAt.current)
            setCloses(closesAt.current)
          }
          setAsking(null)
        }}
        title={asking === "unpublish" ? `Unpublish ${name}?` : `End voting in ${name} now?`}
        description={
          asking === "unpublish"
            ? UNPUBLISH_OPEN
            : asking === "close"
              ? `${formatEventClock(closing.time)} on ${formatEventDay(closing.date)} has already gone, so voting ends now. The winners are picked and their owners are emailed, and the closing time can't be moved after that.`
              : null
        }
        confirmLabel={asking === "unpublish" ? "Unpublish" : "End voting"}
        onConfirm={() => {
          if (asking === "unpublish") setStatus("draft")
          else {
            setCloses(closing)
            setEndsVotingAt(awardMoment(closing.date, closing.time))
            closesAt.current = closing
          }
          setAsking(null)
        }}
      />
    </>
  )
}

/** One question as a line: its title, and the category it asks about. The box behind it holds both. */
function QuestionRow({
  question,
  number,
  saved,
  category,
  categories,
  started,
  published,
  asked,
  onChange,
  onRemove,
  ...row
}: {
  question: QuestionDraft
  number: number
  /** The question as it was read, with how many places are on its ballot. */
  saved: AwardForEdit["questions"][number] | undefined
  category: string | null
  categories: { id: string; name: string }[]
  /** Voting has started, so only the words can change. */
  started: boolean
  published: boolean
  /** Publish was refused for want of a category. */
  asked: boolean
  onChange: (patch: Partial<QuestionDraft>) => void
  onRemove: () => void
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const titled = question.title.trim()
  const needsCategory = asked && !started && !question.categoryId
  const fieldId = `award-question-${question.id}`
  const note = question.categoryId
    ? saved && saved.categoryId === question.categoryId
      ? `${saved.ballot.toLocaleString("en-US")} ${plural(saved.ballot, "place", "places")} on the ballot now.`
      : null
    : needsCategory
      ? "Pick a category"
      : published
        ? started
          ? "It has no category, so it is left off the award's page."
          : "Left off the award's page until it has a category."
        : null
  return (
    <PropertyBoxRow
      {...row}
      icon={<CircleHelpIcon />}
      label={titled || `Question ${number}`}
      value={titled ? (category ?? "No category") : "No name"}
      tone={!titled || needsCategory ? "wrong" : category ? "plain" : "missing"}
    >
      <div className="grid gap-2">
        <div className="flex items-center justify-between gap-2">
          <FieldLabel htmlFor={fieldId}>Question {number}</FieldLabel>
          <CharacterCount value={question.title} max={MAX_AWARD_QUESTION_TITLE} />
        </div>
        <Input
          id={fieldId}
          autoFocus
          value={question.title}
          placeholder="Best patio"
          maxLength={MAX_AWARD_QUESTION_TITLE}
          aria-invalid={!titled}
          onChange={(event) => onChange({ title: event.target.value })}
        />
      </div>
      <div className="grid gap-2">
        <FieldLabel htmlFor={`${fieldId}-category`}>Category</FieldLabel>
        {started ? (
          <p id={`${fieldId}-category`} className="text-sm">
            {category ?? "None"}
          </p>
        ) : (
          <Select value={question.categoryId ?? ""} onValueChange={(value) => onChange({ categoryId: value || null })}>
            <SelectTrigger
              id={`${fieldId}-category`}
              aria-invalid={needsCategory || undefined}
              aria-describedby={note ? `${fieldId}-note` : undefined}
              className="h-8 w-full"
            >
              <SelectValue placeholder="Pick a category" />
            </SelectTrigger>
            <SelectContent>
              {categories.map((each) => (
                <SelectItem key={each.id} value={each.id}>
                  {each.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        {note ? (
          <p id={`${fieldId}-note`} className={needsCategory ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>
            {note}
          </p>
        ) : null}
      </div>
      {started ? null : (
        <Button type="button" variant="outline" size="sm" className="w-fit text-destructive" onClick={onRemove}>
          Remove question
        </Button>
      )}
    </PropertyBoxRow>
  )
}

/** Each question's places, most votes first. */
function Results({ record }: { record: AwardForEdit }) {
  return record.results!.map((result) => (
    <div key={result.questionId} className="grid gap-1">
      <h3 className="text-sm font-medium">{record.questions.find((row) => row.id === result.questionId)?.title ?? "Question"}</h3>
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
                {row.votes.toLocaleString("en-US")} {plural(row.votes, "vote", "votes")}
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  ))
}
