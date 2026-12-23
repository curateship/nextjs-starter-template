import { looksLikeEmail } from "@/lib/directory/submission-fields"
import { DAY_MS } from "@/lib/format/format-time"

/**
 * What the apply form on a job's page asks for, and the stages an employer
 * moves an applicant through (task jobs/01, Parts 9 to 13). Read by the form,
 * the dashboard, the owner's window and the server.
 */

export const APPLICANT_NAME_MAX = 120
export const APPLICANT_EMAIL_MAX = 255
export const APPLICANT_NOTE_MAX = 3000
export const APPLICANT_ANSWER_MAX = 1000

/** Tyler, 21 Dec 2026: "90 days" after the job closes. */
export const APPLICATION_KEEP_DAYS = 90

/**
 * When an application to a closed job is deleted: the moment the background
 * step's cutoff passes it (`forgetOldApplications` in
 * `src/server/jobs/applications.ts`), said as a day on the record's footer.
 */
export function applicationDeletedOn(jobClosedAt: Date | string): Date {
  return new Date(new Date(jobClosedAt).getTime() + APPLICATION_KEEP_DAYS * DAY_MS)
}

/** The hidden box a person never sees. A bot fills every box it finds. */
export const APPLY_TRAP = "homepage"

export const STAGES = ["new", "contacted", "hired", "not_a_fit"] as const
export type Stage = (typeof STAGES)[number]
export const STAGE_LABELS: Record<Stage, string> = {
  new: "New",
  contacted: "Contacted",
  hired: "Hired",
  not_a_fit: "Not a fit",
}

export function readStage(value: unknown): Stage {
  return STAGES.find((stage) => stage === value) ?? "new"
}

// Tabs, line breaks and the invisible characters below space, some of which
// the database refuses outright.
// eslint-disable-next-line no-control-regex
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/g
// The same without tab and line break, which a note may hold.
// eslint-disable-next-line no-control-regex
const HIDDEN_CHARACTERS = /[\u0000-\u0008\u000b-\u001f\u007f]/g

/** One line, no invisible characters. It goes in a list and in an email. */
export function cleanApplicantLine(raw: string, max: number): string {
  return raw.replace(CONTROL_CHARACTERS, " ").replace(/\s+/g, " ").trim().slice(0, max)
}

export function cleanApplicantText(raw: string, max: number): string {
  return raw.replace(/\r\n?/g, "\n").replace(HIDDEN_CHARACTERS, "").trim().slice(0, max)
}

export type ApplicationInput = { name: string; email: string; note: string; answer: string }

export type ApplicationProblems = Partial<Record<"name" | "email" | "answer", string>>

/** Everything wrong with an application, by box, so the form can mark each one. */
export function applicationProblems(
  input: ApplicationInput,
  job: { question: string; questionRequired: boolean }
): ApplicationProblems {
  const problems: ApplicationProblems = {}
  if (!cleanApplicantLine(input.name, APPLICANT_NAME_MAX)) problems.name = "Add your name."
  if (/\s/.test(input.email.trim()) || !looksLikeEmail(input.email)) problems.email = "Add an email they can reply to."
  if (job.question && job.questionRequired && !cleanApplicantText(input.answer, APPLICANT_ANSWER_MAX)) {
    problems.answer = "This one needs an answer."
  }
  return problems
}

/** "Thank you for applying to be a line cook at Harbour Table. …": the whole Not a fit email, fixed. */
export function notAFitWords(job: { title: string; placeName: string }): string {
  return `Thank you for applying for ${job.title} at ${job.placeName}. They will not be taking your application further this time.`
}
