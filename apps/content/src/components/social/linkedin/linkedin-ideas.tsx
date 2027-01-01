import * as React from "react"
import { Loader2Icon } from "lucide-react"

import { IdeaRow } from "@/components/social/commenting/commenting-windows"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import {
  askLinkedinKeywordIdeas,
  getLinkedinErrorMessage,
  loadLinkedinIdeaPeople,
  saveLinkedinKeyword,
  type LinkedinFoundPerson,
  type LinkedinIdeas as Ideas,
  type LinkedinKeywordIdea,
} from "@/lib/api/social/linkedin"
import { useLoad } from "@/lib/hooks/use-load"
import { LINKEDIN_KEYWORD_KIND_WORDS, type LinkedinKeywordKind, linkedinKeywordLabel } from "@/lib/social/linkedin/options"
import { shortCount } from "@/lib/social/x/wording"
import { showErrorToast } from "@/lib/toast/error-toast"

/** How often the people look-up is asked about while it runs. */
const LOOKUP_POLL_MS = 2_000

/** Search word and people ideas for one project, asked for as the dropdown opens, each added to that project. */
export function LinkedinIdeas({ projectId, keywords, onChanged }: { projectId: string; keywords: string[]; onChanged: () => Promise<void> }) {
  const read = useLoad(() => askLinkedinKeywordIdeas(projectId, keywords), getLinkedinErrorMessage, { keys: [projectId] })
  if (read.error) return <ErrorRow message={read.error} onRetry={read.retry} />
  if (!read.data) return <LoadingRow label="Writing ideas" />
  return (
    <IdeasList
      key={read.data.lookupJobId ?? "none"}
      ideas={read.data}
      onAdd={async (input) => {
        try {
          const saved = await saveLinkedinKeyword({ projectId, kind: input.kind, value: input.value })
          if (saved.searchRefused) showErrorToast(`Saved, but not searched yet. ${saved.searchRefused}`)
          await onChanged()
          return true
        } catch (error) {
          showErrorToast(getLinkedinErrorMessage(error))
          return false
        }
      }}
    />
  )
}

/**
 * The ideas: search words and hashtags at once, then the people and pages the
 * AI named, shown only once a search account has seen they exist on LinkedIn
 * (part 16).
 */
function IdeasList({ ideas, onAdd }: { ideas: Ideas; onAdd: (input: { kind: LinkedinKeywordKind; value: string }) => Promise<boolean> }) {
  const [added, setAdded] = React.useState<Set<string>>(new Set())
  const [adding, setAdding] = React.useState<string | null>(null)
  const [lookup, setLookup] = React.useState<{ done: boolean; error: string; found: LinkedinFoundPerson[] }>({
    done: ideas.lookupJobId === null,
    error: "",
    found: [],
  })

  // The look-up runs in a search account's browser, so it is asked about
  // every two seconds until it has finished.
  React.useEffect(() => {
    const jobId = ideas.lookupJobId
    if (!jobId) return
    let live = true
    let timer: ReturnType<typeof setTimeout> | undefined
    const ask = () => {
      loadLinkedinIdeaPeople(jobId).then(
        (answer) => {
          if (!live) return
          setLookup(answer)
          if (!answer.done) timer = setTimeout(ask, LOOKUP_POLL_MS)
        },
        (failure: unknown) => {
          if (live) setLookup({ done: true, error: `The look-up could not be read. ${getLinkedinErrorMessage(failure)}`, found: [] })
        }
      )
    }
    ask()
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [ideas.lookupJobId])

  async function add(key: string, input: { kind: LinkedinKeywordKind; value: string }) {
    setAdding(key)
    try {
      if (await onAdd(input)) setAdded((current) => new Set(current).add(key))
    } finally {
      setAdding(null)
    }
  }

  const words = ideas.ideas.filter((idea) => !added.has(ideaKey(idea)))
  const people = lookup.found.filter((person) => !added.has(`${person.kind}:${person.slug}`))

  return (
    <div className="grid gap-6">
      <section className="grid gap-2" aria-label="Search words and hashtags">
        <p className="text-xs font-medium text-muted-foreground">Search words and hashtags</p>
        {words.length ? (
          words.map((idea) => {
            const key = ideaKey(idea)
            return (
              <IdeaRow
                key={key}
                label={linkedinKeywordLabel(idea)}
                detail={LINKEDIN_KEYWORD_KIND_WORDS[idea.kind]}
                busy={adding === key}
                onAdd={() => void add(key, { kind: idea.kind, value: idea.value })}
              />
            )
          })
        ) : (
          <p className="text-sm text-muted-foreground">{ideas.ideas.length ? "Every idea has been added." : "No search word ideas this time."}</p>
        )}
      </section>
      <section className="grid gap-2" aria-label="People and pages worth watching">
        <p className="text-xs font-medium text-muted-foreground">People and pages worth watching</p>
        {ideas.lookupRefused ? (
          <p className="text-sm text-muted-foreground">They could not be looked up on LinkedIn. {ideas.lookupRefused}</p>
        ) : !ideas.lookupJobId ? (
          <p className="text-sm text-muted-foreground">The AI named nobody this time.</p>
        ) : !lookup.done ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2Icon className="size-4 animate-spin" aria-hidden="true" />
            Looking them up on LinkedIn, so only ones that exist are offered
          </p>
        ) : lookup.error ? (
          <p className="text-sm text-muted-foreground">{lookup.error}</p>
        ) : people.length ? (
          people.map((person) => {
            const key = `${person.kind}:${person.slug}`
            return (
              <IdeaRow
                key={key}
                label={person.name || linkedinKeywordLabel({ kind: person.kind, value: person.slug })}
                detail={[
                  linkedinKeywordLabel({ kind: person.kind, value: person.slug }),
                  person.headline || null,
                  person.followers === null ? null : `${shortCount(person.followers)} followers`,
                ]
                  .filter(Boolean)
                  .join(" · ")}
                busy={adding === key}
                onAdd={() => void add(key, { kind: person.kind, value: person.slug })}
              />
            )
          })
        ) : (
          <p className="text-sm text-muted-foreground">{lookup.found.length ? "Every one has been added." : "None of the people or pages the AI named exist on LinkedIn."}</p>
        )}
      </section>
    </div>
  )
}

function ideaKey(idea: LinkedinKeywordIdea): string {
  return `${idea.kind}:${idea.value}`
}
