import { answerText, isBlankValue, type CustomSection } from "@/lib/directory/custom-fields"
import { NO_KIND } from "@/lib/directory/listing-types"
import {
  APPLY_BY_LABELS,
  experienceText,
  JOB_HOURS_LABELS,
  payText,
  shiftsText,
  startText,
  type JobDetails,
} from "@/lib/jobs/job-fields"

/** One line of a job as an admin reads it, with nothing filled in shown as None. */
type Line = { label: string; text: string }

const NONE = "None"

function linesOf(job: JobDetails, kindName: string, sections: CustomSection[]): Line[] {
  const link = job.applyBy === "link"
  return [
    { label: "Title", text: job.title },
    { label: "Type", text: kindName || NO_KIND },
    { label: "Pay", text: payText(job) },
    { label: "Full or part time", text: job.hours ? JOB_HOURS_LABELS[job.hours] : "" },
    { label: "Shifts", text: shiftsText(job.shifts) },
    { label: "Experience needed", text: experienceText(job) },
    { label: "Start date", text: startText(job) },
    ...sections.flatMap((section) =>
      section.fields.map((field) => {
        const value = job.customValues[section.slug]?.[field.key]
        return { label: field.label, text: value === undefined || isBlankValue(field, value) ? "" : answerText(field, value) }
      })
    ),
    { label: "How people apply", text: APPLY_BY_LABELS[job.applyBy] },
    { label: "Link", text: link ? job.applyUrl : "" },
    { label: "Applications go to", text: link ? "" : job.applyEmail },
    { label: "Question", text: link ? "" : job.question },
    { label: "Question must be answered", text: !link && job.question ? (job.questionRequired ? "Yes" : "No") : "" },
    { label: "Open now", text: job.openNow ? "Yes" : "Not yet" },
    { label: "Uses AI to screen", text: job.usesAi ? "Yes" : "No" },
    { label: "Description", text: job.description },
  ]
}

export type JobDifference = { label: string; was: string; now: string }

/**
 * Only the lines an owner's change would move, the live job beside it (task
 * jobs/01, Part 6). Read as words, so two ways of saying the same thing are
 * not a difference.
 */
export function jobDifferences(
  live: JobDetails,
  next: JobDetails,
  kinds: { id: string; name: string }[],
  sections: CustomSection[] = []
): JobDifference[] {
  const nameOf = (id: string | null) => (id ? (kinds.find((kind) => kind.id === id)?.name ?? id) : "")
  const before = linesOf(live, nameOf(live.kindId), sections)
  const after = linesOf(next, nameOf(next.kindId), sections)
  return before.flatMap((line, index) => {
    const now = after[index]!.text
    return line.text === now ? [] : [{ label: line.label, was: line.text || NONE, now: now || NONE }]
  })
}
