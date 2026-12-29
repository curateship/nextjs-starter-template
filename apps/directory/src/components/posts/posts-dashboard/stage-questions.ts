import { POST_STAGE_LABELS, type DraftStage } from "@/lib/posts/post-stages"

export type StageQuestion = { title: string; description: string; label: string }

/** Asked before a post goes out. */
export function publishQuestion(title: string): StageQuestion {
  return { title: `Publish ${title}?`, description: "Everyone can read it.", label: "Publish" }
}

export function takeDownQuestion(title: string, to: DraftStage, waiting: boolean): StageQuestion {
  return {
    title: `Take down ${title}?`,
    description: `Its page stops existing, and it goes to ${POST_STAGE_LABELS[to]}. Nothing is deleted.${waiting ? " The change you have waiting stays in it." : ""}`,
    label: "Take down",
  }
}

export const ADDRESS_KEPT = "Another post took the new address, so this one kept the address readers knew."
