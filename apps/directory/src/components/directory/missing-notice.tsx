import { RecordNotice } from "@/components/shared/record-status"

/** What a published record still lacks, behind its orange dot: "No photo, no description". It stops nothing. */
export function MissingNotice({ lines }: { lines: string[] }) {
  if (!lines.length) return null
  return <RecordNotice>{lines.map((line, index) => (index === 0 ? line : line.charAt(0).toLowerCase() + line.slice(1))).join(", ")}</RecordNotice>
}
