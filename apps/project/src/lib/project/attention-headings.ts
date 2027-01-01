/**
 * The headings of the site admin's Needs you tab, top to bottom: on My
 * dashboard across every team (Tyler, 6 Nov 2026: "Every task that needs
 * you"), and on the Team dashboard for one team. A task that fits two sits
 * under the first. Shared by the server, which sorts tasks under them, and the
 * tab, which draws them.
 */
export const ATTENTION_HEADINGS = [
  "handed",
  "waiting",
  "unassigned",
  "stuck",
  "overdue",
  "not_accepted",
  "review_waiting",
  "picked_many",
  "untouched",
  "due",
] as const
export type AttentionHeading = (typeof ATTENTION_HEADINGS)[number]

export const ATTENTION_LABEL: Record<AttentionHeading, string> = {
  handed: "Handed to you",
  waiting: "Waiting on you",
  unassigned: "No one on it",
  stuck: "Stuck",
  overdue: "Overdue",
  not_accepted: "Handed over, not accepted",
  review_waiting: "Waiting for review",
  picked_many: "Picked on 3+ days",
  untouched: "Untouched",
  due: "Due this week",
}
