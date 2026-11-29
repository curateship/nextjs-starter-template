import { useRightCover } from "@/components/shared/notes/page-cover"

/** A `CoveredPanel` header's class over a cover: its divider gives way, as a record frame's does. */
export function useCoveredHeaderClass(): string | undefined {
  return useRightCover() ? "border-b-transparent" : undefined
}
