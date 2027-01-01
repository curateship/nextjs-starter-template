import type * as React from "react"
import type { LucideIcon } from "lucide-react"

import type { ModuleKeywords } from "@/components/content-app/module-keywords-list"
import type { CrmFrame } from "@/components/crm/crm-frame"
import type { RecordAction } from "@/components/shared/record-footer"
import type { StatusTone } from "@/components/shared/status-label"
import type { RecordWork } from "@/components/shared/three-panel/record-actions"
import type { JobCounts } from "@/lib/api/social/jobs"
import type { ScopeProject } from "@/lib/content-app/every-project"
import type { CommentingNetwork } from "@/lib/social/sides"

/**
 * X, LinkedIn and Medium in Commenting, as one dashboard sees them
 * (`workspace/docs/commenting.md`). Each network turns what its own server
 * answers into these rows (`x/x-commenting.tsx` and the like), and one set of
 * lists and records draws all three (`commenting-module.tsx`).
 */

export type PostsTab = "new" | "replied" | "skipped"
/** The lists every network has, by one name each; the address keeps the network's own. */
export type CommentingTab = PostsTab | "today" | "sent"

/** A small mark before or beside a post's words. */
export type PostChip = { words: string; kind: "mark" | "buyer" | "watched" | "feed" | "locked" | "read" }

/** Somebody's post a keyword found. */
export type FoundPost = {
  id: string
  /** Its title, or its first words. */
  title: string
  /** Who wrote it, and their job where the network says it. */
  by: string
  projectId: string
  projectName: string
  postedAt: Date | string | null
  band: "strong" | "possible" | "low"
  /** Best to answer first, highest first. Never shown. */
  rank: number
  /** Why it is where it is, in plain words. */
  reason: string
  status: "new" | "shortlisted" | "skipped" | "commented"
  url: string
  chips: PostChip[]
  /** Every keyword that found it. */
  keywords: string[]
  /** One per column of `figures`, null while it has not been read. */
  figures: (number | null)[]
  /** Who can be hidden for good from here: "Hide @x". None on a post already answered. */
  hides: { kind: string; label: string }[]
}

/** Somebody's reply under one of ours, or a post naming an account, with the box that answers it. `Box` is the network's own. */
export type WaitingAnswer<Box> = {
  id: string
  projectId: string
  projectName: string
  who: string
  text: string
  /** What of ours it answers, in a few words. */
  about: string
  /** The account it was written to, as the network writes it. */
  account: string
  postedAt: Date | string | null
  answered: boolean
  /** Its own page on the network, where it has one. */
  url: string | null
  /** Where what it answers opens: a reply on Sent, or a post of your own on the project's page. */
  opens: { sent: string } | { own: string; tab: string } | null
  /** Null once the account it was written to is gone. */
  box: Box | null
}

/** One reply of ours, sent or failed. */
export type SentRow<Box> = {
  id: string
  projectId: string
  projectName: string
  /** "Reply", "Quote", "Answer". */
  kind: string
  /** What it answered, for the row's name. */
  title: string
  text: string
  /** The account it went from, as the network writes it. */
  account: string | null
  /** Whose post, and its words. */
  target: { label: string; value: string; words: string; url: string }
  status: "waiting" | "posted" | "failed"
  stillVisible: boolean | null
  lastError: string
  mayHaveLanded: boolean
  /** A phone's failure that may have landed is never sent again. */
  canRetry: boolean
  sentAt: Date | string
  checkedAt: Date | string | null
  editedAt: Date | string | null
  deletedAt: Date | string | null
  figures: (number | null)[]
  toAnswer: number
  /** Its own page on the network, "" until it is up. */
  url: string
  /** Close to another account's words. */
  similarTo: string
  /** Anything else worth a line: "Help only", "Answered the line …". */
  facts: { label: string; value: string }[]
  /** The longest new words it takes, or null where it can't be changed. */
  editLimit: number | null
  canDelete: boolean
  /** The replies under it. Null until a check has read them. */
  answers: WaitingAnswer<Box>[] | null
}

/** A figure a network counts, a column of its lists and a line of its records. */
export type Figure = { label: string; icon: LucideIcon }

/** What is read with a project's module on every network. */
export type ModuleView = {
  keywords: { id: string; label: string }[]
  paused: boolean
  jobs: JobCounts
  counts: { toLook: number; skipped: number; failed: number; toAnswer: number }
  spend: { totalCents: number; days?: { day: string; cents: number }[] }
}

/** The account picked beside Post, and the company page it speaks as, where the network has them. */
export type Speaker = { accountId: string; pageId: string }

/** What a post's record is handed, whichever network it is on. */
export type PostPanelProps<View, Detail> = {
  projectId: string
  /** The project's accounts and the rest, null while they are read. */
  view: View | null
  openId: string
  /** What its row knows, null for a post that is not in the list. */
  row: FoundPost | null
  post: Detail | null
  loading: boolean
  /** Whether the record names its project, while every project's posts show. */
  projectName: string | null
  speaker: Speaker | null
  onSpeaker: (speaker: Speaker | null) => void
  /** What the row can have done to it: Skip, Open on, Hide. */
  actions: RecordAction[]
  onChanged: () => Promise<void>
  /** Reads the accounts again, after one is added or taken out. */
  onAccounts: () => Promise<void>
  onRetry: () => void
}

/** A dropdown of the list's ⋮ that one network alone has, such as LinkedIn's Groups. */
export type OwnWindow<View> = {
  key: string
  label: string
  icon: LucideIcon
  /** Asked first while every project shows: "Groups belong to one project. Whose are they?" */
  question: string
  Draw: React.ComponentType<{ projectId: string; view: View | null; onClose: () => void; onChanged: () => Promise<void> }>
}

/** What a list only one network has is handed, so its header is the other lists' own. */
export type MoreListProps = {
  frame: CrmFrame
  tabs: React.ReactNode
  filter: React.ReactNode
  view: React.ReactNode
  windows: React.ReactNode
  search: { q?: string; open?: string; page?: number; size?: number }
  /** The projects whose rows show. */
  scope: readonly ScopeProject[]
  onChanged: () => Promise<void>
}

/** A network's half of Commenting: its reads, its words and its changes. */
export type CommentingDef<View extends ModuleView, Detail, Box> = {
  network: CommentingNetwork
  /** "X", "Medium". */
  name: string
  /** The network's own name for each list, as the address keeps it. */
  tabs: Record<CommentingTab, string>
  /** What the network calls a post and a reply: "story", "response". */
  post: { one: string; many: string }
  reply: { one: string; many: string }
  figures: Figure[]
  sentFigures: Figure[]
  describeError: (error: unknown) => string
  /** What New keyword asks and saves (`commenting-keyword-networks.ts`). */
  keywords: Pick<ModuleKeywords<{ id: string }>, "form" | "save" | "message">
  readView: (projectId: string) => Promise<View>
  readPosts: (project: ScopeProject, input: { keywordId: string | null; tab: PostsTab; words: string }) => Promise<FoundPost[]>
  readPost: (id: string, speaker: Speaker | null) => Promise<Detail>
  readToday: (project: ScopeProject) => Promise<{ posts: FoundPost[]; answers: WaitingAnswer<Box>[] }>
  readSent: (project: ScopeProject, list: "sent" | "failed") => Promise<SentRow<Box>[]>
  replied: (view: View) => number
  /** Nothing is read without this: a search account, or Medium's reader. */
  canSearch: (view: View) => boolean
  /** What an empty To look at says once there are keywords to search. */
  emptyLine: string
  /** What typed words look through that the list does not show, or "". */
  searchLine: string
  /** Lines over the list about why nothing new comes in, such as an account resting today. */
  warnings: (views: View[]) => React.ReactNode[]
  /** A quiet line under the header, such as how many views a search account has left. */
  notice: (view: View) => string | null
  skip: (ids: string[]) => Promise<{ completed: string[]; skipped: string[] }>
  /** What a skipped post leaves half-typed in the browser. */
  keptNames: string[]
  hide: (postId: string, kind: string) => Promise<unknown>
  hidden: (view: View) => { id: string; name: string }[]
  hiddenWords: { title: string; none: string }
  show: (hiddenId: string) => Promise<unknown>
  spendParts: (view: View) => { label: string; cents: number }[]
  searchAll: (projectId: string) => Promise<{ queued: number }>
  ideas: { title: string; Draw: React.ComponentType<{ projectId: string; keywords: string[]; onChanged: () => Promise<void> }>; tip: string }
  windows?: OwnWindow<View>[]
  /** Reads these again on the network, as many as one click takes. */
  check: (ids: string[]) => Promise<unknown>
  edit: (id: string, text: string) => Promise<{ similarTo?: string } | unknown>
  /** How long words count as, where the network counts a link short. */
  lengthOf?: (text: string) => number
  remove: (id: string) => Promise<unknown>
  deal: (id: string, what: "retry" | "dismiss") => Promise<{ similarTo?: string } | unknown>
  /** What only this network's sent replies can do, such as LinkedIn's Connect. */
  sentActions?: (row: SentRow<Box>, work: RecordWork) => RecordAction[]
  /** Lines of a sent reply only this network has. */
  SentLines?: React.ComponentType<{ row: SentRow<Box>; work: RecordWork }>
  /** Another list before Keywords that only this network has, such as LinkedIn's People. */
  more?: { view: string; label: string; count: (view: View) => number; Draw: React.ComponentType<MoreListProps> }
  PostPanel: React.ComponentType<PostPanelProps<View, Detail>>
  AnswerBox: React.ComponentType<Box & { onChanged: () => Promise<void> }>
}

/** How a sent reply stands, in the words every network uses (Polish/22 Part 41). */
export function sentStatus(row: Pick<SentRow<unknown>, "status" | "stillVisible" | "deletedAt" | "mayHaveLanded">, name: string): { label: string; tone: StatusTone } {
  if (row.deletedAt) return { label: "Deleted by you", tone: "quiet" }
  if (row.status === "waiting") return { label: "On its way", tone: "coming" }
  if (row.status === "failed") return row.mayHaveLanded ? { label: `May be on ${name}`, tone: "waiting" } : { label: "Failed", tone: "wrong" }
  if (row.stillVisible === null) return { label: "Not read yet", tone: "waiting" }
  return row.stillVisible ? { label: "There", tone: "live" } : { label: "Gone", tone: "wrong" }
}

/**
 * A short id for a row the server has none for, such as somebody's reply under
 * ours, whose own id repeats when it answers two of them. The address takes
 * letters and digits, 40 at most.
 */
export function rowKey(...parts: string[]): string {
  const text = parts.join(":")
  let a = 0x811c9dc5
  let b = 0x1000193
  for (let at = 0; at < text.length; at += 1) {
    a = Math.imul(a ^ text.charCodeAt(at), 0x01000193) >>> 0
    b = Math.imul(b + text.charCodeAt(at), 0x85ebca6b) >>> 0
  }
  return `${parts[0]}-${a.toString(36)}${b.toString(36)}`
}

/** What was warned about the words once they were on their way: they still go. */
export const similarWords = (answer: unknown) =>
  typeof answer === "object" && answer !== null && "similarTo" in answer && typeof answer.similarTo === "string" && answer.similarTo ? `It still goes. ${answer.similarTo}` : null
