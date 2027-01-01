import type { CopyListRow } from "@/lib/copy-trade/copies"
import { COPY_STATUS_LABELS } from "@/lib/copy-trade/copy-status"
import { MADE_MONEY_DOT, WARNING_DOT } from "@/lib/trade/money-tone"

/**
 * What a copy is waiting on Tyler for: it paused itself and only he can resume
 * or stop it. The Needs you tab, its number on Overview and the orange dot all
 * ask this one function.
 */
export function copyNeedsYou(copy: Pick<CopyListRow, "status" | "pausedItself">): boolean {
  return copy.status === "paused" && copy.pausedItself
}

/**
 * Everything about a copy that needs a look, in the words its dot says. The
 * trader falling out of Winners is one of them, but waits on no answer, so it
 * turns the dot orange and is not in Needs you.
 */
export function copyConcerns(copy: CopyListRow): string[] {
  const concerns: string[] = []
  if (copyNeedsYou(copy) && copy.why) concerns.push(copy.why)
  if (copy.status !== "stopped" && copy.traderLeft) {
    concerns.push(`The trader no longer passes Winners' rules. ${copy.traderLeft}`)
  }
  return concerns
}

/** The dot before a copy's name in its list and after it on the right. */
export function copyStatus(copy: CopyListRow): { label: string; dot: string } {
  const dot =
    copyConcerns(copy).length > 0
      ? WARNING_DOT
      : copy.status === "active"
        ? MADE_MONEY_DOT
        : "bg-muted-foreground"
  return { label: COPY_STATUS_LABELS[copy.status], dot }
}
