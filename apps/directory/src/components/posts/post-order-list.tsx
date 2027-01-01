import type * as React from "react"

import { FindRecord } from "@/components/directory/find-record"
import { RecordRows } from "@/components/directory/record-rows"
import { getPostErrorMessage } from "@/lib/api/posts/posts"
import { POST_STAGE_LABELS, type PostStage } from "@/lib/posts/post-stages"

/**
 * Posts somebody puts in order: a series' own, and the ones picked for a home
 * page row (task posts/01, Parts 6 and 57). A list dragged by the grip or
 * moved one place with the arrows, and the search that finds one more.
 */

export type OrderedPost = { id: string; title: string; stage: PostStage }

export function PostOrderList<Post extends OrderedPost>({
  id,
  posts,
  busy,
  onOrder,
  onOpen,
  onRemove,
  removeLabel,
}: {
  id: string
  posts: Post[]
  busy: boolean
  onOrder: (posts: Post[]) => void
  onOpen?: (post: Post) => void
  onRemove: (post: Post) => void
  removeLabel: (post: Post) => string
}) {
  const find = (postId: string) => posts.find((post) => post.id === postId)!
  return (
    <RecordRows
      numbered
      id={id}
      busy={busy}
      rows={posts.map((post) => ({
        id: post.id,
        name: post.title,
        warning: post.stage === "published" ? undefined : `${POST_STAGE_LABELS[post.stage]}, so readers don't see it`,
      }))}
      onOrder={(ids) => onOrder(ids.map(find))}
      onOpen={onOpen ? (postId) => onOpen(find(postId)) : undefined}
      onRemove={(postId) => onRemove(find(postId))}
      removeLabel={(row) => removeLabel(find(row.id))}
    />
  )
}

/** "Add a post": a search over the site's posts by title. */
export function FindPost<Post extends OrderedPost>(
  props: Omit<React.ComponentProps<typeof FindRecord<Post>>, "nameOf" | "noMatch" | "words" | "message" | "footer">
) {
  return (
    <FindRecord
      {...props}
      nameOf={(post) => post.title}
      noMatch="No post on this site matches that title."
      words={{ add: "Add a post", label: "Find a post", placeholder: "Search by title…" }}
      message={getPostErrorMessage}
    />
  )
}
