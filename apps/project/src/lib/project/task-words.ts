import type { RepeatRule } from "@/lib/api/project/tasks"
import { TASK_STATUS_LABEL, type TaskStatus } from "@/lib/project/rules"

/**
 * A status's own dot, beside its name on the Board's column headings and in a
 * task's Status line. Beside the word everywhere but after an open task's
 * name, where a click says it in words.
 */
export const STATUS_DOT: Record<TaskStatus, string> = {
  todo: "bg-amber-500",
  doing: "bg-blue-500",
  done: "bg-green-600",
  stuck: "bg-red-500",
  archived: "bg-muted-foreground/50",
}

/** A status for the dot after an open task's name. */
export const taskStatus = (status: TaskStatus) => ({ label: TASK_STATUS_LABEL[status], dot: STATUS_DOT[status] })

/** What a repeat is called, in its line of Details and in its list. */
export const REPEAT_LABEL: Record<RepeatRule["every"], string> = {
  workday: "Every work day",
  week: "Every week",
  two_weeks: "Every 2 weeks",
  month: "Every month",
  quarter: "Every 3 months",
  last_workday: "Last work day of the month",
}
