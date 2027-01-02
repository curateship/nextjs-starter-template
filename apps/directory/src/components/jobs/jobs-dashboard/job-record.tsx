import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import {
  BadgeCheckIcon,
  BotIcon,
  BriefcaseBusinessIcon,
  CalendarClockIcon,
  CalendarIcon,
  CalendarXIcon,
  CircleDotIcon,
  ClockIcon,
  DollarSignIcon,
  FileTextIcon,
  InfoIcon,
  ListIcon,
  MapPinIcon,
  MessageCircleQuestionIcon,
  MessageSquareTextIcon,
  SendIcon,
  ShapesIcon,
  SunIcon,
  TypeIcon,
  UsersIcon,
} from "lucide-react"

import { OpeningRecord, RecordFrame } from "@/components/crm/record-frame"
import { LastDayRow } from "@/components/directory/last-day-cell"
import { ListingCustomCards } from "@/components/directory/listing-custom-cards"
import { ListingPicker } from "@/components/directory/listing-picker"
import { ListingTypeChip } from "@/components/directory/listing-type-chip"
import { ADDRESS_WHY, PageAddressRow, useAddressPart } from "@/components/directory/listings-dashboard/address-part"
import { SavesWhenLeft } from "@/components/directory/listings-dashboard/section-parts"
import { MissingNotice } from "@/components/directory/missing-notice"
import { PostedByLines } from "@/components/directory/posted-by-line"
import { ViewsCard } from "@/components/directory/views-card"
import { JobDescriptionField } from "@/components/jobs/job-description-field"
import {
  JobApplyFields,
  JobExperienceFields,
  JobPayFields,
  JobQuestionFields,
  JobShiftTicks,
  JobStartFields,
} from "@/components/jobs/job-form-fields"
import { NewsletterPickLine } from "@/components/newsletters/newsletter-picks"
import { CharacterCount } from "@/components/shared/character-count"
import {
  PropertyBoxRow,
  PropertyButton,
  PropertyChange,
  PropertyFact,
  PropertyLong,
  PropertyMenuRow,
  PropertyRows,
  PropertySaveRow,
  type PropertyTone,
} from "@/components/shared/property-rows"
import { PropertyTextRow } from "@/components/shared/property-text-row"
import { RecordDetails } from "@/components/shared/record-details"
import { RecordNotice } from "@/components/shared/record-status"
import { type RecordAction, RecordFooter } from "@/components/shared/record-footer"
import { STATUS_DOT } from "@/components/shared/status-label"
import { pageAction, type RecordWork, useOpenForm } from "@/components/shared/three-panel/record-actions"
import { answerActions, type KeptNote, NoteBackCard, warnNotEmailed } from "@/components/shared/three-panel/request-answer"
import { Button } from "@/components/ui/button"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { answerJob, getJobErrorMessage, type JobForAdmin, type JobPatch, publishDraftJob, saveJob, type SiteJob } from "@/lib/api/jobs/jobs"
import type { JobKind } from "@/lib/api/jobs/kinds"
import { formCustomValues } from "@/lib/directory/custom-fields"
import { NO_KIND } from "@/lib/directory/listing-types"
import { waitedText } from "@/lib/format/waiting"
import { formatDate } from "@/lib/format/format-time"
import { plural } from "@/lib/format/plural"
import { useFormAutoSave } from "@/lib/hooks/use-auto-save"
import { useLoad } from "@/lib/hooks/use-load"
import { changedJobParts, type JobDraft, jobDraft, readJobDraft } from "@/lib/jobs/job-draft"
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
import { showErrorToast } from "@/lib/toast/error-toast"

const NONE = "none"

/** What the actions need to know of a job. */
export type ActionJob = Pick<SiteJob, "id" | "title" | "slug" | "status" | "changesJobId">

type JobRecordProps = {
  kinds: JobKind[]
  work: RecordWork
  /** What can be done to any job, the same from its row. */
  actionsOf: (job: ActionJob) => RecordAction[]
  /** The note being written back to the owner. */
  note: KeptNote
  onSaved: () => void
  /** It was approved or rejected, so it leaves Needs you and the next opens. */
  onAnswered: () => Promise<void>
}

/**
 * One job on the right of the Jobs dashboard (task jobs/01, Part 1).
 *
 * - **A draft, open or closed job** saves itself 700ms after the last change.
 * - **A job an owner sent** is read as it was sent, and the footer answers it.
 * - **An owner's change** shows only the lines that differ from the live job,
 *   was and now, and the footer answers that.
 */
export function JobRecord({
  jobId,
  title,
  read: readJob,
  onGone,
  ...rest
}: JobRecordProps & {
  jobId: string
  /** The row's name, for the header while the record is read. */
  title: string
  read: (id: string) => Promise<JobForAdmin | null>
  onGone: () => void
}) {
  const { version } = rest.work
  // Wrapped, so a job that is gone (an answer of null) is told apart from one
  // still being read.
  const read = useLoad(() => readJob(jobId).then((record) => ({ record, version })), getJobErrorMessage, { keys: [jobId, version] })
  const record = read.data?.record
  if (!record) {
    return (
      <OpeningRecord
        icon={<BriefcaseBusinessIcon aria-hidden />}
        title={title}
        noun="job"
        error={read.error}
        onRetry={read.retry}
        gone={Boolean(read.data)}
        onGone={onGone}
      />
    )
  }
  const key = `${jobId}-${read.data!.version}`
  return record.live ? (
    <ChangeRecord key={key} record={record} live={record.live} {...rest} />
  ) : (
    <JobForm key={key} record={record} {...rest} />
  )
}

function PlacePhoto({ url }: { url: string }) {
  return url ? <img src={url} alt="" className="size-6 rounded-md object-cover" /> : <BriefcaseBusinessIcon aria-hidden />
}

/** Reject and Approve, for a job or a change. The owner is emailed either way. */
function useAnswer({ job, live }: JobForAdmin, { work, note, onAnswered }: Pick<JobRecordProps, "work" | "note" | "onAnswered">) {
  const send = async (approve: boolean) => {
    const { emailed } = await answerJob({ id: job.id, approve, note: approve ? undefined : note.note })
    if (!emailed) warnNotEmailed()
    await onAnswered()
  }
  return answerActions({
    approve: { label: live ? "Approve the change" : "Approve and publish", short: "Approve", act: () => void work.run(() => send(true)) },
    reject: {
      title: live ? `Reject the change to ${live.title}?` : `Reject ${job.title}?`,
      description: live
        ? "The live job stays as it was. The owner is emailed your note."
        : "The owner is emailed your note, and can fix it and send it again.",
      work: () => send(false),
    },
    busy: work.busy,
    describeError: getJobErrorMessage,
  })
}

function sentAgo(since: Date | string | null) {
  if (!since) return "Sent today"
  const text = waitedText(since)
  return text === "Today" ? "Sent today" : `Sent ${text} ago`
}

/** Each changed line's icon, the same one the job's own line has. A site's own field gets the list icon. */
const CHANGE_ICONS: Record<string, React.ReactNode> = {
  Title: <TypeIcon />,
  Type: <ShapesIcon />,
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

/** An owner's change to a live job: who sent it, then only the lines it would move. */
function ChangeRecord({ record, live, ...rest }: JobRecordProps & { record: JobForAdmin; live: NonNullable<JobForAdmin["live"]> }) {
  const { job, sections } = record
  const { kinds, work, note, actionsOf } = rest
  const answer = useAnswer(record, rest)
  const differences = jobDifferences(live, job, kinds, sections)
  return (
    <RecordFrame
      avatar={<PlacePhoto url={job.place.image} />}
      title={live.title}
      line={["Change to a live job", job.place.name].filter(Boolean).join(" · ")}
      hideLabel="Hide the change"
      status={{ label: JOB_STATUS_LABELS.waiting, dot: STATUS_DOT.waiting }}
      body={
        <>
          <RecordDetails storageId="job-change-details">
            <PropertyRows>
              <PropertyFact
                icon={<CircleDotIcon />}
                label="Status"
                value={sentAgo(job.submittedAt)}
                tip="Approving publishes it. The live job stays as it was until then, and the change adds no days."
              />
              {differences.map((line) => (
                <PropertyChange key={line.label} icon={CHANGE_ICONS[line.label] ?? <ListIcon />} label={line.label} was={line.was} now={line.now} />
              ))}
              {differences.length ? null : <PropertyFact icon={<ListIcon />} label="Changes" value="The live job says all of it already" tone="empty" />}
              <PostedByLines postedBy={record.postedBy} />
            </PropertyRows>
          </RecordDetails>
          <NoteBackCard {...note} max={JOB_REVIEW_NOTE_MAX} onlyWithReject busy={work.busy} />
        </>
      }
      footer={
        <RecordFooter
          kind="job-change"
          defaults={[]}
          label="More for this change"
          actions={[
            ...answer,
            pageAction({ word: "job", path: `/jobs/${live.slug}`, published: live.status !== "draft" }),
            ...actionsOf({ ...job, title: live.title }),
          ]}
        />
      }
    />
  )
}

/** Everything the open job saves by itself, as it is typed. */
type Form = JobDraft & { listingId: string | null; placeName: string; placeAddress: string }

function JobForm({ record, kinds, work, actionsOf, note, onSaved, onAnswered }: JobRecordProps & { record: JobForAdmin }) {
  const { job, sections, payRequired } = record
  const navigate = useNavigate()
  const editable = job.status === "draft" || job.status === "open" || job.status === "closed"

  const [form, setForm] = React.useState<Form>(() => {
    return {
      ...jobDraft(copyOfDetails(job)),
      customValues: formCustomValues(sections, job.customValues),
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

  const { listingId, placeName, placeAddress, ...draft } = form
  const read = readJobDraft(draft)
  const patch: JobPatch | null = read.details ? { ...read.details, listingId, placeName, placeAddress } : null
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
  const auto = useFormAutoSave({
    value: form,
    ready: !why,
    describeError: getJobErrorMessage,
    save: async () => {
      if (patch) await save(patch)
    },
  })

  const address = useAddressPart({
    id: "job-slug",
    saved: job.slug,
    save: async (slug) => {
      const now = await saveJob(job.id, { slug })
      onSaved()
      return now.slug
    },
    message: getJobErrorMessage,
  })
  useOpenForm(work.openForm, job.id, auto.flush)
  const answer = useAnswer(record, { work, note, onAnswered })
  const [openRow, setOpenRow] = React.useState<"title" | "pay" | "apply" | "page-address" | null>(null)
  const rowState = (row: NonNullable<typeof openRow>) => ({
    open: openRow === row,
    onOpenChange: (open: boolean) => setOpenRow(open ? row : null),
  })
  /** The line that stops the save, for a click on why. */
  const stops = !form.title.trim() ? "title" : read.problem && (read.field === "pay" || read.field === "apply") ? read.field : null

  const publish = () => {
    if (why) {
      showErrorToast(why)
      if (stops) setOpenRow(stops)
      return
    }
    work.act(job.id, () => publishDraftJob(job.id))
  }

  const fields = { idPrefix: "job", draft: form, update }
  const pay = read.details ? payText(read.details) : ""
  const kind = kinds.find((each) => each.id === form.kindId) ?? null
  const tone = (value: string): PropertyTone => (value ? "plain" : "empty")
  const words = (value: string | null | undefined) => (value || "None")
  const onSite = form.applyBy === "form"
  const applyWords = onSite
    ? `${APPLY_BY_LABELS.form}${form.applyEmail ? `, to ${form.applyEmail}` : ""}`
    : `${APPLY_BY_LABELS.link}${form.applyUrl ? `, ${applyHost(form.applyUrl)}` : ""}`
  const applyMissing = onSite ? !form.applyEmail : !form.applyUrl

  /** A line with a small box behind it, or plain words on a job that waits for an answer. */
  const box = (
    look: { icon: React.ReactNode; label: string; value: React.ReactNode; tone?: PropertyTone; wide?: "writing" } & Partial<ReturnType<typeof rowState>>,
    children: React.ReactNode
  ) => {
    if (editable) return <PropertyBoxRow {...look}>{children}</PropertyBoxRow>
    const { icon, label, value, tone } = look
    return <PropertyFact icon={icon} label={label} value={value} tone={tone} />
  }
  /** The same for a line whose choices drop at once. */
  const menu = (
    look: { icon: React.ReactNode; label: string; value: React.ReactNode; tone?: PropertyTone },
    choices: Pick<React.ComponentProps<typeof PropertyMenuRow>, "options" | "selected" | "onPick" | "empty">
  ) => (editable ? <PropertyMenuRow {...look} {...choices} /> : <PropertyFact {...look} />)

  const always = actionsOf({ ...job, title: form.title, slug: address.address }).map((action) =>
    // Here it can say which line is missing, and go to it.
    action.tick === "publish" ? { ...action, act: publish } : action
  )

  return (
      <RecordFrame
        avatar={<PlacePhoto url={job.place.image} />}
        title={form.title}
        line={`${JOB_STATUS_LABELS[job.status]} · ${place.name || "No employer yet"}`}
        hideLabel="Hide the job"
        status={{
          label: JOB_STATUS_LABELS[job.status],
          dot: STATUS_DOT[job.status === "open" ? "live" : job.status === "waiting" || job.status === "unpaid" ? "waiting" : "quiet"],
        }}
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
        body={
          <>
            {record.sameJob ? <SameJobNote record={record} /> : null}
            {record.waitingChangeId ? (
              <RecordNotice onClick={() => void navigate({ to: "/admin/jobs", search: { tab: "waiting", open: record.waitingChangeId! } })}>
                A change is waiting
              </RecordNotice>
            ) : null}
            <MissingNotice lines={job.status === "open" && payRequired && !pay ? ["No pay"] : []} />
            <RecordDetails
              storageId="job-details"
              tabs={[
                {
                  key: "general",
                  name: "General",
                  openWhen: openRow === "title" || openRow === "page-address",
                  lines: (
            <PropertyRows>
              {editable ? (
                <PropertyTextRow
                  {...rowState("title")}
                  icon={<BriefcaseBusinessIcon />}
                  label="Name"
                  value={form.title}
                  wraps
                  shown={form.title.trim() ? undefined : "Missing"}
                  tone={form.title.trim() ? "plain" : "wrong"}
                  maxLength={JOB_TITLE_MAX}
                  onType={(title) => update({ title })}
                />
              ) : (
                <PropertyFact icon={<BriefcaseBusinessIcon />} label="Name" value={form.title} wraps />
              )}
              <PropertyFact
                icon={<CircleDotIcon />}
                label="Status"
                value={job.status === "waiting" ? sentAgo(job.submittedAt) : JOB_STATUS_LABELS[job.status]}
                tip={job.status === "waiting" ? "Approving publishes it." : undefined}
              />
              {menu(
                {
                  icon: <ShapesIcon />,
                  label: "Type",
                  value: kind ? <ListingTypeChip type={kind} /> : NO_KIND,
                  tone: kind ? "plain" : "empty",
                },
                {
                  options: [
                    ...kinds.map((each) => ({ value: each.id, label: <ListingTypeChip type={each} /> })),
                    ...(kinds.length ? [{ value: NONE, label: NO_KIND }] : []),
                  ],
                  selected: form.kindId ?? NONE,
                  onPick: (next) => update({ kindId: next === NONE ? null : next }),
                  empty: "Make a type first, under Job types on the left.",
                }
              )}
              {box(
                {
                  icon: <MapPinIcon />,
                  label: "Place",
                  value: [place.name, place.address].filter(Boolean).join(", ") || "Missing",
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
              {job.status === "open" && job.closesAt ? (
                <LastDayRow
                  icon={<CalendarClockIcon />}
                  label="Closes"
                  at={job.closesAt}
                  note="Only this job's day changes. It stays open until the end of it."
                  // Not one of the fields the record saves by itself.
                  onPick={(closesOn) => work.act(job.id, () => saveJob(job.id, { closesOn }))}
                />
              ) : null}
              {job.status === "closed" && job.closedAt ? (
                <PropertyFact
                  icon={<CalendarXIcon />}
                  label="Closed"
                  value={`${formatDate(job.closedAt)}${job.closeReason ? `. ${JOB_CLOSE_REASON_LABELS[job.closeReason]}` : ""}`}
                />
              ) : null}
              {editable ? (
                <PropertyBoxRow
                  icon={<FileTextIcon />}
                  label="Description"
                  value={words(form.description.trim())}
                  tone={tone(form.description.trim())}
                  wide="writing"
                >
                  <JobDescriptionField id="job-description" value={form.description} rows={14} onChange={(description) => update({ description })} />
                </PropertyBoxRow>
              ) : (
                <PropertyLong icon={<FileTextIcon />} label="Description">
                  {form.description.trim() || "None"}
                </PropertyLong>
              )}
              {job.status === "refused" && job.reviewNote ? (
                <PropertyLong icon={<MessageSquareTextIcon />} label="Your note">
                  {job.reviewNote}
                </PropertyLong>
              ) : null}
              {editable ? (
                <PageAddressRow
                  {...rowState("page-address")}
                  part={address}
                  title={form.title}
                  hint="The part after /jobs/ in the job's address. Changing it changes the address. Old links forward to the new one."
                />
              ) : null}
              {job.fromOwner ? <PostedByLines postedBy={record.postedBy} /> : null}
              <NewsletterPickLine kind="jobs" id={job.id} />
              {editable ? (
                <PropertySaveRow
                  state={address.saving ? "saving" : auto.state}
                  stopped={
                    why
                      ? { words: why, fix: () => setOpenRow(stops) }
                      : address.problem
                        ? { words: ADDRESS_WHY, fix: () => setOpenRow("page-address") }
                        : null
                  }
                />
              ) : null}
            </PropertyRows>
                  ),
                },
                {
                  key: "work",
                  name: "Work",
                  openWhen: openRow === "pay",
                  lines: (
            <PropertyRows>
              {box(
                {
                  icon: <DollarSignIcon />,
                  label: "Pay",
                  value: read.problem && read.field === "pay" ? "Not finished" : pay ? words(pay) : payRequired ? "Missing" : "None",
                  ...rowState("pay"),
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
                    { value: NONE, label: "None" },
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
            </PropertyRows>
                  ),
                },
                {
                  key: "applying",
                  name: "Applying",
                  openWhen: openRow === "apply",
                  lines: (
            <PropertyRows>
              {box(
                {
                  icon: <SendIcon />,
                  label: "Apply",
                  value: read.problem && read.field === "apply" ? "Not finished" : applyMissing ? "Missing" : applyWords,
                  ...rowState("apply"),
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
              {job.status === "open" || job.status === "closed" ? (
                job.applications ? (
                  <PropertyButton
                    icon={<UsersIcon />}
                    label="Applications"
                    value={`${job.applications.toLocaleString()} ${plural(job.applications, "person", "people")}`}
                    onClick={() => void navigate({ to: "/admin/jobs", search: { section: "applications", job: job.id } })}
                  />
                ) : (
                  <PropertyFact icon={<UsersIcon />} label="Applications" value={onSite ? "None" : "Taken on their site"} tone="empty" />
                )
              ) : null}
            </PropertyRows>
                  ),
                },
              ]}
            />
              {/* `inert` on a job that waits: it is answered as it was sent. */}
              <div inert={!editable} className="grid grid-cols-[minmax(0,1fr)]">
                <ListingCustomCards
                  noun="job"
                  sections={sections}
                  values={form.customValues}
                  onChange={(customValues) => update({ customValues })}
                />
              </div>
            {job.status === "waiting" ? (
              <NoteBackCard {...note} max={JOB_REVIEW_NOTE_MAX} onlyWithReject busy={work.busy} />
            ) : (
              <ViewsCard kind="job" id={job.id} />
            )}
          </>
        }
        footer={
          <RecordFooter
            // What waits has its own ticks, so Reject and Approve keep their words.
            kind={job.status === "waiting" ? "job-waiting" : "job"}
            defaults={job.status === "waiting" ? [] : ["publish", "close", "again", "page"]}
            label="More for this job"
            actions={[...(job.status === "waiting" ? answer : []), ...always]}
          />
        }
      />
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
    <RecordNotice
      onClick={() => void navigate({ to: "/admin/jobs", search: { tab: same.status === "open" ? undefined : "waiting", open: same.id } })}
    >
      {record.job.place.name} already has {same.status === "open" ? "an open" : "a waiting"} job called {same.title}
    </RecordNotice>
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
