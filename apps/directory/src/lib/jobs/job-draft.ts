import { looksLikeEmail } from "@/lib/directory/submission-fields"
import {
  cleanApplyUrl,
  PAIRED_JOB_DETAILS,
  payAmountText,
  payProblem,
  readPayAmount,
  type JobDetails,
} from "@/lib/jobs/job-fields"

/**
 * A job as it is being typed: the same details, with the two pay amounts as
 * the words in their boxes. The dashboard's record and the owner's window
 * both hold one, so both read and refuse the same things.
 */
export type JobDraft = Omit<JobDetails, "payFromCents" | "payToCents"> & { payFrom: string; payTo: string }

export function jobDraft({ payFromCents, payToCents, ...details }: JobDetails): JobDraft {
  return { ...details, payFrom: payAmountText(payFromCents), payTo: payAmountText(payToCents) }
}

type Read = { details: JobDetails; problem: null } | { details: null; problem: string; field: "pay" | "apply" }

/** What was typed as a job's details, or why it cannot be one yet and which box to open. */
export function readJobDraft({ payFrom, payTo, ...rest }: JobDraft): Read {
  let pay: Pick<JobDetails, "payFromCents" | "payToCents">
  try {
    pay = { payFromCents: readPayAmount(payFrom), payToCents: readPayAmount(payTo) }
    const problem = payProblem(pay)
    if (problem) throw new Error(problem)
  } catch (error) {
    return { details: null, problem: (error as Error).message, field: "pay" }
  }
  try {
    if (rest.applyEmail.trim() && !looksLikeEmail(rest.applyEmail)) throw new Error("That is not an email address.")
    return { details: { ...rest, ...pay, applyUrl: cleanApplyUrl(rest.applyUrl) }, problem: null }
  } catch (error) {
    return { details: null, problem: (error as Error).message, field: "apply" }
  }
}

/**
 * The parts of a form that differ from what was last saved, as a save sends
 * them. Both halves of a pair go whenever either changed: picking "A number of
 * years" saves on its own a moment before the years are typed, and the years
 * alone would be judged against no experience and dropped.
 */
export function changedJobParts<Form extends Partial<Record<keyof JobDetails, unknown>>>(
  was: Partial<Form>,
  next: Form
): Partial<Form> {
  const keys = new Set(
    (Object.keys(next) as (keyof Form)[]).filter((key) => JSON.stringify(next[key]) !== JSON.stringify(was[key]))
  )
  for (const pair of PAIRED_JOB_DETAILS) {
    if (pair.some((key) => keys.has(key))) for (const key of pair) keys.add(key)
  }
  return Object.fromEntries([...keys].map((key) => [key, next[key]])) as Partial<Form>
}
