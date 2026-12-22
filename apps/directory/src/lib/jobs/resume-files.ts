/**
 * What counts as a résumé (task jobs/01, Part 10): one PDF or Word file up to
 * 10MB. The form checks the name and size before sending; the server checks
 * those again and the file's first bytes, because a name can say anything.
 */

const RESUME_MAX_BYTES = 10 * 1024 * 1024

/** For the file picker. */
export const RESUME_ACCEPT = ".pdf,.doc,.docx"

/** Where a résumé is downloaded. Only the site's admin and the job's owner get the file. */
export function resumeHref(applicationId: string) {
  return `/api/v1/jobs/resumes/${applicationId}`
}

const KINDS = [
  { ending: ".pdf", type: "application/pdf", starts: [0x25, 0x50, 0x44, 0x46] },
  { ending: ".doc", type: "application/msword", starts: [0xd0, 0xcf, 0x11, 0xe0] },
  {
    ending: ".docx",
    type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    starts: [0x50, 0x4b, 0x03, 0x04],
  },
] as const

function kindOf(name: string) {
  const lower = name.trim().toLowerCase()
  return KINDS.find((kind) => lower.endsWith(kind.ending)) ?? null
}

/** Why this file cannot be sent, or null. */
export function resumeProblem(file: { name: string; size: number }): string | null {
  if (!kindOf(file.name)) return "Pick a PDF or Word file."
  if (file.size === 0) return "That file is empty. Pick another one."
  if (file.size > RESUME_MAX_BYTES) return "That file is over 10MB. Pick a smaller one."
  return null
}

/** The type its own first bytes agree with, or null when the file is not what its name says. */
export function resumeTypeOf(name: string, bytes: Uint8Array): string | null {
  const kind = kindOf(name)
  return kind && kind.starts.every((byte, index) => bytes[index] === byte) ? kind.type : null
}
