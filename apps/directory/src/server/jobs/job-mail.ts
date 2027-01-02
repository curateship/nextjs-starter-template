import { notAFitWords } from "@/lib/jobs/application-fields"
import { appUrlFor } from "@/server/app-url"
import { db, type CustomShellDb } from "@/server/db"
import { adminEmails } from "@/server/directory/admins"
import { notifyAdmins, sendDirectoryEmail, type DirectoryEmail } from "@/server/directory/mail"

/**
 * Every email about a job (task jobs/01, Parts 4, 9 and 13), in one file so
 * their words can be read together.
 */

export type SendJobMail = typeof sendDirectoryEmail

/** The job and its employer as an email names them. */
type JobInMail = { workspaceId: string; title: string; placeName: string }

/** Sends one, and says whether it went. What it is about is saved already, so a failure is never thrown. */
async function trySend(email: DirectoryEmail, send: SendJobMail, database: CustomShellDb): Promise<boolean> {
  try {
    return (await send(email, database)).delivered
  } catch (error) {
    console.warn(`[directory jobs] an email was not sent: ${error instanceof Error ? error.message : String(error)}`)
    return false
  }
}

/** To the employer: who applied and what they wrote. Reply goes to the applicant. */
export function mailApplicationToEmployer(
  input: {
    site: { name: string }
    job: JobInMail
    to: string
    applicant: { name: string; email: string; note: string; question: string; answer: string; hasResume: boolean }
    /** Where the employer opens the application: the business dashboard, or the admin's Jobs dashboard. */
    url: string
    urlLabel: string
  },
  send: SendJobMail = sendDirectoryEmail,
  database: CustomShellDb = db
): Promise<boolean> {
  const { site, job, applicant } = input
  return trySend(
    {
      workspaceId: job.workspaceId,
      to: input.to,
      replyTo: applicant.email,
      subject: `${applicant.name} applied for ${job.title}`,
      lines: [
        `${applicant.name} applied for ${job.title} at ${job.placeName} on ${site.name}.`,
        ...(applicant.note ? applicant.note.split("\n").filter((line) => line.trim()) : ["They left no note."]),
        ...(applicant.question ? [`You asked: ${applicant.question}`, `They answered: ${applicant.answer || "Nothing"}`] : []),
        ...(applicant.hasResume
          ? [`They sent a résumé. Open the application to download it. Nothing checks it for viruses, so open it with care.`]
          : []),
        `Reply to this email to answer ${applicant.name} at ${applicant.email}.`,
      ],
      action: { label: input.urlLabel, url: input.url },
    },
    send,
    database
  )
}

/**
 * To the applicant: it arrived. It never repeats what was typed, because
 * anybody can type somebody else's address into the form.
 */
export function mailApplicationReceived(
  input: { site: { name: string }; job: JobInMail; to: string },
  send: SendJobMail = sendDirectoryEmail,
  database: CustomShellDb = db
): Promise<boolean> {
  const { site, job } = input
  return trySend(
    {
      workspaceId: job.workspaceId,
      to: input.to,
      subject: `Your application for ${job.title} was sent`,
      lines: [
        `Your application for ${job.title} went to ${job.placeName} through ${site.name}.`,
        "If they want to talk to you, they will write to this address.",
        "If you did not apply, somebody typed your address into the form. You can ignore this email.",
      ],
    },
    send,
    database
  )
}

/** To an applicant marked Not a fit, only when the employer ticked "Email them too". */
export function mailNotAFit(
  input: { site: { name: string }; job: JobInMail; to: string },
  send: SendJobMail = sendDirectoryEmail,
  database: CustomShellDb = db
): Promise<boolean> {
  return trySend(
    {
      workspaceId: input.job.workspaceId,
      to: input.to,
      subject: `About your application for ${input.job.title}`,
      lines: [notAFitWords(input.job), `This was sent by ${input.site.name} for ${input.job.placeName}.`],
    },
    send,
    database
  )
}

/** To the admins: an owner sent a job, or a change to one. */
export async function tellAdminsAboutJob(
  job: JobInMail & { id: string },
  kind: "new" | "change",
  database: CustomShellDb = db
): Promise<void> {
  try {
    await notifyAdmins(
      {
        workspaceId: job.workspaceId,
        subject:
          kind === "new"
            ? `New job from the owner of ${job.placeName}: ${job.title}`
            : `A change to ${job.title} from the owner of ${job.placeName}`,
        lines: [
          kind === "new"
            ? `The owner of ${job.placeName} sent ${job.title} from their dashboard. Approving it puts it up for 30 days.`
            : `The owner of ${job.placeName} asked to change ${job.title}. The live job stays as it is until you approve the change.`,
          "It is on the Waiting tab of Jobs.",
        ],
        url: appUrlFor(`/admin/jobs?tab=waiting&open=${job.id}`),
      },
      await adminEmails(database),
      database
    )
  } catch {
    // It is on the Waiting tab either way.
  }
}

/** To the owner: the admin's answer, with the note. */
export function mailJobDecision(
  input: {
    job: JobInMail
    to: string
    change: boolean
    approved: boolean
    note: string
    /** The job's page once it is up, or the business dashboard. */
    url: string
  },
  send: SendJobMail = sendDirectoryEmail,
  database: CustomShellDb = db
): Promise<boolean> {
  const { job, change, approved, note } = input
  const lines = approved
    ? [
        change
          ? `Your change to ${job.title} at ${job.placeName} was approved, and the job shows it now. Its closing day stays the same.`
          : `${job.title} at ${job.placeName} was approved. It is on the Jobs page for 30 days from today.`,
      ]
    : [
        change
          ? `Your change to ${job.title} at ${job.placeName} was not approved. The job stays as it was.`
          : `${job.title} at ${job.placeName} was not approved, so it is not on the site.`,
        change ? "You can send another change from your dashboard." : "You can fix it and send it again from your dashboard.",
      ]
  return trySend(
    {
      workspaceId: job.workspaceId,
      to: input.to,
      subject: `${change ? "Your change to " : ""}${job.title} was ${approved ? "" : "not "}approved`,
      lines: [...lines, ...(note ? [`The admin wrote: ${note}`] : [])],
      action: { label: approved ? "See the job" : "Open your dashboard", url: input.url },
    },
    send,
    database
  )
}
