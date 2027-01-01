import * as React from "react"
import { CircleDashedIcon, GalleryHorizontalIcon, ImageIcon, type LucideIcon, MessagesSquareIcon, PlayIcon, TypeIcon } from "lucide-react"

import { NetworkTabs } from "@/components/content-app/network-panes"
import type { ProjectMenuMore } from "@/components/content-app/project-top"
import { usePromoGuest } from "@/components/social/guest/guest-mode"
import { NetworkComments } from "@/components/social/network-comments"
import { type NetworkPost, NetworkPosts } from "@/components/social/network-posts"
import { NewPostPopover } from "@/components/social/new-post-popover"
import { ProjectFrame } from "@/components/social/projects/project-frame"
import { ProjectHeaderLead } from "@/components/social/projects/project-header-lead"
import { PromoteAccountsPanel } from "@/components/social/promote-accounts-panel"
import { JobsDropdown } from "@/components/social/reddit/jobs-window"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { callOffAppPosts, getPhoneAppErrorMessage, loadAppModule, type AppModuleView, type AppPostRow } from "@/lib/api/social/phone-apps"
import { getProjectErrorMessage, putAccountInProject, takeAccountOutOfProject } from "@/lib/api/social/projects"
import { useKeptState } from "@/lib/hooks/use-kept-state"
import { accountNameWords, NETWORK_NAMES, type PhoneAppNetwork } from "@/lib/social/networks"
import { lastPostByAccount } from "@/lib/social/promote-accounts"
import { showErrorToast } from "@/lib/toast/error-toast"

import { AppAccountPicker } from "./app-account-picker"
import { PostComposer } from "./post-composer"

/** How often to ask what the queue is doing, while it is doing something. */
const POLL_MS = 2_000

const POSTS = { one: "post", many: "posts" }

/** Another tab's list starts afresh. */
const NO_LIST = { view: undefined, q: undefined, page: undefined, size: undefined, open: undefined, comment: undefined }

/** What the module keeps in the address: its tab, the list's search and open row, and Jobs. */
export type AppSearch = {
  /** "comments" is the Comments tab, the comments under your own posts; none is Posts. */
  view?: "comments"
  q?: string
  page?: number
  size?: number
  /** The open post, or the open comment. */
  open?: string
  /** What an older link calls the open comment. Only ever cleared. */
  comment?: undefined
  window?: "jobs"
}

const MEDIA: Record<AppPostRow["mediaKind"], { label: string; icon: LucideIcon }> = {
  video: { label: "Video", icon: PlayIcon },
  photo: { label: "Photo", icon: ImageIcon },
  carousel: { label: "Carousel", icon: GalleryHorizontalIcon },
  text: { label: "Words only", icon: TypeIcon },
  thread: { label: "Thread", icon: MessagesSquareIcon },
}

const postOf = (row: AppPostRow): NetworkPost => ({
  ...row,
  title: row.caption.split("\n")[0] || row.mediaName || "A post with no caption",
  words: row.caption,
  kind: row.placement === "story" ? { label: "Story", icon: CircleDashedIcon } : MEDIA[row.mediaKind],
})

/**
 * Instagram or TikTok as a module on a project's dashboard (phone farm file
 * 06), what fills the middle and right columns when the network is picked in
 * the project's left column, beside Reddit's own module.
 *
 * The middle column is two tabs: Posts, every photo and video this project
 * posted on the network with its numbers, and Comments, what people wrote
 * under them, each the shared list. New post is the header's + and its
 * popover, the post with the account it goes out as. The right column is the
 * open post or comment, and the project's accounts while no post is open.
 *
 * There is no search for posts to answer here. Tyler, 16 Oct 2026: "Skip the
 * searching for posts to answer. IG and tiktok is not reddit." Every post,
 * answer and profile change is a job a person clicked for, run on the
 * account's phone once.
 */
export function AppModule({
  network,
  projectId,
  left,
  dialogs,
  search,
  onSearch,
}: {
  network: PhoneAppNetwork
  projectId: string
  /** The project's own column, drawn on the left. */
  left: React.ReactNode
  /** The page's own windows: New project and Delete. */
  dialogs: React.ReactNode
  search: AppSearch
  onSearch: (patch: AppSearch) => void
}) {
  // A guest sent from Project answers the inbox and posts from the project's
  // archive only (Archive part 33): the media library is the owner's, and the
  // Jobs window lists every project's work.
  const guest = usePromoGuest()
  const tab = search.view === "comments" ? "comments" : "posts"
  // The comment a bell notice named, which a phone shows on arrival.
  const [linked] = React.useState(tab === "comments" ? search.open : undefined)
  // Kept for this tab, so coming back to Promote draws the last list at once and reads again behind it.
  const [view, setView] = useKeptState<AppModuleView | null>(`promote-${network}:${projectId}`, null)
  const [error, setError] = React.useState<string | null>(null)
  /** The account picked above Post. Nothing is picked to begin with. */
  const [accountId, setAccountId] = React.useState<string | null>(null)
  /** New post's popover under the header's + (Tyler, 2 Dec 2026). */
  const [composing, setComposing] = React.useState(false)
  /** The form stays mounted while the popover is shut, so a post sent starts it afresh. */
  const [formKey, setFormKey] = React.useState(0)

  const refresh = React.useCallback(
    (): Promise<void> =>
      loadAppModule(projectId, network).then(
        (next) => {
          setView(next)
          setError(null)
        },
        (failure: unknown) => setError(getPhoneAppErrorMessage(failure))
      ),
    [network, projectId]
  )

  React.useEffect(() => {
    void refresh()
  }, [refresh])

  // A phone takes minutes and finishes without telling anybody, so the
  // module asks while the queue has something in it, and stops when it empties.
  const working = view ? view.jobs.queued + view.jobs.running > 0 : false
  React.useEffect(() => {
    if (!working) return
    const timer = setInterval(() => void refresh(), POLL_MS)
    return () => clearInterval(timer)
  }, [refresh, working])

  const account = view?.accounts.find((row) => row.id === accountId) ?? null
  const jobsWaiting = view ? view.jobs.queued + view.jobs.running : 0
  const posts = React.useMemo(() => (view?.posts ?? []).map(postOf), [view?.posts])
  const lastPosts = React.useMemo(() => lastPostByAccount(view?.posts ?? []), [view?.posts])

  // The project's tabs, then the network's own list dropdown, which lands after Filter's place.
  const tabs = (
    <>
      <ProjectHeaderLead />
      <NetworkTabs
        tabs={{
          value: tab,
          onValueChange: (next) => onSearch({ ...NO_LIST, view: next === "comments" ? "comments" : undefined }),
          choices: [
            { value: "posts", label: "Posts", count: view ? view.posts.length : undefined },
            { value: "comments", label: "Comments", count: view ? view.comments.filter((row) => row.status === "open").length : undefined },
          ],
        }}
      />
    </>
  )

  const accountPicker = view ? (
    <AppAccountPicker
      network={network}
      accounts={view.accounts}
      freeAccounts={view.freeAccounts}
      selectedId={account?.id ?? null}
      onSelect={setAccountId}
      onAdd={async (added) => {
        try {
          await putAccountInProject(projectId, added)
          await refresh()
        } catch (failure) {
          showErrorToast(getProjectErrorMessage(failure))
        }
      }}
      onRemove={async (removed) => {
        try {
          await takeAccountOutOfProject(removed)
          if (removed === accountId) setAccountId(null)
          await refresh()
        } catch (failure) {
          showErrorToast(getProjectErrorMessage(failure))
        }
      }}
    />
  ) : null

  const controls = (
    <NewPostPopover open={composing} onOpenChange={setComposing}>
      {view ? (
        // A guest from Project posts from the project's archive only (part 33).
        <PostComposer
          key={formKey}
          network={network}
          projectId={projectId}
          account={account}
          accounts={view.accounts}
          guest={Boolean(guest)}
          accountPicker={accountPicker}
          onPosted={async () => {
            setComposing(false)
            setFormKey((count) => count + 1)
            onSearch(NO_LIST)
            await refresh()
          }}
        />
      ) : (
        <LoadingRow label="Reading the accounts" />
      )}
    </NewPostPopover>
  )

  const projectMenu: ProjectMenuMore = { jobs: guest ? null : { waiting: jobsWaiting, onOpen: () => onSearch({ window: "jobs" }) } }
  const reading = view ? null : error ? (
    <ErrorRow message={error} onRetry={() => void refresh()} />
  ) : (
    <LoadingRow label={`Reading this project's ${NETWORK_NAMES[network]} posts`} />
  )
  const shared = { network, search, reading, tabs, newPost: controls, projectMenu, refresh }

  return (
    <ProjectFrame
      section={tab}
      recordLabel={tab === "comments" ? "Show the comment" : "Show the accounts"}
      left={left}
      linked={linked}
      dialogs={
        <>
          {dialogs}
          <JobsDropdown
            open={search.window === "jobs" && !guest}
            onClose={() => {
              onSearch({ window: undefined })
              void refresh()
            }}
          />
        </>
      }
    >
      {(frame) =>
        tab === "comments" ? (
          <NetworkComments
            {...shared}
            rows={view?.comments ?? []}
            linked={linked}
            emptyText={`No comments yet. When ${NETWORK_NAMES[network]} tells a phone someone commented on one of its posts, the phone reads it and it shows here.`}
            frame={frame}
          />
        ) : (
          <NetworkPosts
            {...shared}
            name={`content-app-posts-${network}`}
            noun={POSTS}
            accountLabel="Account"
            posts={posts}
            onNewPost={() => setComposing(true)}
            // Calling a post off is the owner's, like posting one.
            callOff={
              guest
                ? null
                : async (ids) => {
                    const { completed, skipped } = await callOffAppPosts(ids)
                    return { done: completed, same: [], kept: skipped.map((id) => ({ id, reason: "the phone has already started on it" })) }
                  }
            }
            describeError={getPhoneAppErrorMessage}
            accounts={
              <PromoteAccountsPanel
                network={network}
                accounts={
                  view
                    ? view.accounts.map((row) => ({
                        id: row.id,
                        name: accountNameWords(network, row.handle),
                        where: row.phone?.name ?? null,
                        signedIn: Boolean(row.handle),
                        blockedReason: "",
                        lastPostAt: lastPosts.get(row.id) ?? null,
                      }))
                    : null
                }
              />
            }
            frame={frame}
          />
        )
      }
    </ProjectFrame>
  )
}
