import { useNavigate } from "@tanstack/react-router"
import { ImageIcon } from "lucide-react"

import { NewestHeader, useNewest } from "@/components/content-app/channel-tracker/newest-list"
import type { ProjectReads } from "@/components/content-app/channel-tracker/project-reads"
import { ChannelAvatar } from "@/components/content-app/channel-tracker/tally-parts"
import { NewChip } from "@/components/content-app/channel-tracker/video-card"
import { useContentLayout } from "@/components/content-app/content-layout"
import { IgPostRecord } from "@/components/content-app/ig-tracker/ig-post-record"
import { PostCard, PostRowPicture, SQUARE_GRID, UPRIGHT_GRID } from "@/components/content-app/ig-tracker/post-card"
import { TIGHT_COLUMN } from "@/components/content-app/tight-column"
import type { CrmFrame } from "@/components/crm/crm-frame"
import { CrmTable, CrmTableRow, MainCell } from "@/components/crm/crm-table"
import { EmptyRecord } from "@/components/crm/record-frame"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { ScrollArea } from "@/components/ui/scroll-area"
import { TableCell } from "@/components/ui/table"
import { getIgTrackerErrorMessage, loadIgPostTimes, loadNewPosts, type NewPost } from "@/lib/api/content-app/ig-tracker"
import type { ProjectRow } from "@/lib/api/social/projects"
import { newAtLastRead } from "@/lib/content-app/channel-tracker/new-videos"
import { networkOfTool, type AccountTool, type ToolSearch } from "@/lib/content-app/channel-tracker/tools-search"
import { MEASURE_WORD, measureOf, TRACKER_WORDS, type TrackerNetwork } from "@/lib/content-app/ig-tracker/ig-tally"
import { formatDate } from "@/lib/format/format-time"
import { useLoad } from "@/lib/hooks/use-load"
import { cn } from "@/lib/utils"
import { formatCount } from "@/lib/viral/creators"

type Column = "title" | "views" | "likes" | "posted"

/** Two accounts followed can both have a post they put up together, so a code alone is not one card's. */
const idOf = (post: NewPost) => `${post.account.tallyId}:${post.code}`

/** "Desk Fit · Carousel"; on TikTok, where every post is a video, the name alone. */
function accountLine(post: NewPost, network: TrackerNetwork) {
  return network === "tiktok" ? post.account.name : `${post.account.name} · ${TRACKER_WORDS[network].kinds[post.kind].slice(0, -1)}`
}

/**
 * The newest posts of every account in a project of IG Account Tracker, or the
 * newest videos in TikTok Account Tracker (`workspace/docs/ig-account-tracker.md`,
 * "New posts"): YT Channel Tracker's New videos tab on accounts.
 */
export function NewPosts({
  search,
  projectId,
  projects,
  frame,
  reads,
  version,
  newTally,
  onFiled,
}: {
  search: ToolSearch
  /** Null for the accounts in no project. */
  projectId: string | null
  projects: ProjectRow[]
  frame: CrmFrame
  reads: ProjectReads
  /** Moves each time an account is read, so the list reads again. */
  version: number
  newTally: React.ReactNode
  /** An account was filed under another project from a post here. */
  onFiled: () => void
}) {
  const navigate = useNavigate()
  const network = networkOfTool(search.tool as AccountTool)
  const { posts: noun, kinds } = TRACKER_WORDS[network]
  const [layout, setLayout] = useContentLayout(network === "tiktok" ? "content-new-tiktok-videos-layout" : "content-new-posts-layout")
  const { items: posts, openItem: openPost, error, retry, pick, empty, foot, panels, opening } = useNewest({
    search,
    load: async (page) => {
      const { posts: items, total } = await loadNewPosts(network, projectId, page)
      return { items, total }
    },
    idOf,
    errorMessage: getIgTrackerErrorMessage,
    keys: [network, projectId, version],
    searched: "captions",
  })
  const daily = Boolean(reads.state?.daily)
  const isNew = (post: NewPost) => newAtLastRead(post.postedAt, post.account, daily)
  const upright = network === "tiktok"

  const middle = (
    <>
      <NewestHeader
        search={search}
        reads={reads}
        newTally={newTally}
        layout={layout}
        onLayout={setLayout}
        showLabel="Show the post"
        searchBox={{ name: "new-posts-search", label: `Search new ${noun} by caption`, placeholder: "Search captions" }}
      />
      {error ? <ErrorRow message={error} onRetry={retry} className="p-4" /> : null}
      {!posts ? (
        error ? null : (
          <LoadingRow label={`Finding the newest ${noun}`} />
        )
      ) : layout === "grid" ? (
        <ScrollArea className="min-h-0 flex-1">
          {posts.length ? (
            // Every kind in one grid, so every picture is square, a reel's too.
            <div className={cn("grid items-start gap-3 p-3 pl-5", upright ? UPRIGHT_GRID : SQUARE_GRID)}>
              {posts.map((post) => {
                const id = idOf(post)
                return (
                  <PostCard key={id} post={post} upright={upright} open={id === search.open} isNew={isNew(post)} onOpen={() => pick(id)}>
                    <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
                      <ChannelAvatar url={post.account.avatarUrl} className="size-4 shrink-0" />
                      <span className="truncate">{accountLine(post, network)}</span>
                    </span>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {formatCount(measureOf(post))} {MEASURE_WORD[post.kind]} · {formatDate(post.postedAt)}
                    </span>
                  </PostCard>
                )
              })}
            </div>
          ) : (
            <p className="p-4 pl-6 text-sm text-muted-foreground">{empty}</p>
          )}
          {foot}
        </ScrollArea>
      ) : (
        <>
          <CrmTable<Column>
            columns={[
              { key: "title", label: network === "tiktok" ? kinds.reel.slice(0, -1) : "Post", column: "main", className: "min-w-40", sortable: false },
              { key: "views", label: "Views", column: "meta", className: TIGHT_COLUMN, sortable: false },
              { key: "likes", label: "Likes", column: "meta", className: cn(TIGHT_COLUMN, "hidden md:hidden @2xl:table-cell"), sortable: false },
              { key: "posted", label: "Posted", column: "meta", className: cn(TIGHT_COLUMN, "hidden md:hidden @lg:table-cell"), sortable: false },
            ]}
            sort="posted"
            direction="desc"
            onSort={() => undefined}
            empty={posts.length ? null : empty}
          >
            {posts.map((post) => {
              const id = idOf(post)
              return (
                <CrmTableRow key={id} open={id === search.open} label={post.title} onOpen={() => pick(id)} cog={false}>
                  <MainCell name={post.title} line={accountLine(post, network)} lead={<PostRowPicture post={post} />}>
                    {isNew(post) ? <NewChip /> : null}
                  </MainCell>
                  <TableCell column="mutedMeta" className={cn(TIGHT_COLUMN, "tabular-nums")}>
                    {formatCount(post.plays)}
                  </TableCell>
                  <TableCell column="mutedMeta" className={cn(TIGHT_COLUMN, "hidden tabular-nums md:hidden @2xl:table-cell")}>
                    {formatCount(post.likes)}
                  </TableCell>
                  <TableCell column="mutedMeta" className={cn(TIGHT_COLUMN, "hidden whitespace-nowrap md:hidden @lg:table-cell")}>
                    {formatDate(post.postedAt)}
                  </TableCell>
                </CrmTableRow>
              )
            })}
          </CrmTable>
          {foot}
        </>
      )}
    </>
  )

  return frame({
    ...panels,
    middle,
    right: {
      label: "Post",
      showLabel: "Show the post",
      content: openPost ? (
        <NewPostRecord
          key={idOf(openPost)}
          post={openPost}
          network={network}
          projects={projects}
          onOpenTally={() => void navigate({ to: "/admin/projects", search: { tool: search.tool, tally: openPost.account.tallyId } })}
          onFiled={onFiled}
        />
      ) : (
        <EmptyRecord
          title="Post"
          icon={<ImageIcon aria-hidden />}
          line={posts?.length ? "Click a post to see it here." : `New ${noun} show here.`}
          loading={opening}
          hideLabel="Hide the post"
        />
      ),
    },
  })
}

/** One new post on the right, as its account's Posts tab shows it, with Open tally in place of the way back. */
function NewPostRecord({
  post,
  network,
  projects,
  onOpenTally,
  onFiled,
}: {
  post: NewPost
  network: TrackerNetwork
  projects: ProjectRow[]
  onOpenTally: () => void
  onFiled: () => void
}) {
  const { account } = post
  const times = useLoad(async () => ({ value: await loadIgPostTimes(account.tallyId, post.code) }), getIgTrackerErrorMessage, { keys: [account.tallyId, post.code] })
  return (
    <IgPostRecord
      post={post}
      tally={{ id: account.tallyId, network, handle: account.handle, followers: account.followers, projectId: account.projectId, isSample: false }}
      projects={projects}
      outlier={times.data ? (times.data.value ?? undefined) : null}
      from={{ avatarUrl: account.avatarUrl, onOpenTally }}
      onFiled={onFiled}
    />
  )
}
