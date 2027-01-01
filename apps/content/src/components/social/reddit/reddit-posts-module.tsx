import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import { AlignLeftIcon, ArrowBigUpIcon, CalendarIcon, ExternalLinkIcon, FileTextIcon, MessageCircleReplyIcon, MessagesSquareIcon, PauseIcon, RefreshCwIcon, UserIcon } from "lucide-react"

import { NetworkTabs } from "@/components/content-app/network-panes"
import { RecordFrame } from "@/components/crm/record-frame"
import { PanelCard } from "@/components/shared/panel-card"
import { PropertyDate, PropertyFact, PropertyRows } from "@/components/shared/property-rows"
import { RecordDetails } from "@/components/shared/record-details"
import { type RecordAction, RecordFooter } from "@/components/shared/record-footer"
import { RecordNotice } from "@/components/shared/record-status"
import { STATUS_DOT } from "@/components/shared/status-label"
import { useRecordWork } from "@/components/shared/three-panel/record-actions"
import type { Figure } from "@/components/social/commenting/commenting-types"
import { usePromoGuest } from "@/components/social/guest/guest-mode"
import { NetworkIcon } from "@/components/social/network-icon"
import { NewPostPopover } from "@/components/social/new-post-popover"
import { PostedRecord } from "@/components/social/own-posts/own-post-records"
import { OwnPostsList } from "@/components/social/own-posts/own-posts-list"
import type { OwnPost } from "@/components/social/own-posts/own-posts-types"
import { ProjectFrame } from "@/components/social/projects/project-frame"
import { ProjectHeaderLead } from "@/components/social/projects/project-header-lead"
import { PromoteAccountsPanel } from "@/components/social/promote-accounts-panel"
import { dismissFailed, getCommentsErrorMessage, loadFailures, type FailureRow } from "@/lib/api/social/comments"
import type { ProjectView } from "@/lib/api/social/projects"
import { checkOwnPosts, getOwnPostErrorMessage, loadFailedPost, loadOwnPosts, type OwnPostRow } from "@/lib/api/social/reddit/own-posts"
import { loadViralRedditDraft } from "@/lib/api/social/viral-link"
import { useKeptState } from "@/lib/hooks/use-kept-state"
import { accountNameWords } from "@/lib/social/networks"
import { lastPostByAccount } from "@/lib/social/promote-accounts"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"

import { NEW_POST_FIRST_FIELD, type NewPostStart, RedditNewPostForm } from "./reddit-new-post"
import { RedditPostComment } from "./reddit-post-comments"

/** How often the lists are read again while a post's check is on its way. */
const CHECK_POLL_MS = 2_000

const FIGURES: Figure[] = [
  { label: "Upvotes", icon: ArrowBigUpIcon },
  { label: "Comments", icon: MessageCircleReplyIcon },
]

/** What Reddit's posts keep in the address: `?list=failed` is Failed, none is Posts, then the list's own. */
export type RedditPostsSearch = { list?: "failed"; q?: string; open?: string; page?: number; size?: number }

/** Only an address on Reddit is ever opened from a stored value. */
function openOnReddit(url: string) {
  if (url.startsWith("https://www.reddit.com/")) window.open(url, "_blank", "noopener,noreferrer")
}

const KIND = { label: "Post", icon: FileTextIcon }

const postOf = (row: OwnPostRow): OwnPost => ({
  id: row.id,
  title: row.title,
  kind: KIND,
  account: row.account.handle ? `u/${row.account.handle}` : "Not signed in yet",
  where: `r/${row.subreddit}`,
  status: row.checking ? { label: "Being read", tone: "coming" } : { label: "Posted", tone: "live" },
  figures: [row.upvotes, row.commentCount],
  at: row.postedAt,
  toAnswer: 0,
  live: true,
  words: `${row.body}\n${row.sentBy ?? ""}`,
})

const failureOf = (row: FailureRow): OwnPost => ({
  id: row.id,
  title: row.title || "A post with no title",
  kind: KIND,
  account: row.account?.handle ? `u/${row.account.handle}` : null,
  where: row.subreddit ? `r/${row.subreddit}` : undefined,
  status: row.mayHaveLanded ? { label: "May be on Reddit", tone: "waiting" } : { label: "Failed", tone: "wrong" },
  figures: [],
  at: row.failedAt,
  toAnswer: 0,
  live: false,
  words: `${row.text}\n${row.reason}`,
})

/**
 * Reddit on a project's dashboard: your own posts. Tyler, 5 Nov 2026: "Every
 * middle panel clicking from the left panel should show my own posts"
 * (`workspace/tasks/Projects/commenting-dashboard.md`, parts 1 to 3 and 9).
 * Finding posts to comment on is Reddit's lists in the Commenting block on the
 * Projects dashboard (`commenting.md`).
 *
 * The middle is Posts, every post of yours that landed, and Failed, the ones
 * that did not go out, each with Try again. New post is the header's + and its
 * popover (Tyler, 2 Dec 2026). A post opens on the right with its numbers and
 * the comments under it, each with a box to answer; with none open the right
 * is the project's Reddit accounts. `newPostRetryId` is a failed post's job, or
 * a Viral draft, whose words New post opens with. Nothing is sent until Post is
 * clicked. A post sent, or a failed one cleared, reads the project again, so
 * Posts' count on Reddit's card changes at once.
 */
export function RedditPostsModule({
  view,
  left,
  dialogs,
  search,
  onSearch,
  newPostRetryId,
  onProjectChanged,
}: {
  view: ProjectView
  left: React.ReactNode
  dialogs: React.ReactNode
  search: RedditPostsSearch
  onSearch: (patch: RedditPostsSearch) => void
  newPostRetryId: string | null
  /** Reads the project again, for the counts on its network cards. */
  onProjectChanged: () => Promise<void>
}) {
  const projectId = view.project.id
  const navigate = useNavigate()
  const guest = Boolean(usePromoGuest())
  const list = search.list === "failed" ? "failed" : "posts"
  // Kept for this tab, so coming back to Promote draws the last lists at once and reads again behind them.
  const [lists, setLists] = useKeptState<{ posts: OwnPostRow[]; failures: FailureRow[] } | null>(`promote-reddit:${projectId}`, null)
  const [error, setError] = React.useState<string | null>(null)
  /** What New post starts with, and a count that starts its boxes afresh after a send. */
  const [start, setStart] = React.useState<NewPostStart | null>(null)
  const [formKey, setFormKey] = React.useState(0)
  /** New post's popover under the header's + (Tyler, 2 Dec 2026). */
  const [composing, setComposing] = React.useState(false)

  const refresh = React.useCallback(
    (): Promise<void> =>
      Promise.all([loadOwnPosts(projectId), loadFailures(projectId)]).then(
        ([posts, failures]) => {
          // Both lists are one person's, narrowed here to this project's
          // posts. Failed comments are in Reddit's lists in the Commenting block.
          setLists({
            posts: posts.filter((row) => row.project?.id === projectId),
            failures: failures.filter((row) => row.projectId === projectId && row.kind === "submit"),
          })
          setError(null)
        },
        (failure: unknown) => setError(getCommentsErrorMessage(failure))
      ),
    // `setLists` is a state setter, which never changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [projectId]
  )

  React.useEffect(() => {
    void refresh()
  }, [refresh])

  // A check takes the reader browser a minute, so the lists are read again
  // every two seconds while one is waiting or running, from the timer's own callback.
  const checking = lists?.posts.some((row) => row.checking) ?? false
  React.useEffect(() => {
    if (!checking) return
    const timer = setInterval(() => void refresh(), CHECK_POLL_MS)
    return () => clearInterval(timer)
  }, [checking, refresh])

  /** After a send or a failure cleared: the lists, and the card's count. */
  const changed = React.useCallback(async () => {
    await Promise.all([refresh(), onProjectChanged()])
  }, [onProjectChanged, refresh])
  const work = useRecordWork({ describeError: list === "failed" ? getCommentsErrorMessage : getOwnPostErrorMessage, refresh: changed })

  // A failed post's words, from Try again, or a post the Viral app wrote
  // (`workspace/docs/viral-link.md`): read once, then New post opens with
  // them. Nothing is sent.
  React.useEffect(() => {
    if (!newPostRetryId) return
    let live = true
    loadFailedPost(newPostRetryId)
      .then(async (failed) => failed ?? (await loadViralRedditDraft(newPostRetryId)))
      .then(
        (words) => {
          if (!live) return
          if (!words) {
            showErrorToast("That post is not a failed one any more, so there is nothing to try again.")
            return
          }
          setStart(words)
          setFormKey((count) => count + 1)
          setComposing(true)
        },
        () => {
          if (live) showErrorToast("That post's words could not be read. Please try again.")
        }
      )
    return () => {
      live = false
    }
  }, [newPostRetryId])

  function newPost() {
    setComposing(true)
    // The popover's form is drawn already and shows once `composing` is set, so the cursor goes in after that.
    requestAnimationFrame(() => document.getElementById(NEW_POST_FIRST_FIELD)?.focus())
  }

  const posts = lists?.posts ?? []
  const failures = lists?.failures ?? []
  const lastPosts = lastPostByAccount(posts)

  const actionsOf = (id: string): RecordAction[] => {
    const post = posts.find((row) => row.id === id)
    if (post) return [{ tick: "open", label: "Open on Reddit", short: "Open", icon: ExternalLinkIcon, act: () => openOnReddit(post.postUrl) }]
    const failure = failures.find((row) => row.id === id)
    if (!failure) return []
    const url = failure.mayHaveLanded ? failure.post?.url : undefined
    return [
      // New post with the failed post's words. Nothing is sent until Post is clicked.
      {
        tick: "again",
        label: "Try again",
        icon: RefreshCwIcon,
        primary: true,
        act: () => void navigate({ to: ".", search: (previous: Record<string, unknown>) => ({ ...previous, newPost: failure.id }) }),
      },
      ...(url ? [{ tick: "open", label: "Open on Reddit", short: "Open", icon: ExternalLinkIcon, act: () => openOnReddit(url) }] : []),
    ]
  }

  const shared = {
    networkName: "Reddit",
    noun: { one: "post", many: "posts" },
    whereLabel: "Subreddit",
    loading: lists === null && !error,
    error: lists === null ? error : null,
    onRetry: () => void refresh(),
    search,
    windows: null,
    tabs: (
      <>
        <ProjectHeaderLead />
        <NetworkTabs
          tabs={{
            value: list,
            onValueChange: (next) => onSearch({ list: next === "failed" ? "failed" : undefined, open: undefined, q: undefined, page: undefined }),
            choices: [
              { value: "posts", label: "Posts", count: lists?.posts.length },
              { value: "failed", label: "Failed", count: lists?.failures.length },
            ],
          }}
        />
      </>
    ),
    newPost: (
      <NewPostPopover open={composing} onOpenChange={(open: boolean) => (open ? newPost() : setComposing(false))}>
        <RedditNewPostForm
          key={formKey}
          projectId={projectId}
          accounts={view.accounts}
          start={start}
          onSent={() => {
            setStart(null)
            setFormKey((count) => count + 1)
            setComposing(false)
            void changed()
          }}
        />
      </NewPostPopover>
    ),
    projectMenu: {},
    notice: view.project.pausedNetworks.includes("reddit") ? (
      <span className="flex items-start gap-2">
        <PauseIcon className="mt-px size-3.5 shrink-0" aria-hidden="true" />
        Reddit is paused on this project. Nothing is sent or warmed up until it is resumed in the project&apos;s ⋮, under Networks.
      </span>
    ) : undefined,
    accounts: (
      <PromoteAccountsPanel
        network="reddit"
        accounts={view.accounts.map((account) => ({
          id: account.id,
          name: accountNameWords("reddit", account.handle),
          where: account.profile?.name ?? account.phone?.name ?? null,
          signedIn: Boolean(account.handle),
          blockedReason: account.blocked ? account.reason || "Reddit is asking something only a person can answer." : "",
          lastPostAt: lastPosts.get(account.id) ?? null,
        }))}
      />
    ),
    actionsOf,
    work,
  }

  return (
    <ProjectFrame section={list} recordLabel="Show the accounts" left={left} dialogs={dialogs} linked={search.open}>
      {(frame) =>
        list === "failed" ? (
          <OwnPostsList
            {...shared}
            key="failed"
            name="content-reddit-posts-failed"
            figures={[]}
            rows={failures.map(failureOf)}
            frame={frame}
            atLabel="Failed"
            emptyLine="Nothing failed. Every post you sent went out."
            onNewPost={null}
            check={null}
            dismiss={async (ids) => {
              dismissErrorToast()
              await dismissFailed(ids)
            }}
            describeError={getCommentsErrorMessage}
            record={(id, actions) => {
              const row = failures.find((each) => each.id === id)
              return row ? <FailedPostRecord key={id} row={row} actions={actions} /> : null
            }}
          />
        ) : (
          <OwnPostsList
            {...shared}
            key="posts"
            name="content-reddit-posts"
            figures={FIGURES}
            rows={posts.map(postOf)}
            frame={frame}
            onNewPost={newPost}
            check={guest ? null : checkOwnPosts}
            describeError={getOwnPostErrorMessage}
            record={(id, actions) => {
              const row = posts.find((each) => each.id === id)
              if (!row) return null
              return (
                <PostedRecord
                  key={id}
                  network="reddit"
                  post={postOf(row)}
                  facts={
                    <>
                      <PropertyFact icon={<MessagesSquareIcon />} label="Subreddit" value={`r/${row.subreddit}`} />
                      {row.sentBy ? <PropertyFact icon={<UserIcon />} label="Sent by" value={row.sentBy} /> : null}
                    </>
                  }
                  figures={FIGURES}
                  checkedAt={row.checkedAt}
                  notice={row.checkError ? <RecordNotice>{row.checkError}</RecordNotice> : undefined}
                  words={<p className={row.body ? "text-sm whitespace-pre-wrap wrap-anywhere" : "text-sm text-muted-foreground"}>{row.body || "A title with no words under it."}</p>}
                  replies={{
                    title: "Comments under it",
                    none: "Nobody has commented yet.",
                    rows:
                      row.comments
                        ?.filter((comment) => !comment.own)
                        .map((comment) => <RedditPostComment key={comment.url} postId={row.id} handle={row.account.handle} comment={comment} guest={guest} onChanged={changed} />) ?? null,
                  }}
                  actions={actions}
                />
              )
            }}
          />
        )
      }
    </ProjectFrame>
  )
}

/** A post that did not go out: why, and the words that were tried. */
function FailedPostRecord({ row, actions }: { row: FailureRow; actions: RecordAction[] }) {
  const post = failureOf(row)
  return (
    <RecordFrame
      avatar={<NetworkIcon network="reddit" />}
      title={post.title}
      status={{ label: post.status.label, dot: STATUS_DOT[post.status.tone] }}
      hideLabel="Hide the post"
      body={
        <>
          <RecordNotice>
            {row.reason}
            {row.mayHaveLanded ? " It may be on Reddit already. Look there before trying again." : ""}
          </RecordNotice>
          <RecordDetails storageId="content-own-post-details">
            <PropertyRows>
              <PropertyFact icon={<NetworkIcon network="reddit" />} label="Account" value={post.account ?? "Account gone"} tone={post.account ? "plain" : "empty"} />
              <PropertyFact icon={<MessagesSquareIcon />} label="Subreddit" value={post.where ?? "Unknown"} tone={post.where ? "plain" : "empty"} />
              <PropertyFact icon={<CalendarIcon />} label="Failed" value={<PropertyDate value={row.failedAt} time />} />
            </PropertyRows>
          </RecordDetails>
          <PanelCard icon={<AlignLeftIcon />} storageId="content-own-post-words" title="The post">
            <p className={row.text ? "text-sm whitespace-pre-wrap wrap-anywhere" : "text-sm text-muted-foreground"}>{row.text || "No words under the title."}</p>
          </PanelCard>
        </>
      }
      footer={<RecordFooter kind="content-own-post" defaults={["again", "open"]} label="More for this post" actions={actions} />}
    />
  )
}
