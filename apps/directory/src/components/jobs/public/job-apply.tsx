import * as React from "react"
import { ExternalLinkIcon, Loader2Icon, PaperclipIcon } from "lucide-react"

import { FieldProblem } from "@/components/directory/public/field-problem"
import { AskAboutJob } from "@/components/jobs/public/ask-about-job"
import { CharacterCount } from "@/components/shared/character-count"
import { HumanCheck, type HumanCheckHandle } from "@/components/shell/human-check"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { getApplyErrorMessage, sendApplication, type PublicJob } from "@/lib/api/jobs/public"
import { useKnownVisitor } from "@/lib/hooks/use-known-visitor"
import {
  APPLICANT_ANSWER_MAX,
  APPLICANT_EMAIL_MAX,
  APPLICANT_NAME_MAX,
  APPLICANT_NOTE_MAX,
  APPLICATION_KEEP_DAYS,
  applicationProblems,
  APPLY_TRAP,
  type ApplicationInput,
  type ApplicationProblems,
} from "@/lib/jobs/application-fields"
import { applyHost } from "@/lib/jobs/job-fields"
import { RESUME_ACCEPT, resumeProblem } from "@/lib/jobs/resume-files"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"

const EMPTY: ApplicationInput = { name: "", email: "", note: "", answer: "" }

/**
 * The box beside an open job (task jobs/01, Parts 9 to 11 and 15): the site's
 * own form, or a button to the employer's page, and "Ask about this job" under
 * either. A closed job has no box at all.
 */
export function JobApply({
  job,
  takesResumes,
  humanCheckSiteKey,
}: {
  job: PublicJob
  takesResumes: boolean
  humanCheckSiteKey: string | null
}) {
  const [sent, setSent] = React.useState<{ mailed: boolean } | null>(null)
  if (sent) {
    return (
      <Card>
        <CardHeader>
          <CardTitle role="status">Your application is sent</CardTitle>
        </CardHeader>
        <CardContent className="text-sm">
          {job.placeName} will reply to you by email.
          {sent.mailed ? " We also sent you a short email to say it arrived." : null}
        </CardContent>
      </Card>
    )
  }
  const ask = <AskAboutJob job={job} humanCheckSiteKey={humanCheckSiteKey} />
  return (
    <Card>
      <CardHeader>
        <CardTitle className="wrap-anywhere">Apply to {job.placeName}</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">
        {job.applyBy === "link" ? (
          <>
            <p className="text-sm">{job.placeName} takes applications on its own site.</p>
            <div className="grid gap-2">
              <Button asChild>
                <a href={job.applyUrl} target="_blank" rel="noopener noreferrer nofollow">
                  Apply on their site
                  <ExternalLinkIcon aria-hidden="true" />
                </a>
              </Button>
              <p className="text-xs text-muted-foreground wrap-anywhere">Opens {applyHost(job.applyUrl)}</p>
            </div>
          </>
        ) : (
          <ApplyForm
            job={job}
            takesResumes={takesResumes}
            humanCheckSiteKey={humanCheckSiteKey}
            onSent={setSent}
          />
        )}
      </CardContent>
      {/* A full-width line under the card's content, as a listing's
          "Message the owner" is: it lights up across the whole card. */}
      <div className="grid grid-cols-[minmax(0,1fr)]">{ask}</div>
    </Card>
  )
}

function ApplyForm({
  job,
  takesResumes,
  humanCheckSiteKey,
  onSent,
}: {
  job: PublicJob
  takesResumes: boolean
  humanCheckSiteKey: string | null
  onSent: (sent: { mailed: boolean }) => void
}) {
  const [values, setValues] = React.useState(EMPTY)
  useKnownVisitor(({ name, email }) =>
    setValues((was) => ({ ...was, name: was.name || name, email: was.email || email }))
  )
  const [resume, setResume] = React.useState<File | null>(null)
  const [trap, setTrap] = React.useState("")
  const [tried, setTried] = React.useState(false)
  /** The boxes left at least once: each is checked as it is left, and all of them on Send. */
  const [left, setLeft] = React.useState<ReadonlySet<string>>(new Set())
  /** What the server said about a box, until that box is typed in again. */
  const [refused, setRefused] = React.useState<ApplicationProblems>({})
  const [sending, setSending] = React.useState(false)
  const humanCheck = React.useRef<HumanCheckHandle>(null)

  const checked = applicationProblems(values, job)
  const problems: ApplicationProblems = {
    ...Object.fromEntries(Object.entries(checked).filter(([name]) => tried || left.has(name))),
    // Only what the server did say: a box typed in since holds nothing, and must not hide its own check.
    ...Object.fromEntries(Object.entries(refused).filter(([, words]) => words)),
  }
  const set = (box: keyof ApplicationInput) => (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { value } = event.target
    setValues((was) => ({ ...was, [box]: value }))
    setRefused((was) => ({ ...was, [box]: undefined }))
  }
  const box = (name: "name" | "email" | "answer") => ({
    id: `apply-${name}`,
    value: values[name],
    disabled: sending,
    onChange: set(name),
    onBlur: () => setLeft((was) => (was.has(name) ? was : new Set(was).add(name))),
    "aria-invalid": Boolean(problems[name]),
    "aria-describedby": problems[name] ? `apply-${name}-problem` : undefined,
  })

  async function send() {
    dismissErrorToast()
    setTried(true)
    setRefused({})
    const wrong = Object.keys(applicationProblems(values, job))[0]
    if (wrong) {
      document.getElementById(`apply-${wrong}`)?.focus()
      return
    }
    setSending(true)
    try {
      const token = humanCheckSiteKey ? await humanCheck.current?.getToken() : undefined
      if (humanCheckSiteKey && !token) throw new Error("HUMAN_CHECK_FAILED")
      const answer = await sendApplication({
        ...values,
        jobId: job.id,
        resume,
        trap,
        humanCheckToken: token ?? undefined,
      })
      if (answer.sent) return onSent(answer)
      if (answer.problems) setRefused(answer.problems)
      if (answer.problem) showErrorToast(answer.problem)
      // Each answer is good once, so a second try needs a fresh one.
      humanCheck.current?.reset()
    } catch (error) {
      showErrorToast(getApplyErrorMessage(error))
      humanCheck.current?.reset()
    } finally {
      setSending(false)
    }
  }

  return (
    <form
      className="relative grid gap-4"
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        void send()
      }}
    >
      {/* A box no person sees or reaches. A bot fills every box it finds, and
          the server throws away anything that arrives with this one filled. */}
      <div aria-hidden="true" className="pointer-events-none absolute -left-[9999px] size-px overflow-hidden">
        <label htmlFor="apply-trap">Leave this empty</label>
        <input
          id="apply-trap"
          name={APPLY_TRAP}
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={trap}
          onChange={(event) => setTrap(event.target.value)}
        />
      </div>
      <div className="relative grid gap-2">
        <FieldLabel htmlFor="apply-name">Name</FieldLabel>
        <Input {...box("name")} autoComplete="name" maxLength={APPLICANT_NAME_MAX} />
        <FieldProblem id="apply-name" problem={problems.name ?? null} />
      </div>
      <div className="relative grid gap-2">
        <FieldLabel htmlFor="apply-email">Email</FieldLabel>
        <Input {...box("email")} type="email" autoComplete="email" maxLength={APPLICANT_EMAIL_MAX} />
        <FieldProblem id="apply-email" problem={problems.email ?? null} />
      </div>
      <div className="grid gap-2">
        <div className="flex items-center justify-between gap-2">
          <FieldLabel htmlFor="apply-note">Note (optional)</FieldLabel>
          <CharacterCount value={values.note} max={APPLICANT_NOTE_MAX} />
        </div>
        <Textarea
          id="apply-note"
          rows={3}
          maxLength={APPLICANT_NOTE_MAX}
          value={values.note}
          disabled={sending}
          onChange={set("note")}
        />
      </div>
      {job.question ? (
        <div className="relative grid gap-2">
          <div className="flex items-center justify-between gap-2">
            <FieldLabel htmlFor="apply-answer">
              {job.questionRequired ? job.question : `${job.question} (optional)`}
            </FieldLabel>
            <CharacterCount value={values.answer} max={APPLICANT_ANSWER_MAX} />
          </div>
          <Input {...box("answer")} maxLength={APPLICANT_ANSWER_MAX} />
          <FieldProblem id="apply-answer" problem={problems.answer ?? null} />
        </div>
      ) : null}
      {takesResumes ? <ResumeField file={resume} disabled={sending} onChange={setResume} /> : null}
      <HumanCheck ref={humanCheck} siteKey={humanCheckSiteKey} />
      <Button type="submit" disabled={sending}>
        {sending ? <Loader2Icon className="animate-spin" aria-hidden="true" /> : null}
        Send application
      </Button>
      <p className="text-xs text-muted-foreground">
        Only {job.placeName} and the site's admin see this. It is deleted {APPLICATION_KEEP_DAYS} days after the job
        closes.
      </p>
    </form>
  )
}

/** One PDF or Word file, kept in the browser until Send. */
function ResumeField({
  file,
  disabled,
  onChange,
}: {
  file: File | null
  disabled: boolean
  onChange: (file: File | null) => void
}) {
  const input = React.useRef<HTMLInputElement>(null)
  return (
    <div className="grid gap-2">
      <FieldLabel htmlFor="apply-resume" hint="PDF or Word, up to 10MB.">
        Résumé (optional)
      </FieldLabel>
      <input
        ref={input}
        type="file"
        accept={RESUME_ACCEPT}
        className="hidden"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => {
          const picked = event.target.files?.[0] ?? null
          event.target.value = ""
          if (!picked) return
          const problem = resumeProblem(picked)
          if (problem) return showErrorToast(problem)
          dismissErrorToast()
          onChange(picked)
        }}
      />
      <div className="flex gap-2">
        <Button
          id="apply-resume"
          type="button"
          variant="outline"
          disabled={disabled}
          className="min-w-0 flex-1 justify-start"
          onClick={() => input.current?.click()}
        >
          <PaperclipIcon aria-hidden="true" />
          <span className="truncate">{file ? file.name : "Choose a file"}</span>
        </Button>
        {file ? (
          <Button type="button" variant="ghost" disabled={disabled} onClick={() => onChange(null)}>
            Remove
          </Button>
        ) : null}
      </div>
    </div>
  )
}
