/**
 * Why a line of room chat was reported. The report keeps the words themselves,
 * in the box that held what people typed before 1 Jan 2027, so an old report
 * still reads as it was written.
 */
export const CHAT_REPORT_REASONS = [
  { id: "abuse", label: "It is abusive or hateful" },
  { id: "spam", label: "It is spam or an advert" },
  { id: "private", label: "It shares something private" },
  { id: "other", label: "Something else" },
] as const

type ChatReportReasonId = (typeof CHAT_REPORT_REASONS)[number]["id"]

/** The reason's 300 characters, less the longest of the four and its colon. */
export const CHAT_REPORT_NOTE_MAX = 250

/** "It is spam or an advert: links to a shop in every line". */
export function chatReportWords(reason: ChatReportReasonId, note: string) {
  const label = CHAT_REPORT_REASONS.find((row) => row.id === reason)!.label
  return note ? `${label}: ${note}` : label
}
