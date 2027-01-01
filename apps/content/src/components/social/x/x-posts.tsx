import { UsersRoundIcon } from "lucide-react"

import { PropertyFact } from "@/components/shared/property-rows"
import type { RecordAction } from "@/components/shared/record-footer"
import type { Figure } from "@/components/social/commenting/commenting-types"
import { PollCard, PostedRecord } from "@/components/social/own-posts/own-post-records"
import type { OwnPost } from "@/components/social/own-posts/own-posts-types"
import type { XModuleView, XPostsTab, XPostView } from "@/lib/api/social/x"

import type { XAccount } from "./x-account-picker"
import { XPostComposer } from "./x-post-composer"
import { XIncomingAnswer } from "./x-replies"

/** A post or thread of the accounts' own: a draft to write, or one that is up with its numbers and the replies under it. */
export function XPostRecord({
  projectId,
  row,
  post,
  accounts,
  communities,
  sources,
  figures,
  actions,
  onChanged,
}: {
  projectId: string
  row: OwnPost
  post: XPostView
  accounts: XAccount[]
  communities: XModuleView["communities"]
  sources: XPostsTab["sources"]
  figures: Figure[]
  actions: RecordAction[]
  onChanged: () => Promise<void>
}) {
  if (post.status !== "posted") {
    return <XPostComposer projectId={projectId} post={post} accounts={accounts} communities={communities} sources={sources} title={row.title} status={row.status} actions={actions} onChanged={onChanged} />
  }
  const { account } = post
  const paid = accounts.find((item) => item.id === account?.id)?.paid ?? false
  const community = post.communityId ? (communities.find((item) => item.communityId === post.communityId)?.name ?? "A community no longer listed") : null
  return (
    <PostedRecord
      network="x"
      post={row}
      facts={community ? <PropertyFact icon={<UsersRoundIcon />} label="Community" value={community} /> : null}
      figures={figures}
      checkedAt={post.checkedAt}
      words={post.pieces.map((piece, index) => (
        <div key={index} className="grid gap-2">
          {post.pieces.length > 1 ? (
            <p className="text-xs text-muted-foreground">
              Post {index + 1} of {post.pieces.length}
            </p>
          ) : null}
          <p className="text-sm whitespace-pre-wrap wrap-anywhere">{piece.text}</p>
          {piece.pictureUrl ? <img src={piece.pictureUrl} alt={`The image on post ${index + 1}`} className="aspect-video w-full rounded-lg border object-cover" /> : null}
        </div>
      ))}
      replies={{
        title: "Replies under it",
        none: "Nobody has replied yet.",
        rows:
          post.incoming?.flatMap((item) =>
            account
              ? [
                  <XIncomingAnswer
                    key={item.id}
                    projectId={projectId}
                    accountId={account.id}
                    handle={account.handle}
                    paid={paid}
                    under={{ postRowId: post.id }}
                    mine={post.pieces.map((piece) => piece.text).join("\n\n").slice(0, 2_000)}
                    item={item}
                    answered={item.answered}
                    onChanged={onChanged}
                  />,
                ]
              : []
          ) ?? null,
      }}
      actions={actions}
    >
      {post.poll ? <PollCard choices={post.poll.choices} votes={post.poll.votes ?? null} /> : null}
    </PostedRecord>
  )
}

const QUOTE_FIGURES = 2

/** A quote of somebody's post. It is written and answered in Commenting, so this says how it did and leads there. */
export function XQuoteRecord({ row, quote, figures, actions }: { row: OwnPost; quote: XPostsTab["quotes"][number]; figures: Figure[]; actions: RecordAction[] }) {
  return (
    <PostedRecord
      network="x"
      post={row}
      figures={figures.slice(0, QUOTE_FIGURES)}
      checkedAt={null}
      words={<p className="text-sm whitespace-pre-wrap wrap-anywhere">{quote.text}</p>}
      replies={null}
      actions={actions}
    />
  )
}
