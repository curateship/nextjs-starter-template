import * as React from "react"

import { NewKeywordDropdown, type NewKeywordOpen } from "@/components/content-app/new-keyword"
import { useProjectPick } from "@/components/content-app/project-pick-field"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { REDDIT_SORTS, REDDIT_WINDOWS, type RedditSort, type RedditWindow } from "@/lib/social/reddit/options"
import { showErrorToast } from "@/lib/toast/error-toast"

/** Plain words for each of Reddit's sorts, with the measured one first. */
const SORT_LABELS: Record<RedditSort, string> = {
  relevance: "Best match",
  new: "Newest",
  top: "Most upvoted",
  comments: "Most replied to",
}

const WINDOW_LABELS: Record<RedditWindow, string> = {
  hour: "Past hour",
  day: "Past day",
  week: "Past week",
  month: "Past month",
  year: "Past year",
  all: "Any time",
}

export type NewRedditKeywordInput = { term: string; sort: RedditSort; timeWindow: RedditWindow; subreddits: string[]; projectId?: string }

/** Reddit's New keyword: the project, when asked, then the words, the subreddits, Reddit's order and how far back. */
export function NewRedditKeyword({
  projects,
  onAdd,
  ...dropdown
}: NewKeywordOpen & {
  /** The projects to pick from, first in the box; null when the keyword's project is already known. */
  projects: readonly { id: string; name: string }[] | null
  /** Saves and searches it. False keeps the form open with what was typed, having said why. */
  onAdd: (input: NewRedditKeywordInput) => Promise<boolean>
}) {
  const { projectId, field: projectField } = useProjectPick(projects)
  const [term, setTerm] = React.useState("")
  const [subreddits, setSubreddits] = React.useState("")
  const [sort, setSort] = React.useState<RedditSort>("relevance")
  const [timeWindow, setTimeWindow] = React.useState<RedditWindow>("week")
  const [adding, setAdding] = React.useState(false)
  const [tried, setTried] = React.useState(false)

  /** The subreddits as typed, split on commas. */
  const listed = subreddits
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean)
  /** No words and one subreddit is a watch, which lists that subreddit's new posts. */
  const watch = !term.trim() && listed.length === 1
  const empty = !term.trim() && !listed.length

  async function add() {
    if (adding) return
    if (empty) {
      setTried(true)
      return showErrorToast("Type some words, or name one subreddit to watch.")
    }
    setAdding(true)
    try {
      if (!(await onAdd({ term: term.trim(), sort, timeWindow, subreddits: listed, projectId }))) return
      setTerm("")
      setSubreddits("")
      setTried(false)
      dropdown.onOpenChange(false)
    } finally {
      setAdding(false)
    }
  }

  return (
    <NewKeywordDropdown {...dropdown} busy={adding} onSubmit={() => void add()}>
      {projectField}
      <div className="grid gap-2">
        <FieldLabel htmlFor="promo-keyword-term" hint="Leave it empty and name one subreddit to watch that subreddit's new posts instead.">
          What to search Reddit for
        </FieldLabel>
        <Input
          id="promo-keyword-term"
          value={term}
          autoFocus
          aria-invalid={(tried && empty) || undefined}
          onChange={(event) => setTerm(event.target.value)}
          placeholder="project management tool"
          maxLength={200}
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="promo-keyword-subs">Only these subreddits</Label>
        <Input id="promo-keyword-subs" value={subreddits} onChange={(event) => setSubreddits(event.target.value)} placeholder="Leave empty to search all of Reddit" />
      </div>
      {/* A watch reads the subreddit's newest posts, so Reddit's order and how far back mean nothing to it. */}
      {watch ? (
        <p className="text-xs text-muted-foreground">
          No words, one subreddit: this watches r/{listed[0].replace(/^(https?:\/\/(www\.)?reddit\.com)?\/?r\//i, "")}&apos;s new posts, newest first.
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <div className="grid min-w-0 gap-2">
            <Label htmlFor="promo-keyword-sort">Reddit&apos;s order</Label>
            <Select value={sort} onValueChange={(value) => setSort(value as RedditSort)}>
              <SelectTrigger id="promo-keyword-sort" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {REDDIT_SORTS.map((value) => (
                  <SelectItem key={value} value={value}>
                    {SORT_LABELS[value]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid min-w-0 gap-2">
            <Label htmlFor="promo-keyword-window">How far back</Label>
            <Select value={timeWindow} onValueChange={(value) => setTimeWindow(value as RedditWindow)}>
              <SelectTrigger id="promo-keyword-window" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {REDDIT_WINDOWS.map((value) => (
                  <SelectItem key={value} value={value}>
                    {WINDOW_LABELS[value]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      )}
    </NewKeywordDropdown>
  )
}
