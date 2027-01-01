import * as React from "react"

import { IdeaRow } from "@/components/social/commenting/commenting-windows"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { askMediumKeywordIdeas, changeMediumPublication, getMediumErrorMessage, type KeywordIdea, saveMediumKeyword } from "@/lib/api/social/medium"
import { useLoad } from "@/lib/hooks/use-load"
import { MEDIUM_KEYWORD_KIND_WORDS, mediumKeywordLabel } from "@/lib/social/medium/options"
import { showErrorToast } from "@/lib/toast/error-toast"

const keyOf = (idea: KeywordIdea) => `${idea.kind}:${idea.value}`

/** Tag and publication ideas for one project, asked for as the dropdown opens, each added to that project. */
export function MediumIdeas({ projectId, keywords, onChanged }: { projectId: string; keywords: string[]; onChanged: () => Promise<void> }) {
  const read = useLoad(() => askMediumKeywordIdeas(projectId, keywords), getMediumErrorMessage, { keys: [projectId] })
  const [added, setAdded] = React.useState<string[]>([])
  const [adding, setAdding] = React.useState<string | null>(null)
  if (read.error) return <ErrorRow message={read.error} onRetry={read.retry} />
  if (!read.data) return <LoadingRow label="Writing ideas" />
  const ideas = read.data.filter((idea) => !added.includes(keyOf(idea)))
  if (!ideas.length) return <p className="text-sm text-muted-foreground">{read.data.length ? "Every idea has been added." : "No ideas this time."}</p>

  async function add(idea: KeywordIdea) {
    setAdding(keyOf(idea))
    try {
      if (idea.kind === "publication") {
        const done = await changeMediumPublication({ change: "add", projectId, slug: idea.value })
        if (done.checkRefused) showErrorToast(`Added to Publications, but not checked yet. ${done.checkRefused}`)
      } else {
        const saved = await saveMediumKeyword({ projectId, kind: idea.kind, value: idea.value })
        if (saved.searchRefused) showErrorToast(`Saved, but not searched yet. ${saved.searchRefused}`)
      }
      setAdded((current) => [...current, keyOf(idea)])
      await onChanged()
    } catch (error) {
      showErrorToast(getMediumErrorMessage(error))
    } finally {
      setAdding(null)
    }
  }

  return (
    <div className="grid gap-2">
      {ideas.map((idea) => (
        <IdeaRow
          key={keyOf(idea)}
          label={mediumKeywordLabel(idea)}
          detail={idea.kind === "publication" ? "Publication, for the project's Publications" : MEDIUM_KEYWORD_KIND_WORDS[idea.kind]}
          busy={adding === keyOf(idea)}
          onAdd={() => void add(idea)}
        />
      ))}
    </div>
  )
}
