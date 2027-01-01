import * as React from "react"
import { CheckIcon, Loader2Icon, PlusIcon } from "lucide-react"

import { FormDropdown, FormSection } from "@/components/shared/clicked-dropdown"
import { Button } from "@/components/ui/button"
import { LoadingRow } from "@/components/ui/loading-row"
import {
  getRedditErrorMessage,
  suggestKeywords,
  type KeywordIdeas,
} from "@/lib/api/social/reddit/keywords"

import { Hint } from "../hint"

/**
 * Ideas for keywords and subreddits to watch, from the project's description
 * and the subreddits its posts already came from.
 *
 * Nothing is saved until its Add is pressed, and Add saves and searches
 * straight away, the same as typing it into the box. Ideas already saved in
 * the project, and blocked subreddits, never show.
 */
export function KeywordIdeasDropdown({
  projectId,
  open,
  onClose,
  onAdd,
}: {
  projectId: string
  open: boolean
  onClose: () => void
  /** Saves and searches one idea. Throws with why when it is refused. */
  onAdd: (idea: { term: string } | { subreddit: string }) => Promise<void>
}) {
  return (
    <FormDropdown open={open} title="Keyword ideas" tip="Suggested from what this project makes. Add saves one and searches it straight away." onClose={onClose}>
      <IdeasBody projectId={projectId} onAdd={onAdd} />
    </FormDropdown>
  )
}

function IdeasBody({
  projectId,
  onAdd,
}: {
  projectId: string
  onAdd: (idea: { term: string } | { subreddit: string }) => Promise<void>
}) {
  const [ideas, setIdeas] = React.useState<KeywordIdeas | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [adding, setAdding] = React.useState<string | null>(null)
  const [added, setAdded] = React.useState<Set<string>>(new Set())

  const ask = React.useCallback(
    (): Promise<void> =>
      suggestKeywords(projectId).then(
        (answer) => {
          setIdeas(answer)
          setError(null)
        },
        (failure: unknown) => setError(getRedditErrorMessage(failure))
      ),
    [projectId]
  )

  React.useEffect(() => {
    void ask()
  }, [ask])

  async function add(key: string, idea: { term: string } | { subreddit: string }) {
    setAdding(key)
    try {
      await onAdd(idea)
      setAdded((current) => new Set([...current, key]))
    } catch {
      // The caller has said why in the error toast; the idea stays offered.
    } finally {
      setAdding(null)
    }
  }

  function row(key: string, label: string, idea: { term: string } | { subreddit: string }) {
    const done = added.has(key)
    return (
      <li key={key} className="flex min-w-0 items-center justify-between gap-2">
        <Hint label={label}>
          <span className="min-w-0 truncate text-sm">{label}</span>
        </Hint>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={done || adding !== null}
          onClick={() => void add(key, idea)}
        >
          {adding === key ? <Loader2Icon className="animate-spin" /> : done ? <CheckIcon /> : <PlusIcon />}
          {done ? "Added" : "Add"}
        </Button>
      </li>
    )
  }

  if (error) {
    return (
      <div className="grid gap-3">
        <p className="text-sm text-muted-foreground">{error}</p>
        <Button type="button" variant="outline" className="justify-self-start" onClick={() => void ask()}>
          Try again
        </Button>
      </div>
    )
  }
  if (!ideas) return <LoadingRow label="Asking the AI for ideas, which takes a few seconds" />
  return (
    <>
      <FormSection title="Keywords">
        {ideas.keywords.length ? (
          <ul className="grid gap-2">{ideas.keywords.map((term) => row(`k:${term}`, term, { term }))}</ul>
        ) : (
          <p className="text-sm text-muted-foreground">No new keywords. Every idea is saved already.</p>
        )}
      </FormSection>
      <FormSection title="Subreddits to watch">
        {ideas.subreddits.length ? (
          <ul className="grid gap-2">{ideas.subreddits.map((name) => row(`s:${name}`, `r/${name}`, { subreddit: name }))}</ul>
        ) : (
          <p className="text-sm text-muted-foreground">No new subreddits. Every one is watched or blocked already.</p>
        )}
      </FormSection>
    </>
  )
}
