/**
 * Where a post has got to (task posts/01, Part 3; Tyler, 29 Dec 2026: "The
 * same four everywhere"): the Posts row's tabs and the
 * Stage row in a post's ⋮.
 *
 * Published is `status`, which every public read goes by. The other three are
 * `stage` on a draft. A published post is kept at Ready, where it goes when it
 * is taken down.
 */

export const DRAFT_STAGES = ["idea", "writing", "ready"] as const
export type DraftStage = (typeof DRAFT_STAGES)[number]

export const POST_STAGES = ["published", "ready", "writing", "idea"] as const
export type PostStage = (typeof POST_STAGES)[number]

export const POST_STAGE_LABELS: Record<PostStage, string> = {
  published: "Published",
  ready: "Ready",
  writing: "Writing",
  idea: "Idea",
}

/** The Posts list's tabs. Needs you holds posts from Ready and Published that are waiting on an admin, and they stay in their own tab too. */
export const POST_TABS = ["published", "needs-you", "ready", "writing", "idea"] as const
export type PostTab = (typeof POST_TABS)[number]
export const POST_TAB_LABELS: Record<PostTab, string> = { ...POST_STAGE_LABELS, "needs-you": "Needs you" }

export function readDraftStage(value: unknown): DraftStage {
  return DRAFT_STAGES.find((stage) => stage === value) ?? "writing"
}

/** The one word for where a post is, from its two columns. */
export function postStageOf(post: { status: string; stage: string }): PostStage {
  return post.status === "published" ? "published" : readDraftStage(post.stage)
}
