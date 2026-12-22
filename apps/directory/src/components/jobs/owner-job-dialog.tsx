import * as React from "react"
import { useRouter } from "@tanstack/react-router"
import { Loader2Icon } from "lucide-react"

import { CustomFieldControl } from "@/components/directory/listing-custom-fields"
import {
  JobApplyFields,
  JobExperienceFields,
  JobPayFields,
  JobQuestionFields,
  JobSelect,
  JobShiftTicks,
  JobStartFields,
  JobTick,
} from "@/components/jobs/job-form-fields"
import { JobDescriptionField } from "@/components/jobs/job-description-field"
import { CharacterCount } from "@/components/shared/character-count"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { ErrorRow } from "@/components/ui/error-row"
import { FieldLabel } from "@/components/ui/field-label"
import { FormDialog } from "@/components/ui/form-dialog"
import { Input } from "@/components/ui/input"
import { LoadingRow } from "@/components/ui/loading-row"
import type { OwnedListing } from "@/lib/api/directory/claims"
import {
  getOwnerJobErrorMessage,
  loadMyJobForm,
  sendChangeToMyJob,
  sendJobForMyListing,
  type OwnerJob,
  type OwnerJobForm,
} from "@/lib/api/jobs/owner"
import { formCustomValues } from "@/lib/directory/custom-fields"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLoad } from "@/lib/hooks/use-load"
import { jobDraft, readJobDraft, type JobDraft } from "@/lib/jobs/job-draft"
import {
  emptyJobDetails,
  JOB_HOURS,
  JOB_HOURS_LABELS,
  JOB_TITLE_MAX,
  publishProblem,
  type ApplyBy,
} from "@/lib/jobs/job-fields"

const APPLY_LABELS: Record<ApplyBy, string> = { form: "On this site", link: "On our own site" }

/** What the window opens on: the job as it is, or the usual answers for a new one. */
function startOf(form: OwnerJobForm, job: OwnerJob | null): JobDraft {
  const details = job
    ? job.details
    : { ...emptyJobDetails(), hours: "full" as const, experience: "none" as const, startsAsap: true, applyEmail: form.email }
  return { ...jobDraft(details), customValues: formCustomValues(form.sections, details.customValues) }
}

/**
 * The owner's window for a new job, a change to a live one, or a fix to one
 * that was not approved (task jobs/01, Parts 3, 4 and 6). The place is always
 * their own listing, and nothing is public until the admin says so.
 */
export function OwnerJobDialog({
  open,
  listing,
  job,
  onClose,
}: {
  open: boolean
  listing: OwnedListing
  /** The job being changed or fixed, or null for a new one. */
  job: OwnerJob | null
  onClose: () => void
}) {
  const router = useRouter()
  const openKey = open ? (job?.id ?? "new") : null
  const [draft, setDraft] = React.useState<JobDraft | null>(null)
  const [startedWith, setStartedWith] = React.useState<JobDraft | null>(null)
  const [tried, setTried] = React.useState(false)
  const [run, busy] = useAsyncAction(getOwnerJobErrorMessage)

  // Read afresh each time the window opens, so a second job starts clean.
  const read = useLoad(
    async () => {
      if (!openKey) return null
      const form = await loadMyJobForm(listing.claimId)
      if (!form) throw new Error("You do not look after that listing any more.")
      return form
    },
    getOwnerJobErrorMessage,
    {
      keys: [openKey, listing.claimId],
      onLoad: (form) => {
        if (!form) return
        const start = startOf(form, job)
        setDraft(start)
        setStartedWith(start)
        setTried(false)
      },
    }
  )
  const [lastKey, setLastKey] = React.useState(openKey)
  if (lastKey !== openKey) {
    setLastKey(openKey)
    // Kept while it closes, so the window does not empty on its way out.
    if (openKey) setDraft(null)
  }

  const form = read.data
  const live = job?.status === "open"
  const update = (patch: Partial<JobDraft>) => setDraft((current) => (current ? { ...current, ...patch } : current))

  const send = () =>
    void run(async () => {
      if (!draft || !form) return
      setTried(true)
      const typed = readJobDraft(draft)
      const problem =
        typed.problem ?? publishProblem({ ...typed.details, placeName: listing.title }, { payRequired: form.payRequired })
      if (problem || !typed.details) throw new Error(problem ?? "")
      const result = job
        ? await sendChangeToMyJob(job.id, typed.details)
        : await sendJobForMyListing(listing.claimId, typed.details)
      if (!result.sent) throw new Error(result.problem)
      // Read again before the window closes, so the row is there when it does.
      await router.invalidate()
      onClose()
    })

  const dirty = JSON.stringify(draft) !== JSON.stringify(startedWith)
  return (
    <FormDialog open={open} dirty={draft !== null && dirty} busy={busy} onClose={onClose}>
      {(requestClose) => (
        <DialogContent variant="admin">
          <DialogHeader>
            <DialogTitle>{job ? `${live ? "Change" : "Fix"} ${job.details.title}` : "Add a job"}</DialogTitle>
            <DialogDescription>
              {live
                ? `At ${listing.title}. The live job stays as it is until the change is approved.`
                : `At ${listing.title}. It goes to ${listing.siteName}'s admin to approve.`}
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            {draft && form ? (
              <JobCards form={form} draft={draft} update={update} disabled={busy} tried={tried} />
            ) : read.error ? (
              <ErrorRow message={read.error} onRetry={read.retry} />
            ) : (
              <LoadingRow label="Opening the form…" />
            )}
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={busy} onClick={requestClose}>
              Cancel
            </Button>
            <Button type="button" disabled={busy || !draft} onClick={send}>
              {busy ? <Loader2Icon className="size-4 animate-spin" /> : null}
              Send for approval
            </Button>
          </DialogFooter>
        </DialogContent>
      )}
    </FormDialog>
  )
}

function FormCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">{children}</CardContent>
    </Card>
  )
}

function JobCards({
  form,
  draft,
  update,
  disabled,
  tried,
}: {
  form: OwnerJobForm
  draft: JobDraft
  update: (patch: Partial<JobDraft>) => void
  disabled: boolean
  tried: boolean
}) {
  const fields = { idPrefix: "owner-job", draft, update, disabled }
  const { customValues } = draft
  return (
    <>
      <FormCard title="The job">
        <div className="grid gap-2">
          <div className="flex items-center justify-between gap-2">
            <FieldLabel htmlFor="owner-job-title">Title</FieldLabel>
            <CharacterCount value={draft.title} max={JOB_TITLE_MAX} />
          </div>
          <Input
            id="owner-job-title"
            maxLength={JOB_TITLE_MAX}
            placeholder="Line cook"
            value={draft.title}
            disabled={disabled}
            aria-invalid={tried && !draft.title.trim()}
            onChange={(event) => update({ title: event.target.value })}
          />
        </div>
        {form.kinds.length ? (
          <JobSelect
            id="owner-job-kind"
            label="Kind of job"
            value={draft.kindId}
            options={form.kinds.map((kind) => ({ value: kind.id, label: kind.name }))}
            disabled={disabled}
            notSaid
            onChange={(kindId) => update({ kindId })}
          />
        ) : null}
        <JobDescriptionField
          id="owner-job-description"
          rows={7}
          value={draft.description}
          disabled={disabled}
          onChange={(description) => update({ description })}
        />
      </FormCard>
      <FormCard title="Pay">
        <JobPayFields
          {...fields}
          missing={tried && form.payRequired ? "Add the pay. A job can't be posted without it." : undefined}
        />
      </FormCard>
      <FormCard title="Hours and experience">
        <JobSelect
          id="owner-job-hours"
          label="Hours"
          value={draft.hours}
          options={JOB_HOURS.map((hours) => ({ value: hours, label: JOB_HOURS_LABELS[hours] }))}
          disabled={disabled}
          notSaid
          onChange={(hours) => update({ hours })}
        />
        <JobShiftTicks {...fields} />
        <JobExperienceFields {...fields} />
        <JobStartFields {...fields} />
      </FormCard>
      <FormCard title="How people apply">
        <JobApplyFields {...fields} labels={APPLY_LABELS} />
        {draft.applyBy === "form" ? <JobQuestionFields {...fields} /> : null}
      </FormCard>
      <FormCard title="What Ontario asks for">
        <JobSelect
          id="owner-job-open-now"
          label="Is this job open now?"
          value={draft.openNow ? "yes" : "no"}
          options={[
            { value: "yes", label: "Yes" },
            { value: "no", label: "Not yet" },
          ]}
          disabled={disabled}
          onChange={(answer) => update({ openNow: answer === "yes" })}
        />
        <JobTick
          id="owner-job-ai"
          label="We use AI to screen applicants"
          checked={draft.usesAi}
          disabled={disabled}
          onChange={(usesAi) => update({ usesAi })}
        />
      </FormCard>
      {form.sections
        .filter((section) => section.fields.length > 0)
        .map((section) => {
          const answers = customValues[section.slug] ?? {}
          return (
            <FormCard key={section.id} title={section.name}>
              {section.fields.map((field) => (
                <CustomFieldControl
                  key={field.id}
                  section={section}
                  field={field}
                  value={answers[field.key]}
                  disabled={disabled}
                  onChange={(next) =>
                    update({ customValues: { ...customValues, [section.slug]: { ...answers, [field.key]: next } } })
                  }
                />
              ))}
            </FormCard>
          )
        })}
    </>
  )
}
