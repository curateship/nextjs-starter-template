import type { LucideIcon } from "lucide-react"

import type { StatusTone } from "@/components/shared/status-label"

/** One of a project's own posts on X, LinkedIn, Medium or Reddit, as every one of their lists draws it. */
export type OwnPost = {
  id: string
  title: string
  /** What it is: "Post", "Thread", "Newsletter issue". */
  kind: { label: string; icon: LucideIcon }
  account: string | null
  /** Where it went, on a network with places of its own: "r/SaaS". */
  where?: string
  status: { label: string; tone: StatusTone }
  /** In the order of the list's `figures`; null until the daily check has read one. */
  figures: (number | null | undefined)[]
  /** When it went up, or was made. */
  at: Date | string | null
  toAnswer: number
  /** It is up, so its numbers can be read again. */
  live: boolean
  /** Words the search box looks through besides the title. */
  words: string
}

/** How one of the project's own posts stands, in the words every network uses (Polish/22 Part 41). */
export function ownPostStatus(
  post: { status: "draft" | "waiting" | "posted" | "published" | "failed"; deletedAt: Date | string | null; stillVisible: boolean | null; waits?: string },
): OwnPost["status"] {
  if (post.deletedAt) return { label: "Deleted by you", tone: "quiet" }
  if (post.status === "draft") return { label: "Draft", tone: "quiet" }
  if (post.status === "waiting") return { label: post.waits || "On its way", tone: "coming" }
  if (post.status === "failed") return { label: "Failed", tone: "wrong" }
  return post.stillVisible === false ? { label: "Gone", tone: "wrong" } : { label: "Posted", tone: "live" }
}
