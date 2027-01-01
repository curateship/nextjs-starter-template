import * as React from "react"
import { Loader2Icon, TrendingUpIcon } from "lucide-react"

import { editedWhen } from "@/lib/content-app/edited-when"
import { IdeaRow } from "@/components/social/commenting/commenting-windows"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { askXKeywordIdeas, getXErrorMessage, loadXIdeaAccounts, saveXKeyword, type XIdeas as Ideas, type XKeywordIdea } from "@/lib/api/social/x"
import { useLoad } from "@/lib/hooks/use-load"
import { X_KEYWORD_KIND_WORDS, type XKeywordKind, xKeywordLabel } from "@/lib/social/x/options"
import { shortCount } from "@/lib/social/x/wording"
import { showErrorToast } from "@/lib/toast/error-toast"

/** How often the accounts look-up is asked about while it runs. */
const LOOKUP_POLL_MS = 2_000

/** Search word and account ideas for one project, asked for as the dropdown opens, each added to that project. */
export function XIdeas({ projectId, keywords, onChanged }: { projectId: string; keywords: string[]; onChanged: () => Promise<void> }) {
  const read = useLoad(() => askXKeywordIdeas(projectId, keywords), getXErrorMessage, { keys: [projectId] })
  if (read.error) return <ErrorRow message={read.error} onRetry={read.retry} />
  if (!read.data) return <LoadingRow label="Writing ideas" />
  return (
    <IdeasList
      key={read.data.lookupJobId ?? "none"}
      ideas={read.data}
      onAdd={async (input) => {
        try {
          const saved = await saveXKeyword({ projectId, kind: input.kind, value: input.value })
          if (saved.searchRefused) showErrorToast(`Saved, but not searched yet. ${saved.searchRefused}`)
          await onChanged()
          return true
        } catch (error) {
          showErrorToast(getXErrorMessage(error))
          return false
        }
      }}
    />
  )
}

type FoundAccount = { handle: string; name: string; followers: number | null }

/**
 * The ideas: search words and hashtags at once, trending ones marked with
 * the place X tuned them to (part 15), then the accounts the AI named, shown
 * only once a search account has seen they exist on X (part 14).
 */
function IdeasList({ ideas, onAdd }: { ideas: Ideas; onAdd: (input: { kind: XKeywordKind; value: string }) => Promise<boolean> }) {
  const [added, setAdded] = React.useState<Set<string>>(new Set())
  const [adding, setAdding] = React.useState<string | null>(null)
  const [lookup, setLookup] = React.useState<{ done: boolean; error: string; found: FoundAccount[] }>({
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
      loadXIdeaAccounts(jobId).then(
        (answer) => {
          if (!live) return
          setLookup(answer)
          if (!answer.done) timer = setTimeout(ask, LOOKUP_POLL_MS)
        },
        (failure: unknown) => {
          if (live) setLookup({ done: true, error: `The look-up could not be read. ${getXErrorMessage(failure)}`, found: [] })
        }
      )
    }
    ask()
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [ideas.lookupJobId])

  async function add(key: string, input: { kind: XKeywordKind; value: string }) {
    setAdding(key)
    try {
      if (await onAdd(input)) setAdded((current) => new Set(current).add(key))
    } finally {
      setAdding(null)
    }
  }

  const words = ideas.ideas.filter((idea) => !added.has(ideaKey(idea)))
  const accounts = lookup.found.filter((account) => !added.has(`account:${account.handle}`))

  return (
    <div className="grid gap-6">
      <section className="grid gap-2" aria-label="Search words and hashtags">
        <p className="text-xs font-medium text-muted-foreground">Search words and hashtags</p>
        {ideas.trends ? (
          <p className="text-xs text-muted-foreground">
            Trends were read for {ideas.trends.place || "the search account's place"}, {editedWhen(ideas.trends.readAt)}. X picks
            trends by where the search account&apos;s proxy is.
          </p>
        ) : null}
        {words.length ? (
          words.map((idea) => {
            const key = ideaKey(idea)
            return (
              <IdeaRow
                key={key}
                label={xKeywordLabel(idea)}
                detail={
                  idea.trending ? (
                    <span className="inline-flex items-center gap-1">
                      <TrendingUpIcon className="size-3" aria-hidden="true" />
                      Trending{ideas.trends?.place ? ` in ${ideas.trends.place}` : ""}
                    </span>
                  ) : (
                    X_KEYWORD_KIND_WORDS[idea.kind]
                  )
                }
                busy={adding === key}
                onAdd={() => void add(key, { kind: idea.kind, value: idea.value })}
              />
            )
          })
        ) : (
          <p className="text-sm text-muted-foreground">{ideas.ideas.length ? "Every idea has been added." : "No search word ideas this time."}</p>
        )}
      </section>
      <section className="grid gap-2" aria-label="Accounts worth watching">
        <p className="text-xs font-medium text-muted-foreground">Accounts worth watching</p>
        {ideas.lookupRefused ? (
          <p className="text-sm text-muted-foreground">The accounts could not be looked up on X. {ideas.lookupRefused}</p>
        ) : !ideas.lookupJobId ? (
          <p className="text-sm text-muted-foreground">The AI named no accounts this time.</p>
        ) : !lookup.done ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2Icon className="size-4 animate-spin" aria-hidden="true" />
            Looking the accounts up on X, so only ones that exist are offered
          </p>
        ) : lookup.error ? (
          <p className="text-sm text-muted-foreground">{lookup.error}</p>
        ) : accounts.length ? (
          accounts.map((account) => {
            const key = `account:${account.handle}`
            return (
              <IdeaRow
                key={key}
                label={`@${account.handle}`}
                detail={[account.name, account.followers === null ? null : `${shortCount(account.followers)} followers`].filter(Boolean).join(" · ")}
                busy={adding === key}
                onAdd={() => void add(key, { kind: "account", value: account.handle })}
              />
            )
          })
        ) : (
          <p className="text-sm text-muted-foreground">{lookup.found.length ? "Every account has been added." : "None of the accounts the AI named exist on X."}</p>
        )}
      </section>
    </div>
  )
}

function ideaKey(idea: XKeywordIdea): string {
  return `${idea.kind}:${idea.value}`
}
