import { z } from "zod"

import type { CustomValues } from "@/lib/directory/custom-fields"
import { looksLikeEmail } from "@/lib/directory/submission-fields"
import { isValidDateString } from "@/lib/events/calendar-grid"
import {
  APPLY_BY,
  JOB_DESCRIPTION_MAX,
  JOB_EMAIL_MAX,
  JOB_EXPERIENCE,
  JOB_EXPERIENCE_YEARS_MAX,
  JOB_HOURS,
  JOB_QUESTION_MAX,
  JOB_SHIFTS,
  JOB_TITLE_MAX,
  JOB_URL_MAX,
  PAY_MAX_CENTS,
  PAY_PERS,
  cleanApplyUrl,
  payProblem,
  readJobShifts,
  type JobDetails,
} from "@/lib/jobs/job-fields"

/** What the dashboard and the owner's window may send for a job, checked before anything is saved. */

const cents = z.number().int().min(1).max(PAY_MAX_CENTS).nullable()

export const jobDetailsShape = {
  title: z.string().trim().min(1, "Give the job a title first.").max(JOB_TITLE_MAX),
  description: z.string().max(JOB_DESCRIPTION_MAX),
  kindId: z.string().min(1).max(36).nullable(),
  payFromCents: cents,
  payToCents: cents,
  payPer: z.enum(PAY_PERS),
  payTips: z.boolean(),
  hours: z.enum(JOB_HOURS).nullable(),
  shifts: z.array(z.enum(JOB_SHIFTS)).max(JOB_SHIFTS.length),
  experience: z.enum(JOB_EXPERIENCE).nullable(),
  experienceYears: z.number().int().min(1).max(JOB_EXPERIENCE_YEARS_MAX).nullable(),
  startsAsap: z.boolean(),
  startDate: z
    .string()
    .refine(isValidDateString, "Pick a start date from the calendar.")
    .nullable(),
  openNow: z.boolean(),
  usesAi: z.boolean(),
  applyBy: z.enum(APPLY_BY),
  applyEmail: z.string().max(JOB_EMAIL_MAX),
  applyUrl: z.string().max(JOB_URL_MAX),
  question: z.string().max(JOB_QUESTION_MAX),
  questionRequired: z.boolean(),
  // The server drops anything that is not one of the site's own fields.
  customValues: z.custom<CustomValues>((value) => typeof value === "object" && value !== null && !Array.isArray(value)),
} as const

export const jobDetailsSchema = z.object(jobDetailsShape)

/**
 * The details as they are kept: trimmed, with parts that cannot be true
 * together put right, and a refusal in words for the ones a person has to fix.
 * Custom fields are cleaned by the server, which knows the site's own.
 */
export function cleanJobDetails(input: JobDetails): JobDetails {
  const title = input.title.replace(/\s+/g, " ").trim().slice(0, JOB_TITLE_MAX)
  if (!title) throw new Error("Give the job a title first.")
  const problem = payProblem(input)
  if (problem) throw new Error(problem)
  const applyEmail = input.applyEmail.trim().toLowerCase()
  if (applyEmail && !looksLikeEmail(applyEmail)) throw new Error("That is not an email address. Check where applications go.")
  const question = input.question.replace(/\s+/g, " ").trim().slice(0, JOB_QUESTION_MAX)
  const years = input.experience === "years" ? input.experienceYears : null
  return {
    ...input,
    title,
    description: input.description.replace(/\r\n?/g, "\n").trim().slice(0, JOB_DESCRIPTION_MAX),
    shifts: readJobShifts(input.shifts),
    // "A number of years" with no number says nothing yet.
    experience: input.experience === "years" && !years ? null : input.experience,
    experienceYears: years,
    startDate: input.startsAsap ? null : input.startDate,
    applyEmail,
    applyUrl: cleanApplyUrl(input.applyUrl),
    question,
    questionRequired: question ? input.questionRequired : false,
  }
}
