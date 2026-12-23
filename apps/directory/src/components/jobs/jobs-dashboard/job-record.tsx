import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import {
  BadgeCheckIcon,
  BotIcon,
  BriefcaseBusinessIcon,
  CalendarClockIcon,
  CalendarIcon,
  CalendarXIcon,
  ClockIcon,
  CopyIcon,
  DollarSignIcon,
  FileTextIcon,
  InfoIcon,
  ListIcon,
  MapPinIcon,
  MessageCircleQuestionIcon,
  SendIcon,
  ShapesIcon,
  SunIcon,
  Trash2Icon,
  TypeIcon,
  UserRoundIcon,
  UsersIcon,
} from "lucide-react"
import { toast } from "sonner"

import { FooterState, RecordFrame } from "@/components/crm/record-frame"
import { ListingCustomCards } from "@/components/directory/listing-custom-cards"
import { ListingPicker } from "@/components/directory/listing-picker"
import { ListingTypeChip } from "@/components/directory/listing-type-chip"
import { DetailNote } from "@/components/directory/listings-dashboard/detail-rows"
import {
  AutoSaveWords,
  PickGroup,
  RecordMenu,
  SavesWhenLeft,
  useAutoSave,
  type MenuAction,
} from "@/components/directory/listings-dashboard/section-parts"
import {
  PropertyBoxRow,
  PropertyButton,
  PropertyFact,
  PropertyMenuRow,
  PropertyRows,
  PropertyText,
  type PropertyTone,
} from "@/components/directory/property-rows"
import {
  JobApplyFields,
  JobExperienceFields,
  JobPayFields,
  JobQuestionFields,
  JobShiftTicks,
  JobStartFields,
} from "@/components/jobs/job-form-fields"
import { JobDescriptionField } from "@/components/jobs/job-description-field"
import { CharacterCount } from "@/components/shared/character-count"
import { PickRow, RowButton } from "@/components/shared/notes/pick-rows"
import { RecordPreviewLink } from "@/components/shared/record-preview-link"
import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { ErrorRow } from "@/components/ui/error-row"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { LoadingRow } from "@/components/ui/loading-row"
import { Textarea } from "@/components/ui/textarea"
import {
  answerJob,
  closeJobsNow,
  getJobErrorMessage,
  loadJob,
  publishDraftJob,
  saveJob,
  type JobForAdmin,
  type JobPatch,
} from "@/lib/api/jobs/jobs"
import type { JobKind } from "@/lib/api/jobs/kinds"
import { formCustomValues } from "@/lib/directory/custom-fields"
import { waitedText } from "@/lib/directory/listings-dashboard-page"
import { slugFromTitle } from "@/lib/directory/slugs"
import { formatDate } from "@/lib/format/format-time"
import { plural } from "@/lib/format/plural"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLoad } from "@/lib/hooks/use-load"
import { changedJobParts, jobDraft, readJobDraft, type JobDraft } from "@/lib/jobs/job-draft"
import {
  APPLY_BY_LABELS,
  applyHost,
  copyOfDetails,
  experienceText,
  JOB_CLOSE_REASON_LABELS,
  JOB_HOURS,
  JOB_HOURS_LABELS,
  JOB_PLACE_ADDRESS_MAX,
  JOB_PLACE_NAME_MAX,
  JOB_REVIEW_NOTE_MAX,
  JOB_STATUS_LABELS,
  JOB_TITLE_MAX,
  payText,
  publishProblem,
  readJobHours,
  shiftsText,
  startText,
} from "@/lib/jobs/job-fields"
import { jobDifferences } from "@/lib/jobs/job-lines"
import { focusRing } from "@/lib/layout/focus-ring"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

const NONE = "none"

/** What the list that owns the record does for it. */
export type JobRecordActions = {
  busy: boolean
  duplicate: () => void
  remove: () => void
  /** The record left the list showing: where it is now, or null when it is in none of the tabs. */
  moved: (to: { open: string; tab?: "closed" } | null) => Promise<void>
}

/**
 * One job on the right of the Jobs dashboard (task jobs/01, Part 1), in the
 * shell's record frame, its fields as lines the way an open listing's are.
 *
 * - **A draft, open or closed job** saves itself 700ms after the last change.
 * - **A job an owner sent** is read as it was sent, and the footer answers it.
 * - **An owner's change** shows only the lines that differ from the live job,
 *   was and now, and the footer answers that.
 */
export function JobRecord({
  jobId,
  title,
  kinds,
  actions,
  onSaved,
}: {
  jobId: string
  /** The row's name, for the header while the record is read. */
  title: string
  kinds: JobKind[]
  actions: JobRecordActions
  onSaved: () => void
}) {
  // Wrapped, so a job that is gone (an answer of null) is told apart from one
  // still being read.
  const read = useLoad(() => loadJob(jobId).then((record) => ({ record })), getJobErrorMessage, { keys: [jobId] })
  const record = read.data?.record
  if (!record) {
    return (
      <RecordFrame
        avatar={<BriefcaseBusinessIcon aria-hidden />}
        title={title}
        hideLabel="Hide the job"
        body={
          read.error ? (
            <ErrorRow message={read.error} onRetry={read.retry} />
          ) : read.data ? (
            <DetailNote>That job no longer exists.</DetailNote>
          ) : (
            <LoadingRow label="Opening the job…" />
          )
        }
      />
    )
  }
  return record.live ? (
    <ChangeRecord key={jobId} record={record} live={record.live} kinds={kinds} actions={actions} />
  ) : (
    <JobForm key={jobId} record={record} kinds={kinds} actions={actions} onSaved={onSaved} />
  )
}

function PlacePhoto({ url }: { url: string }) {
  return url ? <img src={url} alt="" className="size-6 rounded-md object-cover" /> : <BriefcaseBusinessIcon aria-hidden />
}

/** Reject and Approve, for a job or a change, with the window that asks for a note. */
function useAnswer(record: JobForAdmin, moved: JobRecordActions["moved"]) {
  const change = record.live !== null
  const [asking, setAsking] = React.useState(false)
  const [note, setNote] = React.useState("")
  const [run, busy] = useAsyncAction(getJobErrorMessage)
  const answer = (approve: boolean) =>
    void run(async () => {
      const { jobId, emailed } = await answerJob({ id: record.job.id, approve, note: approve ? undefined : note })
      setAsking(false)
      // Amber, not green, when the owner was not reached: the answer held, but it is not finished.
      if (!emailed) toast.warning(`${approve ? "Approved" : "Rejected"}, but the owner could not be emailed.`)
      await moved(approve ? { open: jobId } : null)
    })
  return {
    busy,
    reject: () => setAsking(true),
    approve: () => answer(true),
    window: (
      <Dialog open={asking} onOpenChange={(open) => !busy && setAsking(open)}>
        <DialogContent variant="admin" className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{change ? "Reject this change?" : "Reject this job?"}</DialogTitle>
            <DialogDescription>
              {change
                ? "The live job stays as it was. The owner is emailed."
                : "The owner is emailed, and can fix it and send it again."}
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <div className="grid gap-2">
              <div className="flex items-center justify-between gap-2">
                <FieldLabel htmlFor="job-review-note">Note to the owner (optional)</FieldLabel>
                <CharacterCount value={note} max={JOB_REVIEW_NOTE_MAX} />
              </div>
              <Textarea
                id="job-review-note"
                rows={4}
                maxLength={JOB_REVIEW_NOTE_MAX}
                value={note}
                disabled={busy}
                onChange={(event) => setNote(event.target.value)}
              />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={busy} onClick={() => setAsking(false)}>
              Cancel
            </Button>
            <Button type="button" variant="destructive" disabled={busy} onClick={() => answer(false)}>
              Reject
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    ),
  }
}

function sentAgo(since: Date | string | null) {
  if (!since) return "Sent today"
  const text = waitedText(since)
  return text === "Today" ? "Sent today" : `Sent ${text} ago`
}

function deleteAction(label: string, actions: JobRecordActions): MenuAction {
  return {
    label,
    icon: <Trash2Icon className="size-4" />,
    destructive: true,
    onSelect: actions.remove,
    disabled: actions.busy,
  }
}

/** Each changed line's icon, the same one the job's own line has. A site's own field gets the list icon. */
const CHANGE_ICONS: Record<string, React.ReactNode> = {
  Title: <TypeIcon />,
  Kind: <ShapesIcon />,
  Pay: <DollarSignIcon />,
  "Full or part time": <ClockIcon />,
  Shifts: <SunIcon />,
  "Experience needed": <BadgeCheckIcon />,
  "Start date": <CalendarIcon />,
  "How people apply": <SendIcon />,
  Link: <SendIcon />,
  "Applications go to": <SendIcon />,
  Question: <MessageCircleQuestionIcon />,
  "Question must be answered": <MessageCircleQuestionIcon />,
  "Open now": <InfoIcon />,
  "Uses AI to screen": <BotIcon />,
  Description: <FileTextIcon />,
}

/** Who sent a job or a change: their name, and their email to write back to (Part 1 of polish/16). */
function PostedByLine({ postedBy }: { postedBy: JobForAdmin["postedBy"] }) {
  if (!postedBy) return null
  return (
    <PropertyFact
      icon={<UserRoundIcon />}
      label="Posted by"
      value={
        <span className="grid min-w-0">
          {postedBy.name ? <span>{postedBy.name}</span> : null}
          <a
            href={`mailto:${postedBy.email}`}
            className={cn("w-fit rounded-sm underline underline-offset-2 hover:text-foreground", postedBy.name && "text-muted-foreground", focusRing)}
          >
            {postedBy.email}
          </a>
        </span>
      }
    />
  )
}

/** An owner's change to a live job: who sent it, then only the lines it would move. */
function ChangeRecord({
  record,
  live,
  kinds,
  actions,
}: {
  record: JobForAdmin
  live: NonNullable<JobForAdmin["live"]>
  kinds: JobKind[]
  actions: JobRecordActions
}) {
  const { job, sections } = record
  const answer = useAnswer(record, actions.moved)
  const differences = jobDifferences(live, job, kinds, sections)
  return (
    <>
      <RecordFrame
        avatar={<PlacePhoto url={job.place.image} />}
        title={live.title}
        line={`Change to a live job, ${job.place.name}`}
        hideLabel="Hide the change"
        actions={
          <>
            <RecordPreviewLink word="job" path={`/jobs/${live.slug}`} published={live.status !== "draft"} />
            <RecordMenu label="Change menu" actions={[deleteAction("Delete change", actions)]} />
          </>
        }
        bodyClassName="gap-3 pt-2"
        body={
          <>
            <PropertyRows>
              <PostedByLine postedBy={record.postedBy} />
              {differences.map((line) => (
                <PropertyFact
                  key={line.label}
                  icon={CHANGE_ICONS[line.label] ?? <ListIcon />}
                  label={line.label}
                  value={
                    <span className="grid min-w-0">
                      <span className="whitespace-pre-line text-muted-foreground line-through">
                        <span className="sr-only">Was: </span>
                        {line.was}
                      </span>
                      <span className="whitespace-pre-line">
                        <span className="sr-only">Now: </span>
                        {line.now}
                      </span>
                    </span>
                  }
                />
              ))}
            </PropertyRows>
            {differences.length ? null : <DetailNote>The live job already says all of this.</DetailNote>}
          </>
        }
        footer={
          <>
            <FooterState>
              <span className="text-muted-foreground">
                {sentAgo(job.submittedAt)}. The live job stays as it was, and the change adds no days.
              </span>
            </FooterState>
            <Button type="button" variant="outline" disabled={answer.busy} onClick={answer.reject}>
              Reject
            </Button>
            <Button type="button" disabled={answer.busy} onClick={answer.approve}>
              Approve the change
            </Button>
          </>
        }
      />
      {answer.window}
    </>
  )
}

/** Everything the open job saves by itself, as it is typed. */
type Form = JobDraft & { slug: string; listingId: string | null; placeName: string; placeAddress: string }

function JobForm({
  record,
  kinds,
  actions,
  onSaved,
}: {
  record: JobForAdmin
  kinds: JobKind[]
  actions: JobRecordActions
  onSaved: () => void
}) {
  const { job, sections, payRequired } = record
  const navigate = useNavigate()
  const editable = job.status === "draft" || job.status === "open" || job.status === "closed"

  const [form, setForm] = React.useState<Form>(() => {
    return {
      ...jobDraft(copyOfDetails(job)),
      customValues: formCustomValues(sections, job.customValues),
      slug: job.slug,
      listingId: job.place.listingId,
      placeName: record.typedPlace.name,
      placeAddress: record.typedPlace.address,
    }
  })
  const update = React.useCallback((patch: Partial<Form>) => setForm((current) => ({ ...current, ...patch })), [])
  /** The listing the place is, for its name and address. Null for a typed place. */
  const [listing, setListing] = React.useState(
    job.place.listingId ? { name: job.place.name, address: job.place.address } : null
  )
  const place = listing ?? { name: form.placeName.trim(), address: form.placeAddress.trim() }

  const { slug, listingId, placeName, placeAddress, ...draft } = form
  const read = readJobDraft(draft)
  const patch: JobPatch | null = read.details ? { ...read.details, slug, listingId, placeName, placeAddress } : null
  /** What the server last took. The first one is the record as it opened. */
  const saved = React.useRef(patch)

  // An open job is refused whole when something visitors need goes missing.
  const why =
    read.problem ??
    (job.status === "open" && read.details
      ? publishProblem({ ...read.details, placeName: place.name }, { payRequired })
      : null)

  const save = async (next: JobPatch) => {
    const changed = changedJobParts(saved.current ?? {}, next)
    if (!Object.keys(changed).length) return
    await saveJob(job.id, changed)
    saved.current = next
    onSaved()
  }
  const auto = useAutoSave({
    value: form,
    ready: !why,
    message: getJobErrorMessage,
    save: async () => {
      if (patch) await save(patch)
    },
  })

  const answer = useAnswer(record, actions.moved)
  const [run, busy] = useAsyncAction(getJobErrorMessage)
  const [writing, setWriting] = React.useState(false)
  const [closing, setClosing] = React.useState(false)

  const publish = () =>
    void run(async () => {
      if (why) throw new Error(why)
      // The last words typed go first, so what is published is what is on screen.
      if (patch) await save(patch)
      await publishDraftJob(job.id)
      await actions.moved({ open: job.id })
    })
  const close = () =>
    void run(async () => {
      await closeJobsNow([job.id])
      setClosing(false)
      await actions.moved({ open: job.id, tab: "closed" })
    })

  const fields = { idPrefix: "job", draft: form, update }
  const pay = read.details ? payText(read.details) : ""
  const kind = kinds.find((each) => each.id === form.kindId) ?? null
  const tone = (value: string): PropertyTone => (value ? "plain" : "empty")
  const words = (value: string) => (value ? <PropertyText>{value}</PropertyText> : "None")
  const onSite = form.applyBy === "form"
  const applyWords = onSite
    ? `${APPLY_BY_LABELS.form}${form.applyEmail ? `, to ${form.applyEmail}` : ""}`
    : `${APPLY_BY_LABELS.link}${form.applyUrl ? `, ${applyHost(form.applyUrl)}` : ""}`
  const applyMissing = onSite ? !form.applyEmail : !form.applyUrl

  /** A line with a small box behind it, or plain words on a job that waits for an answer. */
  const box = (
    look: { icon: React.ReactNode; label: string; value: React.ReactNode; tone?: PropertyTone },
    children: React.ReactNode
  ) => (editable ? <PropertyBoxRow {...look}>{children}</PropertyBoxRow> : <PropertyFact {...look} />)
  /** The same for a line whose choices drop at once. */
  const menu = (
    look: { icon: React.ReactNode; label: string; value: React.ReactNode; tone?: PropertyTone },
    choices: Pick<React.ComponentProps<typeof PropertyMenuRow>, "options" | "selected" | "onPick" | "empty">
  ) => (editable ? <PropertyMenuRow {...look} {...choices} /> : <PropertyFact {...look} />)

  const postedBy = record.postedBy?.name || record.postedBy?.email || (job.fromOwner ? "The owner" : "An admin")

  return (
    <>
      <RecordFrame
        avatar={<PlacePhoto url={job.place.image} />}
        title={form.title}
        line={`${JOB_STATUS_LABELS[job.status]}, ${place.name || "no employer yet"}`}
        hideLabel="Hide the job"
        onRename={
          editable
            ? async (name) => {
                if (name.length > JOB_TITLE_MAX) {
                  const long = `A title can hold ${JOB_TITLE_MAX} letters. This one has ${name.length}.`
                  showErrorToast(long)
                  // Thrown so the header's box stays open on what was typed.
                  throw new Error(long)
                }
                update({ title: name })
              }
            : undefined
        }
        actions={
          <>
            <RecordPreviewLink
              word="job"
              path={`/jobs/${slug}`}
              published={job.status === "open" || job.status === "closed"}
            />
            <RecordMenu
              label="Job menu"
              groups={
                <PickGroup title="The job">
                  {editable ? (
                    <PickRow label="Address part" value={slug}>
                      <div className="grid gap-2">
                        <FieldLabel
                          htmlFor="job-slug"
                          hint="The part after /jobs/ in the job's address. Changing it changes the address. Old links forward to the new one."
                        >
                          Address part
                        </FieldLabel>
                        {/* Never mid-word: a half-typed address would move the public page with every key. */}
                        <SavesWhenLeft
                          id="job-slug"
                          value={slug}
                          onSave={(next) => update({ slug: next.trim() || slugFromTitle(form.title) })}
                        />
                      </div>
                    </PickRow>
                  ) : (
                    <RowButton label="Address part" value={slug} disabled open={false} />
                  )}
                  <RowButton label="Posted by" value={postedBy} disabled open={false} />
                  <RowButton label="Status" value={JOB_STATUS_LABELS[job.status]} disabled open={false} />
                </PickGroup>
              }
              actions={[
                ...(editable
                  ? [{ label: "Duplicate", icon: <CopyIcon className="size-4" />, onSelect: actions.duplicate, disabled: actions.busy }]
                  : []),
                deleteAction("Delete job", actions),
              ]}
            />
          </>
        }
        bodyClassName="gap-3 pt-2"
        body={
          <>
            {record.sameJob ? <SameJobNote record={record} /> : null}
            {job.status === "refused" && job.reviewNote ? <DetailNote>You said: {job.reviewNote}</DetailNote> : null}
            {record.waitingChangeId ? (
              <DetailNote>The owner has sent a change to this job. It is under Waiting.</DetailNote>
            ) : null}
            <PropertyRows>
              {job.fromOwner ? <PostedByLine postedBy={record.postedBy} /> : null}
              {menu(
                {
                  icon: <ShapesIcon />,
                  label: "Kind",
                  value: kind ? <ListingTypeChip type={kind} /> : "None",
                  tone: kind ? "plain" : "empty",
                },
                {
                  options: [
                    ...kinds.map((each) => ({ value: each.id, label: <ListingTypeChip type={each} /> })),
                    ...(kinds.length ? [{ value: NONE, label: "No kind" }] : []),
                  ],
                  selected: form.kindId ?? NONE,
                  onPick: (next) => update({ kindId: next === NONE ? null : next }),
                  empty: "Make kinds in the Kinds row.",
                }
              )}
              {box(
                {
                  icon: <DollarSignIcon />,
                  label: "Pay",
                  value: read.problem && read.field === "pay" ? "Not finished" : pay ? words(pay) : payRequired ? "Missing" : "None",
                  tone: read.problem && read.field === "pay" ? "wrong" : pay ? "plain" : payRequired ? "missing" : "empty",
                },
                <JobPayFields {...fields} />
              )}
              {menu(
                {
                  icon: <ClockIcon />,
                  label: "Hours",
                  value: form.hours ? JOB_HOURS_LABELS[form.hours] : "None",
                  tone: tone(form.hours ?? ""),
                },
                {
                  options: [
                    ...JOB_HOURS.map((each) => ({ value: each, label: JOB_HOURS_LABELS[each] })),
                    { value: NONE, label: "Not said" },
                  ],
                  selected: form.hours ?? NONE,
                  onPick: (next) => update({ hours: readJobHours(next) }),
                }
              )}
              {box(
                { icon: <SunIcon />, label: "Shifts", value: words(shiftsText(form.shifts)), tone: tone(shiftsText(form.shifts)) },
                <JobShiftTicks {...fields} />
              )}
              {box(
                { icon: <BadgeCheckIcon />, label: "Experience", value: words(experienceText(form)), tone: tone(experienceText(form)) },
                <JobExperienceFields {...fields} />
              )}
              {box(
                { icon: <CalendarIcon />, label: "Starts", value: words(startText(form)), tone: tone(startText(form)) },
                <JobStartFields {...fields} />
              )}
              {box(
                {
                  icon: <MapPinIcon />,
                  label: "Place",
                  value: words([place.name, place.address].filter(Boolean).join(", ")),
                  tone: place.name ? "plain" : "missing",
                },
                <PlaceFields
                  listing={listing}
                  form={form}
                  update={update}
                  onListing={(next) => {
                    setListing(next)
                    update({ listingId: next?.id ?? null })
                  }}
                />
              )}
              {box(
                {
                  icon: <SendIcon />,
                  label: "Apply",
                  value: read.problem && read.field === "apply" ? "Not finished" : <PropertyText>{applyWords}</PropertyText>,
                  tone: read.problem && read.field === "apply" ? "wrong" : applyMissing ? "missing" : "plain",
                },
                <JobApplyFields {...fields} labels={APPLY_BY_LABELS} />
              )}
              {onSite
                ? box(
                    {
                      icon: <MessageCircleQuestionIcon />,
                      label: "Question",
                      value: words(form.question.trim() ? `${form.question.trim()}${form.questionRequired ? " (must answer)" : ""}` : ""),
                      tone: tone(form.question.trim()),
                    },
                    <JobQuestionFields {...fields} />
                  )
                : null}
              {menu(
                { icon: <InfoIcon />, label: "Open now", value: form.openNow ? "Yes" : "Not yet" },
                {
                  options: [
                    { value: "yes", label: "Yes" },
                    { value: "no", label: "Not yet" },
                  ],
                  selected: form.openNow ? "yes" : "no",
                  onPick: (next) => update({ openNow: next === "yes" }),
                }
              )}
              {menu(
                { icon: <BotIcon />, label: "AI screening", value: form.usesAi ? "Yes" : "No" },
                {
                  options: [
                    { value: "no", label: "No" },
                    { value: "yes", label: "Yes" },
                  ],
                  selected: form.usesAi ? "yes" : "no",
                  onPick: (next) => update({ usesAi: next === "yes" }),
                }
              )}
              {job.status === "open" && job.closesAt ? (
                <PropertyFact icon={<CalendarClockIcon />} label="Closes" value={formatDate(job.closesAt)} />
              ) : null}
              {job.status === "closed" && job.closedAt ? (
                <PropertyFact
                  icon={<CalendarXIcon />}
                  label="Closed"
                  value={`${formatDate(job.closedAt)}${job.closeReason ? `. ${JOB_CLOSE_REASON_LABELS[job.closeReason]}` : ""}`}
                />
              ) : null}
              {job.status === "open" || job.status === "closed" ? (
                job.applications ? (
                  <PropertyButton
                    icon={<UsersIcon />}
                    label="Applications"
                    value={`${job.applications.toLocaleString()} ${plural(job.applications, "person", "people")}`}
                    onClick={() => void navigate({ to: "/admin/jobs", search: { section: "applications", job: job.id } })}
                  />
                ) : (
                  <PropertyFact
                    icon={<UsersIcon />}
                    label="Applications"
                    value={onSite ? "Nobody yet" : "Taken on their site"}
                    tone="empty"
                  />
                )
              ) : null}
              {editable ? (
                <PropertyButton
                  icon={<FileTextIcon />}
                  label="Description"
                  value={words(form.description.trim())}
                  tone={tone(form.description.trim())}
                  aria-haspopup="dialog"
                  open={writing}
                  onClick={() => setWriting(true)}
                />
              ) : null}
            </PropertyRows>
            {editable ? null : (
              <section className="grid gap-1 text-sm">
                <h3 className="text-muted-foreground">Description</h3>
                <p className="whitespace-pre-line [overflow-wrap:anywhere]">{form.description.trim() || "None"}</p>
              </section>
            )}
            <div className="grid grid-cols-[minmax(0,1fr)]">
              {/* `inert` on a job that waits: it is answered as it was sent. */}
              <div inert={!editable} className="grid grid-cols-[minmax(0,1fr)]">
                <ListingCustomCards
                  noun="job"
                  sections={sections}
                  values={form.customValues}
                  onChange={(customValues) => update({ customValues })}
                />
              </div>
            </div>
          </>
        }
        footer={
          <>
            <FooterState>
              {editable ? (
                <AutoSaveWords state={auto.state} ready={!why} why={why ?? undefined} />
              ) : (
                <span className="text-muted-foreground">
                  {job.status === "waiting" ? sentAgo(job.submittedAt) : JOB_STATUS_LABELS[job.status]}
                </span>
              )}
            </FooterState>
            {job.status === "waiting" ? (
              <>
                <Button type="button" variant="outline" disabled={answer.busy} onClick={answer.reject}>
                  Reject
                </Button>
                <Button type="button" disabled={answer.busy} onClick={answer.approve}>
                  Approve and publish
                </Button>
              </>
            ) : job.status === "draft" ? (
              <Button type="button" disabled={busy} onClick={publish}>
                Publish
              </Button>
            ) : job.status === "open" ? (
              <Button type="button" variant="outline" disabled={busy} onClick={() => setClosing(true)}>
                Close job
              </Button>
            ) : null}
          </>
        }
      />
      {answer.window}
      <ConfirmDialog
        open={closing}
        onOpenChange={setClosing}
        title="Close this job?"
        description={closeJobsWords(1)}
        confirmLabel="Close job"
        loading={busy}
        onConfirm={close}
      />
      <Dialog open={writing} onOpenChange={setWriting}>
        <DialogContent variant="admin">
          <DialogHeader>
            <DialogTitle>{form.title}</DialogTitle>
            <DialogDescription>It saves itself as you type.</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <JobDescriptionField id="job-description" value={form.description} rows={14} onChange={(description) => update({ description })} />
          </DialogBody>
          <DialogFooter>
            <Button type="button" onClick={() => setWriting(false)}>
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

/** What closing does, said before it happens. Used by the open job and by Select. */
export function closeJobsWords(count: number) {
  return count === 1
    ? "It leaves the Jobs page straight away and takes no more applications. The people who applied stay for 90 days."
    : `All ${count} leave the Jobs page straight away and take no more applications. The people who applied stay for 90 days.`
}

/** "Harbour Table already has an open job called Line cook." with a way to it (Part 8). It only warns. */
function SameJobNote({ record }: { record: JobForAdmin }) {
  const navigate = useNavigate()
  const same = record.sameJob
  if (!same) return null
  return (
    <div role="note" className="grid justify-items-start gap-2 rounded-lg border p-3 text-sm">
      <p>
        {record.job.place.name} already has {same.status === "open" ? "an open" : "a waiting"} job called {same.title}.
      </p>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() =>
          void navigate({ to: "/admin/jobs", search: { tab: same.status === "open" ? undefined : "waiting", open: same.id } })
        }
      >
        Open it
      </Button>
    </div>
  )
}

/** One of the site's listings, whose name and address the job follows, or an employer typed by hand. */
function PlaceFields({
  listing,
  form,
  update,
  onListing,
}: {
  listing: { name: string; address: string } | null
  form: Form
  update: (patch: Partial<Form>) => void
  onListing: (listing: { id: string; name: string; address: string } | null) => void
}) {
  const [typedAddress, setTypedAddress] = React.useState<string | null>(null)
  if (listing) {
    return (
      <div className="grid gap-2">
        <p className="text-sm text-muted-foreground">
          {listing.name} is one of this site's listings. The job's page links to it and follows its name, address and photo.
        </p>
        <Button type="button" variant="outline" className="w-fit" onClick={() => onListing(null)}>
          Type a place instead
        </Button>
      </div>
    )
  }
  return (
    <div className="grid gap-4">
      <div className="grid gap-2">
        <div className="flex items-center justify-between gap-2">
          <FieldLabel htmlFor="job-place-name">Employer</FieldLabel>
          <CharacterCount value={form.placeName} max={JOB_PLACE_NAME_MAX} />
        </div>
        <Input
          id="job-place-name"
          maxLength={JOB_PLACE_NAME_MAX}
          value={form.placeName}
          onChange={(event) => update({ placeName: event.target.value })}
        />
      </div>
      <div className="grid gap-2">
        <div className="flex items-center justify-between gap-2">
          <FieldLabel htmlFor="job-place-address" hint="Google lists a job only when it knows which country it is in, so end it with the province and postal code.">
            Street address
          </FieldLabel>
          <CharacterCount value={typedAddress ?? form.placeAddress} max={JOB_PLACE_ADDRESS_MAX} />
        </div>
        {/* Never mid-word: each address saved is looked up on the map. */}
        <SavesWhenLeft
          id="job-place-address"
          maxLength={JOB_PLACE_ADDRESS_MAX}
          placeholder="790 Queen St W, Toronto, ON M6J 1G3"
          value={form.placeAddress}
          onType={setTypedAddress}
          onSave={(next) => update({ placeAddress: next })}
        />
      </div>
      <ListingPicker
        label="Pick a listing"
        inputId="job-place-listing-search"
        onPick={(picked) => onListing({ id: picked.id, name: picked.title, address: picked.address })}
      />
    </div>
  )
}
