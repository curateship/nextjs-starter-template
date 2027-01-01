import type { RecordStatus } from "@/components/shared/record-status"
import { STATUS_DOT, type StatusTone } from "@/components/shared/status-label"
import { cn } from "@/lib/utils"

/**
 * How a program, a workout or a client stands: one coloured dot and a word,
 * the same everywhere (Tyler, 1 Jan 2027, pick 15). Orange is kept for what
 * needs a look.
 */
type FitnessState =
  | "active"
  | "notActive"
  | "paused"
  | "archived"
  | "sample"
  | "finished"
  | "unfinished"
  | "linked"
  | "invited"

const STATES: Record<FitnessState, { label: string; tone: StatusTone }> = {
  active: { label: "Active", tone: "live" },
  notActive: { label: "Not active", tone: "quiet" },
  paused: { label: "Paused", tone: "coming" },
  archived: { label: "Archived", tone: "quiet" },
  sample: { label: "Sample", tone: "quiet" },
  finished: { label: "Finished", tone: "live" },
  unfinished: { label: "Unfinished", tone: "waiting" },
  linked: { label: "Linked", tone: "live" },
  invited: { label: "Waiting for an answer", tone: "waiting" },
}

/** The one state a program is in: what stops it comes before what it is. */
export function programState(program: { archived: boolean; paused: boolean; isActive: boolean; sample?: boolean }): FitnessState {
  if (program.archived) return "archived"
  if (program.sample) return "sample"
  if (program.paused) return "paused"
  return program.isActive ? "active" : "notActive"
}

/** The same state as the dot after an open record's name. */
export function recordStatus(state: FitnessState): RecordStatus {
  return { label: STATES[state].label, dot: STATUS_DOT[STATES[state].tone] }
}

export function StateWords({ state, className }: { state: FitnessState; className?: string }) {
  const { label, tone } = STATES[state]
  return (
    <span data-state-word={state} className={cn("inline-flex min-w-0 items-center gap-1.5 text-[13px] whitespace-nowrap", className)}>
      <span aria-hidden className={cn("size-2 shrink-0 rounded-full", STATUS_DOT[tone])} />
      {label}
    </span>
  )
}
