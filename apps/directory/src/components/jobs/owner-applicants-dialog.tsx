import * as React from "react"
import { useRouter } from "@tanstack/react-router"
import { PaperclipIcon } from "lucide-react"
import { toast } from "sonner"

import { RefusalQuestion } from "@/components/directory/refusal-question"
import { WrappedTitle } from "@/components/directory/wrapped-title"
import { JobSelect } from "@/components/jobs/job-form-fields"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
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
import { LoadingRow } from "@/components/ui/loading-row"
import { getOwnerJobErrorMessage, loadMyApplicants, saveMyApplicantStage, type JobApplication } from "@/lib/api/jobs/owner"
import { formatDate } from "@/lib/format/format-time"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLoad } from "@/lib/hooks/use-load"
import { APPLICATION_KEEP_DAYS, notAFitWords, STAGE_LABELS, STAGES, type Stage } from "@/lib/jobs/application-fields"
import { resumeHref } from "@/lib/jobs/resume-files"

/**
 * Everybody who applied to one of the owner's jobs (task jobs/01, Parts 12
 * and 13), read when the window opens so it is never stale. The email about
 * an application links straight here, with the job in the page's address.
 */
export function OwnerApplicantsDialog({ jobId, onClose }: { jobId: string | undefined; onClose: () => void }) {
  const router = useRouter()
  const read = useLoad(
    async () => {
      if (!jobId) return null
      const found = await loadMyApplicants(jobId)
      if (!found) throw new Error("That job is not one of yours.")
      return found
    },
    getOwnerJobErrorMessage,
    { keys: [jobId] }
  )
  const [refusing, setRefusing] = React.useState<JobApplication | null>(null)
  const [run, busy] = useAsyncAction(getOwnerJobErrorMessage)
  // The window keeps the last job's people while it closes, and never shows them for the next one.
  const found = read.data && (!jobId || read.data.job.id === jobId) ? read.data : null

  const setStage = (application: JobApplication, stage: Stage, emailThem = false) =>
    void run(async () => {
      const { emailed } = await saveMyApplicantStage({
        jobId: application.jobId,
        applicationId: application.id,
        stage,
        emailThem,
      })
      setRefusing(null)
      read.retry()
      // Amber, as on the admin's side: the stage held, only the email did not go.
      if (emailThem && !emailed) toast.warning("Marked as Not a fit, but the email could not be sent.")
    })

  const close = () => {
    onClose()
    // Somebody may have applied while it was open, so the count beside the job is read again.
    void router.invalidate()
  }

  return (
    <Dialog open={Boolean(jobId)} onOpenChange={(open) => !open && close()}>
      <DialogContent variant="admin">
        <DialogHeader>
          <DialogTitle>
            {found ? <WrappedTitle>{`Applicants for ${found.job.title}`}</WrappedTitle> : "Applicants"}
          </DialogTitle>
          <DialogDescription>Kept until {APPLICATION_KEEP_DAYS} days after the job closes.</DialogDescription>
        </DialogHeader>
        <DialogBody>
          {found ? (
            <>
              {found.applicants.length ? (
                found.applicants.map((application) => (
                  <Applicant
                    key={application.id}
                    application={application}
                    busy={busy}
                    onStage={(stage) => {
                      if (stage === application.stage) return
                      if (stage === "not_a_fit") setRefusing(application)
                      else setStage(application, stage)
                    }}
                  />
                ))
              ) : (
                <p className="text-sm text-muted-foreground">Nobody has applied yet.</p>
              )}
              <p className="text-xs text-muted-foreground">
                People who applied never see these stages.
                {found.applicants.some((application) => application.resume)
                  ? " Nothing checks the résumé files for viruses, so open them with care."
                  : null}
              </p>
            </>
          ) : read.error ? (
            <ErrorRow message={read.error} onRetry={read.retry} />
          ) : (
            <LoadingRow label="Reading the applicants…" />
          )}
        </DialogBody>
        <DialogFooter>
          <Button type="button" onClick={close}>
            Done
          </Button>
        </DialogFooter>
        {/* Inside the window, so a click in the question isn't a click outside the window. */}
        {refusing ? (
          <RefusalQuestion
            name={refusing.name}
            label="Not a fit"
            words={notAFitWords({ title: refusing.jobTitle, placeName: refusing.placeName })}
            emailedAt={refusing.refusalSentAt}
            busy={busy}
            onClose={() => setRefusing(null)}
            onConfirm={(emailThem) => setStage(refusing, "not_a_fit", emailThem)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

function Applicant({
  application,
  busy,
  onStage,
}: {
  application: JobApplication
  busy: boolean
  onStage: (stage: Stage) => void
}) {
  const { resume } = application
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle className="wrap-anywhere">{application.name}</CardTitle>
        <CardDescription className="wrap-anywhere">
          <a
            href={`mailto:${application.email}?subject=${encodeURIComponent(`${application.jobTitle} at ${application.placeName}`)}`}
            className="underline underline-offset-2"
          >
            {application.email}
          </a>
          {` · ${formatDate(application.createdAt)}`}
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3 text-sm">
        {application.note ? <p className="whitespace-pre-line wrap-anywhere">{application.note}</p> : null}
        {application.question ? (
          <div className="grid gap-0.5">
            <p className="text-muted-foreground">{application.question}</p>
            <p className="wrap-anywhere">{application.answer || "Not answered"}</p>
          </div>
        ) : null}
        {resume ? (
          <Button asChild variant="outline" size="sm" className="w-fit max-w-full">
            <a href={resumeHref(application.id)}>
              <PaperclipIcon aria-hidden="true" />
              <span className="truncate">{resume.name}</span>
            </a>
          </Button>
        ) : null}
        <JobSelect
          id={`stage-${application.id}`}
          label="Stage"
          spokenLabel={`Stage for ${application.name}`}
          value={application.stage}
          options={STAGES.map((stage) => ({ value: stage, label: STAGE_LABELS[stage] }))}
          disabled={busy}
          onChange={(stage) => stage && onStage(stage)}
        />
        {application.stage === "not_a_fit" ? (
          <p className="text-xs text-muted-foreground">
            {application.refusalSentAt ? `Emailed ${formatDate(application.refusalSentAt)}` : "Not emailed"}
          </p>
        ) : null}
      </CardContent>
    </Card>
  )
}
