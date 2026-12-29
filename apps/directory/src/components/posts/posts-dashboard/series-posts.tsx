import * as React from "react"

import { FindPost, PostOrderList } from "@/components/posts/post-order-list"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { getPostErrorMessage } from "@/lib/api/posts/posts"
import { findPostsForSeries, putPostsInSeries, saveSeriesOrder, takePostFromSeries } from "@/lib/api/posts/setup"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLastValue } from "@/lib/hooks/use-last-value"
import type { SeriesPost, SeriesPostChoice } from "@/lib/posts/post-series"
import { POST_STAGE_LABELS } from "@/lib/posts/post-stages"

/**
 * An open series' posts (task posts/01, Part 6), in the order readers get
 * them. Each change saves at once. A post that is not published yet keeps its
 * place and says so.
 */
export function SeriesPosts({
  seriesId,
  posts,
  onChange,
  onChanged,
  onOpenPost,
}: {
  seriesId: string
  posts: SeriesPost[]
  /** The order as it was just dragged, drawn before the server answers. */
  onChange: (posts: SeriesPost[]) => void
  /** The server has it: read the series and the counts again. */
  onChanged: () => Promise<unknown>
  onOpenPost: (post: SeriesPost) => void
}) {
  const [run, busy] = useAsyncAction(getPostErrorMessage)

  const order = (next: SeriesPost[]) => {
    onChange(next)
    void run(async () => {
      try {
        await saveSeriesOrder(
          seriesId,
          next.map((post) => post.id)
        )
      } finally {
        // A refused order goes back to the one readers have.
        await onChanged()
      }
    })
  }

  return (
    <div className="grid gap-3">
      {posts.length ? (
        <PostOrderList
          id="series-posts"
          posts={posts}
          busy={busy}
          onOrder={order}
          onOpen={onOpenPost}
          onRemove={(post) =>
            void run(async () => {
              await takePostFromSeries(post.id)
              await onChanged()
            })
          }
          removeLabel={(post) => `Take ${post.title} out of the series`}
        />
      ) : (
        <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">
          No posts yet. The series has a page once one of its posts is published.
        </p>
      )}
      <AddPost seriesId={seriesId} picked={posts.map((post) => post.id)} onAdded={onChanged} />
    </div>
  )
}

/** One in another series moves only after a yes. */
function AddPost({ seriesId, picked, onAdded }: { seriesId: string; picked: string[]; onAdded: () => Promise<unknown> }) {
  const [open, setOpen] = React.useState(false)
  const [asks, setAsks] = React.useState<SeriesPostChoice | null>(null)
  const lastAsks = useLastValue(asks)
  const [run, busy] = useAsyncAction(getPostErrorMessage)

  const add = (post: SeriesPostChoice, agreed: boolean) =>
    void run(async () => {
      const answer = await putPostsInSeries(seriesId, [post.id], agreed)
      if (answer.kind === "asks") {
        setOpen(false)
        setAsks(post)
        return
      }
      setAsks(null)
      await onAdded()
    })

  return (
    <div>
      <FindPost
        id="series-post-search"
        open={open}
        onOpenChange={setOpen}
        busy={busy}
        picked={picked}
        find={(query) => findPostsForSeries(seriesId, query)}
        onPick={(post) => add(post, false)}
        note={(post, inIt) =>
          inIt ? "Already in this series" : post.series ? `In ${post.series.title}` : POST_STAGE_LABELS[post.stage]
        }
        nothing="Every post is in this series already."
      />
      <ConfirmDialog
        open={asks !== null}
        onOpenChange={(next) => {
          if (!next) setAsks(null)
        }}
        title="Move this post here?"
        description={`${lastAsks?.title ?? "The post"} is in ${lastAsks?.series?.title ?? "another series"} now. A post is in one series, so it leaves that one.`}
        confirmLabel="Move it here"
        destructive={false}
        loading={busy}
        onConfirm={() => {
          if (asks) add(asks, true)
        }}
      />
    </div>
  )
}
