import { MessageSquareIcon } from "lucide-react"
import { Link } from "@tanstack/react-router"

import { DetailNote, DetailRow, DetailRows } from "@/components/dashboard-page/detail-rows"
import { PanelCard } from "@/components/shared/panel-card"
import type { RedditAccountRow } from "@/lib/api/social/reddit-accounts"
import { commentingAddress } from "@/lib/content-app/commenting-search"

/**
 * How a Reddit account's comments did (Features task Part 5;
 * `workspace/docs/reddit/accounts-dashboard.md`, "How its comments did"):
 * sent, upvotes, replies and removed, from each comment's last reading, with
 * the subreddits that took its comments down and a link to its comments on
 * Sent. Upvotes and replies add up only the comments read so far.
 */
export function RedditResultsCard({ account }: { account: RedditAccountRow }) {
  const results = account.results
  if (!results) return null
  return (
    <PanelCard icon={<MessageSquareIcon />} storageId="promo-account-reddit-results" title="Its comments" meta={results.sent || undefined}>
      <div className="grid gap-2">
        <DetailRows>
          <DetailRow label="Sent" value={results.sent.toLocaleString("en-US")} />
          <DetailRow label="Checked" value={results.checked.toLocaleString("en-US")} />
          <DetailRow label="Upvotes" value={results.checked ? results.upvotes.toLocaleString("en-US") : "Not read yet"} />
          <DetailRow label="Replies" value={results.checked ? results.replies.toLocaleString("en-US") : "Not read yet"} />
          <DetailRow label="Removed" value={results.checked ? results.removed.toLocaleString("en-US") : "Not read yet"} />
          {results.removedIn.slice(0, 5).map((sub) => (
            <DetailRow key={sub.subreddit} label={`r/${sub.subreddit}`} value={`${sub.removed} of ${sub.checked} removed`} />
          ))}
        </DetailRows>
        {results.sent && !results.checked ? <DetailNote>None of its comments has been checked yet. Check them on Sent.</DetailNote> : null}
        {!results.sent ? (
          <DetailNote>Nothing sent from it yet.</DetailNote>
        ) : account.project ? (
          <Link
            to="/admin/projects"
            search={commentingAddress("reddit", "comments", { project: account.project.id, sender: account.id })}
            className="px-3 text-sm font-medium hover:underline"
          >
            Open its comments
          </Link>
        ) : (
          // Sent lists a comment in the project its account is in now (`sent-comments.md`).
          <DetailNote>It is in no project, so Sent lists none of its comments until it is put in one.</DetailNote>
        )}
      </div>
    </PanelCard>
  )
}
