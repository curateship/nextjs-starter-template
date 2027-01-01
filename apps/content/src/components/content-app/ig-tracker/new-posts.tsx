import { useNavigate } from "@tanstack/react-router"
import { ImageIcon } from "lucide-react"

import { When } from "@/components/content-app/when"
import { NewestList } from "@/components/content-app/channel-tracker/newest-list"
import type { ProjectReads } from "@/components/content-app/channel-tracker/project-reads"
import { ChannelAvatar, CountCell } from "@/components/content-app/channel-tracker/tally-parts"
import { NewChip } from "@/components/content-app/channel-tracker/video-card"
import { IgPostRecord } from "@/components/content-app/ig-tracker/ig-post-record"
import { PostCard, postCardWidth, PostRowPicture } from "@/components/content-app/ig-tracker/post-card"
import { TIGHT_COLUMN } from "@/components/content-app/tight-column"
import type { CrmFrame } from "@/components/crm/crm-frame"
import { useListLayout } from "@/components/shared/three-panel/list-cards"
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
type Row = NewPost & { id: string }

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
  const tiktok = network === "tiktok"
  const [layout, setLayout] = useListLayout(tiktok ? "content-new-tiktok-videos-layout" : "content-new-posts-layout", "grid")
  const daily = Boolean(reads.state?.daily)
  const isNew = (post: NewPost) => newAtLastRead(post.postedAt, post.account, daily)

  return (
    <NewestList<Row, Column>
      name={tiktok ? "content-new-tiktok-videos" : "content-new-posts"}
      one={tiktok ? "video" : "post"}
      icon={ImageIcon}
      search={search}
      frame={frame}
      reads={reads}
      newTally={newTally}
      load={async (page) => {
        const { posts, total } = await loadNewPosts(network, projectId, page)
        return { items: posts.map((post) => ({ ...post, id: idOf(post) })), total }
      }}
      nameOf={(post) => post.title}
      errorMessage={getIgTrackerErrorMessage}
      keys={[network, projectId, version]}
      searched="caption"
      grid={{
        layout,
        onLayout: setLayout,
        // Every kind in one grid, so every picture is square, a reel's too.
        columns: postCardWidth(tiktok),
        card: (post) => (
          <PostCard post={post} upright={tiktok} isNew={isNew(post)}>
            <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
              <ChannelAvatar url={post.account.avatarUrl} className="size-4 shrink-0" />
              <span className="truncate">{accountLine(post, network)}</span>
            </span>
            <span className="text-xs text-muted-foreground tabular-nums">
              {measureOf(post) === null ? `${MEASURE_WORD[post.kind]} hidden` : `${formatCount(measureOf(post))} ${MEASURE_WORD[post.kind]}`} · {formatDate(post.postedAt)}
            </span>
          </PostCard>
        ),
      }}
      main={{
        key: "title",
        label: tiktok ? "Video" : "Post",
        sortable: false,
        cell: (post) => ({
          name: post.title,
          line: accountLine(post, network),
          lead: <PostRowPicture post={post} />,
          children: isNew(post) ? <NewChip /> : null,
        }),
      }}
      columns={[
        { key: "views", label: "Views", sortable: false, className: TIGHT_COLUMN, cellClassName: "tabular-nums", cell: (post) => <CountCell value={post.plays} /> },
        { key: "likes", label: "Likes", sortable: false, className: cn(TIGHT_COLUMN, "hidden md:hidden @2xl:table-cell"), cellClassName: "tabular-nums", cell: (post) => <CountCell value={post.likes} /> },
        { key: "posted", label: "Posted", sortable: false, className: cn(TIGHT_COLUMN, "hidden md:hidden @lg:table-cell"), cellClassName: "whitespace-nowrap", cell: (post) => <When at={post.postedAt} /> },
      ]}
      sort="posted"
      direction="desc"
      onSort={() => undefined}
      renderRecord={(post) => (
        <NewPostRecord
          key={post.id}
          post={post}
          network={network}
          projects={projects}
          onOpenTally={() => void navigate({ to: "/admin/projects", search: { tool: search.tool, tally: post.account.tallyId } })}
          onFiled={onFiled}
        />
      )}
    />
  )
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
