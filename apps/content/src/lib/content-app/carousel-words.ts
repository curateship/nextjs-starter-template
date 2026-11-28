import { projectDescriptionText } from "@/lib/social/project-description"
import { scriptText, type AnalysisPieces } from "@/lib/viral/analysis"
import type { VaultItem } from "@/lib/viral/vault"
import { segmentRoleLabels } from "@/lib/viral/viral-breakdown"

/**
 * What Make a carousel hands the AI to write from (`make-carousel-button.tsx`):
 * a found video's analysis, or a vault idea, as plain words. The AI writes
 * one slide per point it finds in them.
 */

/** An analysed video: its title, the script written for the project, and why the original worked. */
export function analysisWords(title: string, pieces: AnalysisPieces, script: AnalysisPieces["script"] = pieces.script): string {
  return [
    title.trim(),
    scriptText(script, segmentRoleLabels),
    `Why the original worked: ${pieces.whyItWorks.hook} ${pieces.whyItWorks.whySpread}`.trim(),
  ]
    .filter(Boolean)
    .join("\n\n")
}

/** A vault idea: its analysis when it has one, else the saved post's words, else your own idea's words. */
export function vaultIdeaWords(item: VaultItem): string {
  if (item.analysis) return analysisWords(item.title, item.analysis, item.editedScript ?? item.analysis.script)
  if (item.post) return [item.title, item.post.title, item.post.text].map((part) => part.trim()).filter(Boolean).join("\n\n")
  const own = item.kind === "own" ? projectDescriptionText(item.notes) : item.notes
  return [item.title, own].map((part) => part.trim()).filter(Boolean).join("\n\n")
}
