import * as React from "react"
import { Loader2Icon } from "lucide-react"

import { FormDropdown, WIDE_DROPDOWN } from "@/components/shared/clicked-dropdown"
import { StatusLabel, type StatusTone } from "@/components/shared/status-label"
import { FailedReason } from "@/components/social/titled-cell"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { useLoad } from "@/lib/hooks/use-load"
import { showErrorToast } from "@/lib/toast/error-toast"

/** One idea as every network shows it: the question asked, and what a post would say. */
export type ShownPostIdea = { key: string; question: string; about: string }

/**
 * Post ideas from the questions people asked in a project's finds, the same
 * dropdown on X, LinkedIn, Reddit and Medium. The AI is asked as it opens.
 * Picking one hands it to the network, which writes a post from it; the list
 * waits on that, one idea at a time, so two quick clicks never make two.
 */
export function PostIdeasDropdown<Idea extends ShownPostIdea>({
  title = "Post ideas",
  ask,
  onPick,
  describeError,
  onClose,
}: {
  title?: string
  ask: () => Promise<Idea[]>
  /** Writes a post from the idea. The dropdown closes once it is done; a failure shows in the error toast and leaves it open. */
  onPick: (idea: Idea) => Promise<void>
  describeError: (error: unknown) => string
  onClose: () => void
}) {
  const read = useLoad(ask, describeError)
  const [busy, setBusy] = React.useState<string | null>(null)
  async function pick(idea: Idea) {
    if (busy) return
    setBusy(idea.key)
    try {
      await onPick(idea)
      onClose()
    } catch (failure) {
      showErrorToast(describeError(failure))
    } finally {
      setBusy(null)
    }
  }
  return (
    <FormDropdown open title={title} tip="From what people keep asking in this project's posts. Click one and the AI writes a draft from it. Nothing is posted." width={WIDE_DROPDOWN} busy={busy !== null} onClose={onClose}>
      {read.error ? (
        <ErrorRow message={read.error} onRetry={read.retry} />
      ) : !read.data ? (
        <LoadingRow label="Reading the questions" />
      ) : read.data.length ? (
        <ul className="-mx-2 grid">
          {read.data.map((idea) => (
            <li key={idea.key}>
              <button
                type="button"
                className="grid w-full gap-0.5 rounded-md px-2 py-2 text-left hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                onClick={() => void pick(idea)}
              >
                <span className="flex items-center gap-1.5 text-sm">
                  {busy === idea.key ? <Loader2Icon className="size-3.5 animate-spin" aria-hidden="true" /> : null}
                  {idea.question}
                </span>
                <span className="text-xs text-muted-foreground">{idea.about}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">No questions found in the project&apos;s posts yet.</p>
      )}
    </FormDropdown>
  )
}

const LIST_STATUS: Record<"waiting" | "added" | "failed", { label: string; tone: StatusTone }> = {
  waiting: { label: "On its way", tone: "coming" },
  added: { label: "On the list", tone: "live" },
  failed: { label: "Failed", tone: "wrong" },
}

/** Who or what the accounts put on their public lists on X and Medium. */
export function PublicListsDropdown({
  title,
  tip,
  note,
  rows,
  onClose,
}: {
  title: string
  tip: string
  /** A line over them, such as how many of a list are the account's own. */
  note?: string
  rows: { id: string; name: string; url: string; account: string; status: "waiting" | "added" | "failed"; why: string }[]
  onClose: () => void
}) {
  return (
    <FormDropdown open title={title} tip={tip} width={WIDE_DROPDOWN} onClose={onClose}>
      {note ? <p className="text-xs text-muted-foreground">{note}</p> : null}
      {rows.length ? (
        <ul className="grid gap-2">
          {rows.map((row) => (
            <li key={row.id} className="grid gap-0.5 text-sm">
              <span className="flex min-w-0 items-center gap-2">
                <a href={row.url} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate hover:underline">
                  {row.name}
                </a>
                <StatusLabel tone={LIST_STATUS[row.status].tone}>{LIST_STATUS[row.status].label}</StatusLabel>
              </span>
              <span className="truncate text-xs text-muted-foreground">{row.account}&apos;s list</span>
              {row.status === "failed" && row.why ? <FailedReason>{row.why}</FailedReason> : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">Nothing is on a list yet.</p>
      )}
    </FormDropdown>
  )
}
