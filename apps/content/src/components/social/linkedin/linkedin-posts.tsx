import { LinkIcon } from "lucide-react"

import { PropertyFact, PROPERTY_LINK } from "@/components/shared/property-rows"
import type { RecordAction } from "@/components/shared/record-footer"
import type { Figure } from "@/components/social/commenting/commenting-types"
import { PollCard, PostedRecord } from "@/components/social/own-posts/own-post-records"
import type { OwnPost } from "@/components/social/own-posts/own-posts-types"
import type { LinkedinModuleView, LinkedinPostsTab, LinkedinPostView } from "@/lib/api/social/linkedin"

import { LinkedinIncomingAnswer } from "./linkedin-comments"
import { LinkedinPostComposer } from "./linkedin-post-composer"

/** A post, repost or newsletter issue of the accounts' own: a draft to write, or one that is up with its numbers and the comments under it. */
export function LinkedinPostRecord({
  projectId,
  row,
  post,
  accounts,
  groups,
  sources,
  figures,
  actions,
  onChanged,
}: {
  projectId: string
  row: OwnPost
  post: LinkedinPostView
  accounts: LinkedinModuleView["accounts"]
  groups: LinkedinModuleView["groups"]
  sources: LinkedinPostsTab["sources"]
  figures: Figure[]
  actions: RecordAction[]
  onChanged: () => Promise<void>
}) {
  if (post.status !== "posted") {
    return <LinkedinPostComposer projectId={projectId} post={post} accounts={accounts} groups={groups} sources={sources} title={row.title} status={row.status} actions={actions} onChanged={onChanged} />
  }
  const { account } = post
  return (
    <PostedRecord
      network="linkedin"
      post={row}
      facts={
        post.firstComment ? (
          <PropertyFact
            icon={<LinkIcon />}
            label="Link"
            tip={post.firstCommentPosted ? "It is in the first comment, where LinkedIn shows the post to more people." : "It goes in the first comment, which is not up yet."}
            value={
              <a href={post.firstComment} target="_blank" rel="noreferrer" className={PROPERTY_LINK}>
                {post.firstComment}
              </a>
            }
          />
        ) : null
      }
      figures={figures}
      checkedAt={post.checkedAt}
      words={
        <>
          {post.title ? <p className="text-sm font-medium">{post.title}</p> : null}
          <p className="text-sm whitespace-pre-wrap wrap-anywhere">{post.text}</p>
          {post.pictureUrl ? <img src={post.pictureUrl} alt={post.kind === "newsletter" ? "The issue's cover" : "The image on the post"} className="aspect-video w-full rounded-lg border object-cover" /> : null}
          {post.videoUrl ? <video src={post.videoUrl} controls className="aspect-video w-full rounded-lg border bg-black" aria-label="The video on the post" /> : null}
        </>
      }
      replies={{
        title: "Comments under it",
        none: "Nobody has commented yet.",
        rows:
          post.incoming?.flatMap((item) =>
            account
              ? [
                  <LinkedinIncomingAnswer
                    key={item.id}
                    projectId={projectId}
                    accountId={account.id}
                    handle={account.handle}
                    under={{ postRowId: post.id }}
                    mine={(post.title ? `${post.title}\n\n${post.text}` : post.text).slice(0, 2_000)}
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
      {post.poll ? <PollCard question={post.poll.question} choices={post.poll.choices} votes={post.poll.votes ?? null} /> : null}
    </PostedRecord>
  )
}
