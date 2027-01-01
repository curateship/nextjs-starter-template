import type { PickQuestion } from "@/components/shared/picked-value"
import { changePostsStatus, movePostToStage } from "@/lib/api/posts/posts"
import { type DraftStage, POST_STAGE_LABELS, type PostStage } from "@/lib/posts/post-stages"
import { showErrorToast } from "@/lib/toast/error-toast"

/** Asked before a post goes out. */
export function publishQuestion(title: string): PickQuestion {
  return { title: `Publish ${title}?`, description: "Everyone can read it.", confirmLabel: "Publish" }
}

export function takeDownQuestion(title: string, to: DraftStage, waiting: boolean): PickQuestion {
  return {
    title: `Take down ${title}?`,
    description: `Its page stops existing, and it goes to ${POST_STAGE_LABELS[to]}. Nothing is deleted.${waiting ? " The change you have waiting stays in it." : ""}`,
    confirmLabel: "Take down",
  }
}

/** What moving a post there asks first, from its Status line and its Status cell. Nothing between two drafts. */
export function stageQuestion(post: { title: string; stage: PostStage; waiting: boolean }, to: PostStage): PickQuestion | null {
  if (to === "published") return publishQuestion(post.title)
  return post.stage === "published" ? takeDownQuestion(post.title, to, post.waiting) : null
}

export const ADDRESS_KEPT = "Another post took the new address, so this one kept the address readers knew."

/** Moves one post to a stage. A published one is taken down first. */
export async function movePost(post: { id: string; stage: PostStage }, to: PostStage) {
  if (to !== "published" && post.stage !== "published") return movePostToStage(post.id, to)
  const { keptAddress, kept } = await changePostsStatus([post.id], to === "published" ? "published" : "draft")
  if (kept[0]) throw new Error(kept[0].reason)
  if (to !== "published" && to !== "ready") await movePostToStage(post.id, to)
  if (keptAddress.length) showErrorToast(ADDRESS_KEPT)
}
