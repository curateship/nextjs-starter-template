import * as React from "react"
import { useRouter } from "@tanstack/react-router"
import {
  BriefcaseBusinessIcon,
  CheckIcon,
  Loader2Icon,
  PlusIcon,
  RotateCcwIcon,
  SettingsIcon,
  Trash2Icon,
  UsersIcon,
} from "lucide-react"

import { OwnerJobDialog } from "@/components/jobs/owner-job-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import type { OwnedListing } from "@/lib/api/directory/claims"
import {
  getOwnerJobErrorMessage,
  markMyJobFilled,
  postMyJobAgain,
  withdrawMyJob,
  type OwnerJob,
  type OwnerJobs,
} from "@/lib/api/jobs/owner"
import { formatDate } from "@/lib/format/format-time"
import { plural } from "@/lib/format/plural"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLastValue } from "@/lib/hooks/use-last-value"
import { JOB_HOURS_LABELS, JOB_OPEN_DAYS, payText } from "@/lib/jobs/job-fields"
import { focusRing } from "@/lib/layout/focus-ring"

/**
 * "Jobs at Harbour Table" on the business dashboard (task jobs/01, Parts 4 to 7): the
 * jobs an owner has posted at their own listing, each with where it stands,
 * and "Add job", drawn as the deals above it are.
 *
 * A new job, a change and a job posted again all wait for the site's admin.
 * "Mark as filled" is the one thing that works at once. Whatever still waits
 * can be withdrawn (polish/16, Part 3), as an owner's event can.
 */
export function OwnerJobsCard({
  listing,
  owner,
  fix,
  fresh,
  onApplicants,
}: {
  listing: OwnedListing
  owner: OwnerJobs
  /** The job whose window opens with the page, from Needs you. */
  fix?: string
  /** How many applicants nobody has looked at, by job. The left list adds them up. */
  fresh?: Map<string, number>
  onApplicants: (jobId: string) => void
}) {
  const router = useRouter()
  /** The job being changed or fixed, "new" for a new one, or null while closed. */
  const [editing, setEditing] = React.useState<OwnerJob | "new" | null>(
    () => owner.jobs[listing.listingId]?.find((job) => job.id === fix) ?? null
  )
  // Held through each window's closing fade, so its words stay.
  const lastEditing = useLastValue(editing)
  const [filling, setFilling] = React.useState<OwnerJob | null>(null)
  const lastFilling = useLastValue(filling)
  const [withdrawing, setWithdrawing] = React.useState<OwnerJob | null>(null)
  const lastWithdrawing = useLastValue(withdrawing)
  /** The job whose Post again is running, so only its button spins. */
  const [postingId, setPostingId] = React.useState<string | null>(null)
  const [run, busy] = useAsyncAction(getOwnerJobErrorMessage)
  const jobs = owner.jobs[listing.listingId] ?? []
  const jobsOn = owner.sites[listing.siteId]?.jobsOn ?? false

  const fill = (job: OwnerJob) =>
    void run(async () => {
      const result = await markMyJobFilled(job.id)
      if (!result.filled) throw new Error(result.problem)
      await router.invalidate()
      setFilling(null)
    })
  const postAgain = (job: OwnerJob) => {
    setPostingId(job.id)
    void run(async () => {
      const result = await postMyJobAgain(job.id)
      if (!result.sent) throw new Error(result.problem)
      await router.invalidate()
    }).finally(() => setPostingId(null))
  }
  const withdraw = (job: OwnerJob) =>
    void run(async () => {
      const result = await withdrawMyJob(job.id)
      // Already answered by the admin: the card is read again so it shows how.
      await router.invalidate()
      setWithdrawing(null)
      if (!result.withdrawn) throw new Error(result.problem)
    })

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BriefcaseBusinessIcon className="size-4 text-muted-foreground" aria-hidden="true" />
            <CardTitle>Jobs at {listing.title}</CardTitle>
          </div>
          {jobsOn ? (
            <Button type="button" variant="outline" onClick={() => setEditing("new")}>
              <PlusIcon />
              Add job
            </Button>
          ) : null}
        </div>
        <CardDescription>
          {jobsOn
            ? `Each job and each change goes to ${listing.siteName}'s admin. Once it is approved, it is on the Jobs page for ${JOB_OPEN_DAYS} days.`
            : `${listing.siteName} has its Jobs page switched off, so jobs cannot be added here.`}
        </CardDescription>
      </CardHeader>
      {jobs.length || jobsOn ? (
        <CardContent>
          {jobs.length ? (
            <ul className="-mx-4 divide-y border-t">
              {jobs.map((job) => (
                <OwnerJobRow
                  key={job.id}
                  job={job}
                  fresh={fresh?.get(job.id) ?? 0}
                  siteUrl={listing.siteUrl}
                  canAct={jobsOn}
                  busy={busy}
                  posting={postingId === job.id}
                  onChange={() => setEditing(job)}
                  onFilled={() => setFilling(job)}
                  onWithdraw={() => setWithdrawing(job)}
                  onAgain={() => postAgain(job)}
                  onApplicants={() => onApplicants(job.id)}
                />
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">No jobs yet. Add one, and it goes to the admin to approve.</p>
          )}
        </CardContent>
      ) : null}

      <OwnerJobDialog
        open={editing !== null}
        listing={listing}
        job={lastEditing === "new" ? null : lastEditing}
        onClose={() => setEditing(null)}
      />
      <ConfirmDialog
        open={filling !== null}
        onOpenChange={(open) => {
          if (!open) setFilling(null)
        }}
        title={`Mark ${lastFilling?.details.title ?? "this job"} as filled?`}
        description={`It leaves the Jobs page straight away. The people who applied stay in your list for 90 days.${lastFilling?.change?.status === "waiting" ? " The change you sent is dropped." : ""}`}
        confirmLabel="Mark as filled"
        loading={busy}
        onConfirm={() => {
          if (filling) fill(filling)
        }}
      />
      <ConfirmDialog
        open={withdrawing !== null}
        onOpenChange={(open) => {
          if (!open) setWithdrawing(null)
        }}
        title={
          lastWithdrawing?.status === "open"
            ? `Withdraw your change to ${lastWithdrawing.details.title}?`
            : `Withdraw ${lastWithdrawing?.details.title ?? "this job"}?`
        }
        description={
          lastWithdrawing?.status === "open"
            ? "The change is dropped, and the live job stays exactly as it is."
            : "It is taken out of the queue, and the admin never sees it."
        }
        confirmLabel="Withdraw"
        loading={busy}
        onConfirm={() => {
          if (withdrawing) withdraw(withdrawing)
        }}
      />
    </Card>
  )
}

function badgeOf(job: OwnerJob): { words: string; variant: "default" | "secondary" | "outline" } {
  if (job.status === "open") return { words: "Open", variant: "secondary" }
  if (job.status === "waiting") return { words: "Waiting for approval", variant: "default" }
  if (job.status === "refused") return { words: "Not approved", variant: "outline" }
  return { words: job.closeReason === "filled" ? "Filled" : "Closed", variant: "outline" }
}

function datesOf(job: OwnerJob): string {
  if (job.status === "waiting") return `Its ${JOB_OPEN_DAYS} days start when the admin approves it.`
  if (job.status === "refused") return "Fix it and send it again."
  if (job.status === "closed") return job.closedAt ? `Closed ${formatDate(job.closedAt)}.` : ""
  return [
    job.openedAt ? `Open since ${formatDate(job.openedAt)}.` : "",
    job.closesAt ? `Closes ${formatDate(job.closesAt)}.` : "",
  ]
    .filter(Boolean)
    .join(" ")
}

function OwnerJobRow({
  job,
  fresh,
  siteUrl,
  canAct,
  busy,
  posting,
  onChange,
  onFilled,
  onWithdraw,
  onAgain,
  onApplicants,
}: {
  job: OwnerJob
  /** Its applicants nobody has looked at. */
  fresh: number
  siteUrl: string
  /** The site's Jobs page is on, so there is somewhere for a job to go. */
  canAct: boolean
  /** Any action on the card is running, so a second send cannot start. */
  busy: boolean
  /** This job's Post again is the one running, so only its button spins. */
  posting: boolean
  onChange: () => void
  onFilled: () => void
  onWithdraw: () => void
  onAgain: () => void
  onApplicants: () => void
}) {
  const { details, change } = job
  const badge = badgeOf(job)
  const open = job.status === "open"
  const closed = job.status === "closed"
  const changeWaiting = change?.status === "waiting"
  const waiting = job.status === "waiting"
  // While a change waits, Change is left off: the badge already says why.
  const canChange = canAct && ((open && !changeWaiting) || job.status === "refused")
  const canWithdraw = waiting || (open && changeWaiting)
  const line = [payText(details), details.hours ? JOB_HOURS_LABELS[details.hours] : ""].filter(Boolean).join(" · ")
  return (
    <li className="grid grid-cols-1 gap-1 px-4 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="min-w-0 truncate text-sm font-medium">{details.title}</span>
        <Badge variant={badge.variant}>{badge.words}</Badge>
        {open && changeWaiting ? <Badge variant="outline">Change waiting for approval</Badge> : null}
        {open ? (
          <a
            href={`${siteUrl}/jobs/${job.slug}`}
            target="_blank"
            rel="noreferrer"
            aria-label={`See the page for ${details.title}`}
            className={`rounded-sm text-sm underline-offset-4 hover:underline ${focusRing}`}
          >
            See its page
          </a>
        ) : null}
      </div>
      {line ? <p className="text-xs text-muted-foreground">{line}</p> : null}
      <p className="text-xs text-muted-foreground">
        {datesOf(job)}
        {open && details.applyBy === "form" && !job.applicants ? " No applicants yet." : null}
      </p>
      {job.reviewNote ? (
        <p className="text-xs whitespace-pre-wrap text-muted-foreground">The admin said: {job.reviewNote}</p>
      ) : null}
      {open && change?.status === "refused" ? (
        <p className="text-xs whitespace-pre-wrap text-muted-foreground">
          Your last change was not made.{change.note ? ` The admin said: ${change.note}` : ""}
        </p>
      ) : null}
      {job.applicants || open || canChange || canWithdraw || (closed && canAct) ? (
        <div className="flex flex-wrap gap-2 pt-1">
          {job.applicants ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-label={`${job.applicants.toLocaleString()} ${plural(job.applicants, "applicant")}${fresh ? `, ${fresh.toLocaleString()} new,` : ""} for ${details.title}`}
              onClick={onApplicants}
            >
              <UsersIcon />
              {job.applicants.toLocaleString()} {plural(job.applicants, "applicant")}
              {fresh ? `, ${fresh.toLocaleString()} new` : null}
            </Button>
          ) : null}
          {canChange ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-label={`${open ? "Change" : "Fix"} ${details.title}`}
              onClick={onChange}
            >
              <SettingsIcon />
              {open ? "Change" : "Fix"}
            </Button>
          ) : null}
          {open ? (
            <Button type="button" variant="ghost" size="sm" aria-label={`Mark ${details.title} as filled`} onClick={onFilled}>
              <CheckIcon />
              Mark as filled
            </Button>
          ) : null}
          {canWithdraw ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label={open ? `Withdraw your change to ${details.title}` : `Withdraw ${details.title}`}
              onClick={onWithdraw}
            >
              <Trash2Icon />
              {open ? "Withdraw change" : "Withdraw"}
            </Button>
          ) : null}
          {closed && canAct ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={busy}
              aria-label={`Post ${details.title} again`}
              onClick={onAgain}
            >
              {posting ? <Loader2Icon className="animate-spin" /> : <RotateCcwIcon />}
              Post again
            </Button>
          ) : null}
        </div>
      ) : null}
    </li>
  )
}
