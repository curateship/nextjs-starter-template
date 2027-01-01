import { MADE_MONEY_DOT, WARNING_DOT } from "@/lib/trade/money-tone"
import { STOPPED_BY_HAND, type TradeFlowRunStatus } from "@/lib/trade/flow-run"

type Run = {
  id: string
  automationId: string
  status: TradeFlowRunStatus
  paused: boolean
  holding: boolean
  startedAt: number
  stoppedReason: string | null
}

/** Whether a bot stopped without Tyler clicking Stop. */
export function botStoppedItself(run: Pick<Run, "status" | "stoppedReason">): boolean {
  return run.status === "stopped" && run.stoppedReason !== STOPPED_BY_HAND
}

/**
 * The bots waiting on Tyler: each recipe's newest run, when it stopped itself.
 * One leaves once the recipe runs again or its run is deleted. The Needs you
 * tab, its number on Overview and the orange dot all ask this one function.
 */
export function botsNeedingYou(runs: readonly Run[]): ReadonlySet<string> {
  const newest = new Map<string, Run>()
  for (const run of runs) {
    const held = newest.get(run.automationId)
    if (!held || run.startedAt > held.startedAt) newest.set(run.automationId, run)
  }
  return new Set([...newest.values()].filter(botStoppedItself).map((run) => run.id))
}

/** What a bot is doing, in a word, with the dot for it. */
export function botStatus(run: Run, needsYou: boolean): { label: string; dot: string } {
  if (run.status === "stopped") return { label: "Stopped", dot: needsYou ? WARNING_DOT : "bg-muted-foreground" }
  if (run.status === "stopping") return { label: "Stopping", dot: "bg-muted-foreground" }
  if (run.paused) return { label: "Paused", dot: "bg-muted-foreground" }
  return { label: run.holding ? "Waiting" : "Running", dot: MADE_MONEY_DOT }
}
