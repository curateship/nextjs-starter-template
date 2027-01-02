import { Link } from "@tanstack/react-router"
import { ArrowUpIcon, EyeIcon, EyeOffIcon, MessageSquareIcon, MessagesSquareIcon, ReplyIcon, SendIcon } from "lucide-react"

import { DetailNote } from "@/components/dashboard-page/detail-rows"
import { PROPERTY_LINK, PropertyFact, PropertyRows } from "@/components/shared/property-rows"
import type { RedditAccountRow } from "@/lib/api/social/reddit-accounts"
import { commentingAddress } from "@/lib/content-app/commenting-search"

/**
 * How a Reddit account's comments did (Features task Part 5;
 * `workspace/docs/reddit/accounts-dashboard.md`, "How its comments did"):
 * sent, upvotes, replies and removed, from each comment's last reading, with
 * the subreddits that took its comments down and a link to its comments on
 * Sent. Upvotes and replies add up only the comments read so far.
 *
 * These are the lines of a tab in the account's On Reddit block
 * (`account-record.tsx`), which leaves the tab out for an account with no results.
 */
export function RedditResultsLines({ account }: { account: RedditAccountRow }) {
  const results = account.results
  if (!results) return null
  const read = (value: number) => ({ value: results.checked ? value.toLocaleString("en-US") : "Not read yet", tone: results.checked ? ("plain" as const) : ("empty" as const) })
  return (
    <PropertyRows>
      <PropertyFact icon={<SendIcon />} label="Sent" value={results.sent.toLocaleString("en-US")} />
      <PropertyFact icon={<EyeIcon />} label="Checked" value={results.checked.toLocaleString("en-US")} />
      <PropertyFact icon={<ArrowUpIcon />} label="Upvotes" {...read(results.upvotes)} />
      <PropertyFact icon={<ReplyIcon />} label="Replies" {...read(results.replies)} />
      <PropertyFact icon={<EyeOffIcon />} label="Removed" {...read(results.removed)} />
      {results.removedIn.slice(0, 5).map((sub) => (
        <PropertyFact key={sub.subreddit} icon={<MessagesSquareIcon />} label={`r/${sub.subreddit}`} value={`${sub.removed} of ${sub.checked} removed`} />
      ))}
      {results.sent && !results.checked ? <DetailNote>None of its comments has been checked yet. Check them on Sent.</DetailNote> : null}
      {!results.sent ? (
        <DetailNote>Nothing sent from it yet.</DetailNote>
      ) : account.project ? (
        <Link to="/admin/projects" search={commentingAddress("reddit", "comments", { project: account.project.id, sender: account.id })} className={PROPERTY_LINK}>
          <MessageSquareIcon aria-hidden />
          Open its comments
        </Link>
      ) : (
        // Sent lists a comment in the project its account is in now (`sent-comments.md`).
        <DetailNote>It is in no project, so Sent lists none of its comments until it is put in one.</DetailNote>
      )}
    </PropertyRows>
  )
}
