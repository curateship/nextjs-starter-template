import * as React from "react"
import { ExternalLinkIcon, Loader2Icon, RefreshCwIcon, SkipForwardIcon } from "lucide-react"

import { listTimeText } from "@/lib/content-app/list-time"
import { FormSection } from "@/components/shared/clicked-dropdown"
import { DropdownView } from "@/components/shared/dropdown-view"
import type { ActionView } from "@/components/shared/record-footer"
import { CommentBox, FindWords, PostsAs, type DraftView, type FindDetail } from "@/components/social/reddit/comment-box"
import { openOnReddit } from "@/components/social/reddit/finds-list"
import { Button } from "@/components/ui/button"
import { LoadingRow } from "@/components/ui/loading-row"
import { ScrollArea } from "@/components/ui/scroll-area"
import {
  cancelComment,
  checkRules,
  getDraftErrorMessage,
  getPostErrorMessage,
  rewriteWords,
  sendComment,
  writeDrafts,
} from "@/lib/api/social/reddit/drafts"
import {
  getHelpErrorMessage,
  loadHelpPage,
  readHelpPostsFor,
  type HelpPage,
} from "@/lib/api/social/reddit/help-posts"
import {
  getRedditErrorMessage,
  loadFind,
  readSubredditRules,
  readThread,
  setFindsStatus,
} from "@/lib/api/social/reddit/keywords"
import { postButtonWords, postingBlockedReason } from "@/lib/social/wording"
import { showErrorToast } from "@/lib/toast/error-toast"

import { Hint } from "../hint"

/** How often to ask again while a read is on its way. */
const POLL_MS = 3_000

/** As wide as the comment box needs: a right panel at its widest. */
export const HELP_POSTS_WIDTH = "32rem"

/**
 * Helpful comments that build karma: the newest posts in the subreddits one
 * account has joined, answered with help and never a word about what you
 * make. Tyler, 12 Oct 2026: it lives on the Reddit accounts dashboard.
 *
 * The list, then a post in the same comment box the Projects dashboard has,
 * with every rule Post has. Drafts here are told to help and to mention
 * nothing. Nothing posts without the button being pressed.
 */
export function HelpPosts({ accountId, back, onLeave }: ActionView & { accountId: string }) {
  const [page, setPage] = React.useState<HelpPage | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [selected, setSelected] = React.useState<string | null>(null)
  const [detail, setDetail] = React.useState<{ findId: string; find: FindDetail; drafts: DraftView[] } | null>(null)
  const [asking, setAsking] = React.useState(false)

  const refresh = React.useCallback(
    (): Promise<void> =>
      loadHelpPage(accountId).then(
        (next) => {
          setPage(next)
          setError(null)
        },
        (failure: unknown) => setError(getHelpErrorMessage(failure))
      ),
    [accountId]
  )

  const refreshDetail = React.useCallback(
    (findId: string): Promise<void> =>
      loadFind(findId).then(
        (found) => {
          if (!found) {
            setDetail(null)
            setSelected(null)
            return
          }
          setDetail({ findId, find: found, drafts: found.drafts })
        },
        (failure: unknown) => showErrorToast(getRedditErrorMessage(failure))
      ),
    []
  )

  React.useEffect(() => {
    void refresh()
  }, [refresh])

  React.useEffect(() => {
    if (!selected) return
    void refreshDetail(selected)
  }, [refreshDetail, selected])

  // A read of the subreddits, a post's replies or a subreddit's rules takes
  // the reader browser a minute, so the window asks again until it lands.
  const busy =
    Boolean(page?.reading) ||
    Boolean(detail && detail.findId === selected && (detail.find.threadReading || detail.find.rules.reading))
  React.useEffect(() => {
    if (!busy) return
    const timer = setInterval(() => {
      void refresh()
      if (selected) void refreshDetail(selected)
    }, POLL_MS)
    return () => clearInterval(timer)
  }, [busy, refresh, refreshDetail, selected])

  const account = page?.account ?? null
  const name = account?.handle ? `u/${account.handle}` : "this account"
  const open = selected && detail?.findId === selected ? detail : null

  if (selected) {
    const toList = () => {
      setSelected(null)
      void refresh()
    }
    return (
      <DropdownView
        title={`A post for ${name}`}
        tip="Drafts here only help, and never mention what you make."
        // What is typed lives in the comment box, so a click outside never throws it away.
        holdOpen
        scrolls={false}
        onLeave={toList}
        footer={
          <>
            {open ? (
              <Button type="button" variant="outline" size="sm" onClick={() => openOnReddit(open.find.url)}>
                <ExternalLinkIcon />
                Open on Reddit
              </Button>
            ) : null}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={async () => {
                try {
                  setSelected(null)
                  await setFindsStatus([selected], "skipped")
                  await refresh()
                } catch (failure) {
                  showErrorToast(getRedditErrorMessage(failure))
                }
              }}
            >
              <SkipForwardIcon />
              Skip
            </Button>
          </>
        }
      >
        {/* The comment box needs a height of its own to keep Post in reach while the post scrolls, as on Commenting. */}
        <div className="-mx-3 -mb-3 flex h-[min(70vh,680px)] min-h-0 flex-col">
          <ScrollArea className="min-h-0 flex-1">
            <div className="grid grid-cols-[minmax(0,1fr)] gap-4 px-3 pb-3 [overflow-wrap:anywhere]">
              {open ? (
                <FindWords
                  find={open.find}
                  title={open.find.title}
                  redditPaused={false}
                  onRead={async (findId) => {
                    try {
                      await readThread(findId)
                      await refreshDetail(findId)
                    } catch (failure) {
                      showErrorToast(getRedditErrorMessage(failure))
                    }
                  }}
                />
              ) : (
                <LoadingRow label="Reading the post" />
              )}
            </div>
          </ScrollArea>
          <CommentBox
            find={open?.find ?? null}
            handle={account?.handle || null}
            postWords={postButtonWords(account)}
            drafts={open?.drafts ?? []}
            working={busy}
            disabledReason={account ? postingBlockedReason(account, open?.find ?? null) : null}
            postingState={account?.posting ?? null}
            voiceName={account?.voice?.name ?? null}
            accountPicker={<PostsAs handle={account?.handle || null} postingState={account?.posting ?? null} />}
            onReadRules={async (findId) => {
              try {
                await readSubredditRules(findId)
                await refreshDetail(findId)
              } catch (failure) {
                showErrorToast(getRedditErrorMessage(failure))
              }
            }}
            onDraft={async (findId) => {
              try {
                const written = await writeDrafts({ findId, accountId })
                setDetail((current) =>
                  current
                    ? { ...current, drafts: [...written.map((draft) => ({ ...draft, status: "draft" })), ...current.drafts] }
                    : current
                )
              } catch (failure) {
                showErrorToast(getDraftErrorMessage(failure))
              }
            }}
            onCheckRules={async (findId, text) => {
              try {
                return await checkRules({ findId, accountId, text })
              } catch (failure) {
                showErrorToast(getDraftErrorMessage(failure))
                return null
              }
            }}
            onRewrite={async (findId, text, how) => {
              try {
                return await rewriteWords({ findId, accountId, text, how })
              } catch (failure) {
                showErrorToast(getDraftErrorMessage(failure))
                return null
              }
            }}
            onPost={async (input) => {
              try {
                const { undoUntil } = await sendComment({ ...input, accountId })
                await refresh()
                return { undoUntil }
              } catch (failure) {
                showErrorToast(getPostErrorMessage(failure))
                await refresh()
                return null
              }
            }}
            onUndo={async (findId) => {
              try {
                await cancelComment(findId)
                await refresh()
                return true
              } catch (failure) {
                showErrorToast(getPostErrorMessage(failure))
                return false
              }
            }}
            onCancelWaiting={async (findId) => {
              const back = await cancelComment(findId).catch((failure: unknown) => {
                showErrorToast(getPostErrorMessage(failure))
                return null
              })
              await refresh()
              return back
            }}
          />
        </div>
      </DropdownView>
    )
  }

  return (
    <DropdownView
      back={back}
      title={`Help-only posts for ${name}`}
      tip={`New posts in the subreddits ${name} has joined. A comment here only helps and never mentions what you make, so the account reads as a person and earns karma.`}
      onLeave={onLeave}
    >
      <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
        <FormSection title="Subreddits it has joined">
          <p className="text-sm text-muted-foreground">
            {page
              ? page.account.joinedSubreddits.length
                ? `${page.account.joinedSubreddits.slice(0, 6).map((sub) => `r/${sub}`).join(", ")}${page.account.joinedSubreddits.length > 6 ? " and more" : ""}. ${page.answered} answered so far.`
                : "None yet. Its daily warm-up joins some."
              : "Reading the account"}
          </p>
          <Button
            type="button"
            variant="outline"
            className="justify-self-start"
            disabled={asking || Boolean(page?.reading)}
            onClick={async () => {
              setAsking(true)
              try {
                await readHelpPostsFor(accountId)
                await refresh()
              } catch (failure) {
                showErrorToast(getHelpErrorMessage(failure))
              } finally {
                setAsking(false)
              }
            }}
          >
            {asking || page?.reading ? <Loader2Icon className="animate-spin" /> : <RefreshCwIcon />}
            {page?.reading ? "Reading" : "Read new posts"}
          </Button>
        </FormSection>
        <FormSection title="Posts to help with">
          {error ? (
            <div className="grid gap-3">
              <p className="text-sm text-muted-foreground">The posts could not be read. {error}</p>
              <Button type="button" variant="outline" className="justify-self-start" onClick={() => void refresh()}>
                <RefreshCwIcon />
                Try again
              </Button>
            </div>
          ) : !page ? (
            <LoadingRow label="Reading the posts" />
          ) : !page.posts.length ? (
            <p className="text-sm text-muted-foreground">
              {page.reading
                ? "Reading the newest posts. Each subreddit takes the reader browser a minute."
                : "No posts waiting. Click Read new posts."}
            </p>
          ) : (
            <div className="grid gap-2">
              {page.posts.map((post) => (
                <div key={post.id} className="flex min-w-0 items-start gap-2 rounded-lg border p-3">
                  <button
                    type="button"
                    onClick={() => setSelected(post.id)}
                    className="grid min-w-0 flex-1 gap-1 text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    <Hint label={post.title}>
                      <span className="block truncate text-sm font-medium">{post.title}</span>
                    </Hint>
                    <span className="block text-xs text-muted-foreground">
                      r/{post.subreddit} ·{post.postedAt ? ` ${listTimeText(post.postedAt)} ·` : null}{" "}
                      {post.commentCount} {post.commentCount === 1 ? "reply" : "replies"}
                      {post.fit === "strong" ? " · Strong fit" : ""}
                    </span>
                  </button>
                  <Hint label="Skip this post">
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label={`Skip ${post.title}`}
                      onClick={async () => {
                        try {
                          await setFindsStatus([post.id], "skipped")
                          await refresh()
                        } catch (failure) {
                          showErrorToast(getRedditErrorMessage(failure))
                        }
                      }}
                    >
                      <SkipForwardIcon />
                    </Button>
                  </Hint>
                </div>
              ))}
            </div>
          )}
        </FormSection>
      </div>
    </DropdownView>
  )
}
