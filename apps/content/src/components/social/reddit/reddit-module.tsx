import * as React from "react"
import { AlertTriangleIcon, ArrowUpIcon, CalendarIcon, FolderIcon, MapPinIcon, MessagesSquareIcon, SearchIcon, SendIcon, UserIcon } from "lucide-react"

import { CommentingFilter } from "@/components/content-app/commenting-filter"
import { CommentingKeywordsList } from "@/components/content-app/commenting-keywords"
import { NetworkTabs } from "@/components/content-app/network-panes"
import { PickProject } from "@/components/content-app/pick-project"
import type { CrmFrame } from "@/components/crm/crm-frame"
import { PropertyDate, PropertyFact } from "@/components/shared/property-rows"
import type { RecordAction } from "@/components/shared/record-footer"
import { useRecordWork } from "@/components/shared/three-panel/record-actions"
import { CommentsLists } from "@/components/social/comments/comments-lists"
import { POST_STATUS, PostRecord } from "@/components/social/post-record"
import { ProjectNamesProvider } from "@/components/social/project-names"
import { PromoThreadsDropdown } from "@/components/social/projects/promo-threads"
import { StalledJobs } from "@/components/social/stalled-jobs"
import { TodayList } from "@/components/social/today/today-list"
import { ErrorRow } from "@/components/ui/error-row"
import { loadJobCounts, type JobCounts } from "@/lib/api/social/jobs"
import { getProjectErrorMessage, loadProject, pauseProjectCommenting, putAccountInProject, takeAccountOutOfProject, type ProjectView } from "@/lib/api/social/projects"
import { blockRedditSubreddit, getBlockedErrorMessage } from "@/lib/api/social/reddit/blocked"
import { cancelComment, checkRules, getDraftErrorMessage, getPostErrorMessage, rewriteWords, sendComment, writeDrafts } from "@/lib/api/social/reddit/drafts"
import {
  getRedditErrorMessage,
  loadFind,
  loadFinds,
  loadKeywords,
  markKeyword,
  readSubredditRules,
  readThread,
  removeKeyword,
  runKeyword,
  saveNewKeyword,
  setFindsStatus,
  switchKeyword,
} from "@/lib/api/social/reddit/keywords"
import type { CommentingSearch } from "@/lib/content-app/commenting-search"
import { forgetKept, keptKey, useKeptOwner } from "@/lib/content-app/kept-in-browser"
import { plural } from "@/lib/format/plural"
import { useOpenRecord } from "@/lib/nav/list-search"
import { EVERYTHING, isFindsTab, type FindsTab, type RedditView } from "@/lib/social/reddit/options"
import { keywordScopeText, keywordTitle, postButtonWords, postingBlockedReason } from "@/lib/social/wording"
import { showErrorToast } from "@/lib/toast/error-toast"
import type { FindRow, KeywordRow } from "@/server/social/keywords"

import { AccountPicker } from "./account-picker"
import { CommentBox, FindWords, type DraftView } from "./comment-box"
import { FindsList, findsTabChoices, findsTabCounts, openOnRedditAction } from "./finds-list"
import { JobsDropdown } from "./jobs-window"
import { KeywordIdeasDropdown } from "./keyword-ideas-dialog"
import { NewRedditKeyword, type NewRedditKeywordInput } from "./new-reddit-keyword"

/**
 * Reddit's commenting block's lists, in the middle and right of the Projects
 * dashboard (`workspace/docs/commenting.md`; Tyler, 27 Nov 2026: "take out
 * reddit commenting and x commenting as a block feature. Reddit has its own
 * block"). Until then it was a side of each project's Promote; Tyler, 14 Oct
 * 2026, of what it holds: "Today and comments can be part of the views tabs.
 * Accounts can be a dropdown in the right panel to select accounts to use.
 * Jobs can be a button in middle header panel that opens up a modal" (Jobs
 * is in the block's ⋮ since 27 Nov 2026).
 *
 * The middle lists every project's posts, each naming its project, or one
 * project's with Filter's Project row: To look at, Replied and Skipped list
 * the posts (`finds-list.tsx`), Today and Sent their own lists, Keywords every
 * keyword, all in the shared list. The right is the open record: a post with
 * the comment box, a sent comment or a keyword. With none picked, the first
 * one in the list opens, and which one is open is in the address.
 *
 * The right column belongs to the open post's project: Comment as lists that
 * project's accounts, and the project's description, voice and AI spend cap
 * are the ones the drafts use. A pick of account is kept per project, so one
 * picked on one project's post is never offered on another's. The server
 * refuses an account from another project as well (`accountForFind`).
 * Nothing here picks an account for the person or posts by itself.
 *
 * Browser work never happens inside a request. A search takes tens of seconds,
 * so pressing Search writes a job and this asks what the queue is doing until
 * it empties.
 */

/** How often to ask what the queue is doing, while it is doing something. */
const POLL_MS = 2_000

/**
 * The most posts one list reads, the endpoint's own ceiling. Everything gathers
 * every keyword's posts, so the endpoint's default of 100 would cut it short
 * after a few days, with the tab counts quietly short with it.
 */
const FINDS_LIMIT = 500

/** What Reddit's words can be marked as, on the Keywords row's right panel. */
const REDDIT_MARKS = [
  { value: "", label: "Ordinary search words" },
  { value: "you", label: "Names you, rings the bell on new posts" },
]

/** One post with everything its record and the comment box need. */
type OpenFind = NonNullable<Awaited<ReturnType<typeof loadFind>>>

/** A project that uses Reddit, as the Projects dashboard read it. */
export type RedditProject = { id: string; name: string; pausedCommenting: string[] }

/** A change to the address: a key with nothing in it is taken out. */
export type CommentingPatch = { [Key in keyof CommentingSearch]?: string }

export function RedditModule({
  projects,
  onProjectsChanged,
  frame,
  search,
  onSearch,
  retry,
}: {
  /** Every project that uses Reddit, for Filter, New keyword and the windows that belong to one project. */
  projects: RedditProject[]
  /** Reads the projects again, after a project's commenting is paused or resumed. */
  onProjectsChanged: () => Promise<void>
  /** The page's three panels (`ProjectFrame`). */
  frame: CrmFrame
  search: CommentingSearch
  /** Changes the address, keeping whatever the patch leaves out. */
  onSearch: (patch: CommentingPatch) => void
  /**
   * A failed comment's words, put back in the box for its post, with the
   * account that tried, from Try again on Sent. Never sent.
   */
  retry: { findId: string; text: string; accountId: string | null } | null
}) {
  const owner = useKeptOwner()
  const openRecord = useOpenRecord()
  const view = (search.view ?? "new") as RedditView | "keywords"
  const tab: RedditView = view === "keywords" ? "new" : view
  /** The project Filter narrows to, or null for every project's posts. */
  const projectId = search.project && projects.some((project) => project.id === search.project) ? search.project : null
  const projectKey = projects.map((project) => project.id).join(",")
  // The projects commenting on Reddit, which Sent lists while every project shows.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const commentingIds = React.useMemo(() => projects.map((project) => project.id), [projectKey])

  const [keywords, setKeywords] = React.useState<KeywordRow[]>([])
  /** How many comments failed, which Sent reports once it is read, for the ⋮'s Failed comments. */
  const [failedCount, setFailedCount] = React.useState(0)
  /** The accounts Sent's comments came from, for Filter's Account row, once Sent has read them. */
  const [sentAccounts, setSentAccounts] = React.useState<{ id: string; label: string }[]>([])
  const [keywordsLoading, setKeywordsLoading] = React.useState(true)

  /**
   * A keyword's id, or `EVERYTHING`: every keyword's posts in one ranked
   * order. Everything is chosen whenever nothing else is, because the morning
   * question is what to answer, not what one saved search found.
   */
  const selectedKeyword = search.keyword ?? EVERYTHING
  /** New keyword's dropdown, which an empty list opens as well. */
  const [adding, setAdding] = React.useState(false)

  /**
   * The posts, and which keyword they belong to.
   *
   * Kept together so "still reading" can be worked out for this render rather
   * than switched on inside an effect: the rows on screen belong to a keyword,
   * and if that is not the chosen one then the chosen one's rows are still
   * coming. One piece of state, no flag to get out of step with it.
   */
  const [findsState, setFindsState] = React.useState<{
    keywordId: string | null
    rows: FindRow[]
    error: string | null
  }>({ keywordId: null, rows: [], error: null })

  /** True while the list showing opens a post on the right; Today's replies, Sent and Keywords open their own records. */
  const todayReplies = tab === "today" && search.list === "replies"
  const onPosts = view !== "keywords" && (isFindsTab(tab) || (tab === "today" && !todayReplies))
  /** The post open on the right. The list opens its first one when the address names none. */
  const shownFind = onPosts ? (search.open ?? retry?.findId ?? null) : null
  const [detailState, setDetailState] = React.useState<{
    findId: string | null
    detail: OpenFind | null
    drafts: DraftView[]
  }>({ findId: null, detail: null, drafts: [] })

  // Still reading is worked out from what is on screen against what was asked
  // for, rather than switched on. Rows belonging to a different list are
  // simply not shown.
  const findsReady = findsState.keywordId === selectedKeyword
  const findsLoading = !findsReady
  const finds = findsReady ? findsState.rows : []
  const findsError = findsReady ? findsState.error : null

  const detailReady = Boolean(shownFind && detailState.findId === shownFind)
  const detailLoading = Boolean(shownFind) && !detailReady
  const detail = detailReady ? detailState.detail : null
  const drafts = detailReady ? detailState.drafts : []

  /**
   * The open post's project, whose accounts, voice and spend cap the right
   * column works with: the post's own, or Filter's project while the post is
   * not in the list (a self-promotion thread).
   */
  const openRow = finds.find((row) => row.id === shownFind) ?? null
  const postProjectId = openRow?.projectId || detail?.project?.id || projectId
  const [postView, setPostView] = React.useState<ProjectView | null>(null)
  const shownView = postView && postView.project.id === postProjectId ? postView : null

  /**
   * The account picked beside Post, kept per project, so an account picked on
   * one project's post is never offered on another's. Nothing is picked to
   * begin with, because picking one for the person is the one thing this
   * must not do. Try again's account goes with its post's project.
   */
  const [picks, setPicks] = React.useState<Record<string, string | null>>({})
  const retryAccount = retry && shownFind === retry.findId ? retry.accountId : null
  const rawAccountId = postProjectId ? (postProjectId in picks ? picks[postProjectId] : retryAccount) : null
  const setAccountId = (accountId: string | null) => {
    if (postProjectId) setPicks((current) => ({ ...current, [postProjectId]: accountId }))
  }
  const account = shownView?.accounts.find((row) => row.id === rawAccountId) ?? null

  /** What the queue is doing, every project's, read here since the list belongs to no one project. */
  const [jobs, setJobs] = React.useState<JobCounts | null>(null)
  const working = jobs ? jobs.queued + jobs.running > 0 : false
  const redditPaused = jobs?.pausedApps.includes("reddit") ?? false

  // The figures on screen are still the last true ones when a read fails; the next read catches up.
  const refreshJobs = React.useCallback(
    (): Promise<void> => loadJobCounts().then(setJobs, () => undefined),
    []
  )

  const refreshView = React.useCallback(async () => {
    if (!postProjectId) return
    try {
      setPostView(await loadProject(postProjectId))
    } catch (error) {
      showErrorToast(getProjectErrorMessage(error))
    }
  }, [postProjectId])

  React.useEffect(() => {
    void refreshJobs()
  }, [refreshJobs])

  React.useEffect(() => {
    if (!postProjectId) return
    let live = true
    loadProject(postProjectId).then(
      (next) => {
        if (live) setPostView(next)
      },
      (error: unknown) => showErrorToast(getProjectErrorMessage(error))
    )
    return () => {
      live = false
    }
  }, [postProjectId])

  const refreshKeywords = React.useCallback(async () => {
    setKeywordsLoading(true)
    try {
      setKeywords(await loadKeywords(projectId))
    } catch (error) {
      showErrorToast(getRedditErrorMessage(error))
    } finally {
      setKeywordsLoading(false)
    }
  }, [projectId])

  // The keywords as the list opens; every later read follows a change made here.
  React.useEffect(() => {
    let live = true
    loadKeywords(projectId).then(
      (rows) => {
        if (!live) return
        setKeywords(rows)
        setKeywordsLoading(false)
      },
      (error: unknown) => {
        if (!live) return
        showErrorToast(getRedditErrorMessage(error))
        setKeywordsLoading(false)
      }
    )
    return () => {
      live = false
    }
  }, [projectId])

  /**
   * Reads the posts for a keyword, or for every keyword in the project when
   * Everything is chosen.
   *
   * Every `setState` lands in a callback the fetch calls back into, never in
   * the body of an effect, which is the rule this app follows: an effect may
   * set state from an external system's answer and not before it.
   */
  const refreshFinds = React.useCallback(
    (keywordId: string): Promise<void> =>
      loadFinds({
        projectId: projectId ?? undefined,
        keywordId: keywordId === EVERYTHING ? undefined : keywordId,
        status: "all",
        limit: FINDS_LIMIT,
      }).then(
        (rows) => setFindsState({ keywordId, rows, error: null }),
        (error: unknown) =>
          setFindsState({
            keywordId,
            rows: [],
            error: getRedditErrorMessage(error),
          })
      ),
    [projectId]
  )

  const refreshDetail = React.useCallback(
    (findId: string): Promise<void> =>
      loadFind(findId).then(
        (found) => {
          if (!found) {
            setDetailState({ findId, detail: null, drafts: [] })
            return
          }
          setDetailState({ findId, detail: found, drafts: found.drafts })
        },
        (error: unknown) => {
          showErrorToast(getRedditErrorMessage(error))
          // Marked read even though it failed, so the panel shows its error
          // state instead of spinning on a read that is not coming.
          setDetailState({ findId, detail: null, drafts: [] })
        }
      ),
    // Listed only because the React Compiler would not keep the memo without it.
    [setDetailState]
  )

  // The first list, and every later one when the chosen keyword changes. The
  // guard is what keeps every `setState` inside the fetch's own callback.
  React.useEffect(() => {
    void refreshFinds(selectedKeyword)
  }, [refreshFinds, selectedKeyword])

  React.useEffect(() => {
    if (!shownFind) return
    void refreshDetail(shownFind)
  }, [refreshDetail, shownFind])

  /**
   * Asks what the queue is doing, only while it has something in it.
   *
   * A browser job takes tens of seconds and finishes without telling anybody,
   * so the screen has to ask. When the queue empties the asking stops, which
   * is why this watches `working` rather than running a timer all day.
   */
  React.useEffect(() => {
    if (!working) return
    let live = true
    /** The jobs left at the last ask, so a finished one is noticed. */
    let lastLeft: number | null = null
    const timer = setInterval(async () => {
      try {
        const next = await loadJobCounts()
        if (!live) return
        setJobs(next)
        // A job has finished, so whatever it wrote is worth reading. Not only
        // when the queue empties: a search is followed by reply reads and
        // rules reads that take minutes, and its posts, and each post's
        // replies, should show as they land.
        const waiting = next.queued + next.running
        const finished = waiting === 0 || (lastLeft !== null && waiting < lastLeft)
        lastLeft = waiting
        if (finished) {
          await refreshKeywords()
          await refreshFinds(selectedKeyword)
          if (shownFind) await refreshDetail(shownFind)
          await refreshView()
        }
      } catch {
        // A failed ask is not worth a toast: the next one is two seconds away
        // and the figures on screen are still the last true ones.
      }
    }, POLL_MS)

    return () => {
      live = false
      clearInterval(timer)
    }
  }, [
    working,
    refreshKeywords,
    refreshFinds,
    refreshDetail,
    refreshView,
    selectedKeyword,
    shownFind,
  ])

  async function afterQueueing() {
    // The job is written either way; the asking above catches up if this read fails.
    await refreshJobs()
  }

  // Named by the queue rather than guessed. A job that reads one post's
  // replies belongs to no keyword, so reading replies never makes every
  // keyword card claim it is searching.
  const searchingIds = jobs?.searchingKeywordIds
  const runningKeywords = React.useMemo(() => new Set(searchingIds ?? []), [searchingIds])

  /** Saves a keyword, in Filter's project or the one the form asked for, then searches it at once. */
  const addKeyword = async ({ projectId: picked, ...input }: NewRedditKeywordInput): Promise<boolean> => {
    const into = projectId ?? picked
    if (!into) return false
    let id: string
    try {
      id = (await saveNewKeyword({ ...input, projectId: into })).id
    } catch (error) {
      showErrorToast(getRedditErrorMessage(error))
      return false
    }
    await refreshKeywords()
    // On Keywords the new one opens on the right; on a list of posts, its posts are listed.
    if (view === "keywords") openRecord(id)
    else onSearch({ view: undefined, list: undefined, open: undefined, page: undefined, q: undefined, keyword: id })
    try {
      await runKeyword(id)
      await afterQueueing()
    } catch (error) {
      showErrorToast(getRedditErrorMessage(error))
    }
    return true
  }

  /** Filter: Project and Keyword. A keyword is its project's, so a new project lets it go. */
  const filter = (
    <CommentingFilter
      network="reddit"
      projects={projects}
      project={projectId ?? undefined}
      keywords={keywords.map((row) => ({ id: row.id, label: keywordTitle(row), projectName: row.projectName }))}
      keyword={search.keyword}
      accounts={tab === "comments" && search.list !== "failed" ? sentAccounts : null}
      account={tab === "comments" ? search.sender : undefined}
      onChange={(patch) => {
        // Filter's Account is the address's `sender`.
        const { account, ...rest } = patch
        onSearch({ ...rest, ...("account" in patch ? { sender: account } : {}), open: undefined, page: undefined })
      }}
    />
  )

  /**
   * The header's ⋮ on Sent: Failed comments, and back to the sent ones from
   * there (Tyler, 28 Nov 2026: "Add 3 dot dropdown here and move failed
   * comments there. Remove this 2 tabs").
   */
  const sentMenu =
    tab !== "comments"
      ? []
      : search.list === "failed"
        ? [{ label: "Sent comments", icon: <SendIcon className="size-4" />, onClick: () => onSearch({ list: undefined, open: undefined, page: undefined, q: undefined }) }]
        : [
            {
              label: failedCount ? `Failed comments · ${failedCount}` : "Failed comments",
              icon: <AlertTriangleIcon className="size-4" />,
              onClick: () => onSearch({ list: "failed", open: undefined, page: undefined, q: undefined }),
            },
          ]

  /** Another list: the address keeps it, and the search only between the lists of posts, which it was typed for. */
  const pickTab = (next: string) =>
    onSearch({
      view: next === "new" ? undefined : next,
      open: undefined,
      page: undefined,
      list: undefined,
      retry: undefined,
      ...(isFindsTab(tab) && view !== "keywords" && isFindsTab(next as RedditView) ? {} : { q: undefined }),
    })
  const tabsWith = (counts: Record<FindsTab, number>) => <NetworkTabs tabs={{ value: view, onValueChange: pickTab, choices: findsTabChoices(counts) }} />

  const refreshPosts = async () => {
    await Promise.all([refreshFinds(selectedKeyword), refreshKeywords()])
  }
  const work = useRecordWork({ describeError: getRedditErrorMessage, refresh: refreshPosts })

  /** Puts posts away, and the comment half-typed on each with it. */
  const skip = async (ids: string[]) => {
    const answer = await setFindsStatus(ids, "skipped")
    for (const id of answer.completed) forgetKept(keptKey("reddit-comment", owner, id))
    return answer
  }
  const block = (subreddit: string) =>
    blockRedditSubreddit(subreddit).catch((error: unknown) => {
      throw new Error(getBlockedErrorMessage(error))
    })

  /**
   * Said above the posts while jobs wait and the browser program is not
   * running, because nothing else on this dashboard can tell a search that
   * is coming from one that never will. Tyler, 13 Oct 2026.
   */
  // In the header as a small amber warning rather than a row of its own
  // (Tyler, 12 Nov 2026: "this belong somewhere else so that it doesnt take up
  // a row of space"). Its words are its tooltip; pressing it opens the jobs.
  const stalled = jobs && !jobs.programRunning && jobs.queued > 0 ? <StalledJobs queued={jobs.queued} onOpen={() => onSearch({ window: "jobs" })} /> : null

  const handle = account?.handle || null

  const accountPicker = (
    <AccountPicker
      accounts={shownView?.accounts ?? []}
      freeAccounts={shownView?.freeAccounts ?? []}
      selectedId={account?.id ?? null}
      onSelect={setAccountId}
      onAdd={async (accountId) => {
        if (!postProjectId) return
        try {
          await putAccountInProject(postProjectId, accountId)
          await refreshView()
        } catch (error) {
          showErrorToast(getProjectErrorMessage(error))
        }
      }}
      onRemove={async (accountId) => {
        try {
          await takeAccountOutOfProject(accountId)
          if (accountId === rawAccountId) setAccountId(null)
          await refreshView()
        } catch (error) {
          showErrorToast(getProjectErrorMessage(error))
        }
      }}
    />
  )

  /** The comment written under the open post. */
  const commentBox = (
    <CommentBox
      find={detail}
      prefill={retry}
      handle={handle}
      postWords={postButtonWords(account)}
      drafts={drafts}
      working={working}
      disabledReason={postingBlockedReason(account, detail)}
      postingState={account?.posting ?? null}
      voiceName={account?.voice?.name ?? null}
      accountPicker={accountPicker}
      onReadRules={async (findId: string) => {
        try {
          await readSubredditRules(findId)
          await afterQueueing()
          // The read is queued, so the line says it is coming.
          await refreshDetail(findId)
        } catch (error) {
          showErrorToast(getRedditErrorMessage(error))
        }
      }}
      onDraft={async (findId: string) => {
        try {
          const written = await writeDrafts({ findId, accountId: account?.id ?? null })
          // A draft is born unsent. The endpoint does not say so because there
          // is nothing else it could be.
          setDetailState((current) => ({
            ...current,
            drafts: [
              ...written.map((draft) => ({ ...draft, status: "draft" })),
              ...current.drafts,
            ],
          }))
        } catch (error) {
          showErrorToast(getDraftErrorMessage(error))
        }
      }}
      onCheckRules={async (findId, text) => {
        try {
          return await checkRules({ findId, accountId: account?.id ?? null, text })
        } catch (error) {
          showErrorToast(getDraftErrorMessage(error))
          return null
        }
      }}
      onRewrite={async (findId, text, how) => {
        try {
          return await rewriteWords({ findId, accountId: account?.id ?? null, text, how })
        } catch (error) {
          showErrorToast(getDraftErrorMessage(error))
          return null
        }
      }}
      onPost={async (input) => {
        try {
          const { undoUntil } = await sendComment({ ...input, accountId: account?.id ?? null })
          await afterQueueing()
          // The queue does not count a job that is not due yet, so nothing
          // would ask again once the ten seconds are up. This asks once
          // then, and the asking carries on while the comment is sent.
          if (undoUntil) {
            setTimeout(() => void afterQueueing(), new Date(undoUntil).getTime() - Date.now() + 1_000)
          }
          return { undoUntil }
        } catch (error) {
          showErrorToast(getPostErrorMessage(error))
          // A refusal may come from figures that moved since the last look.
          await afterQueueing()
          return null
        }
      }}
      onUndo={async (findId) => {
        try {
          await cancelComment(findId)
          await afterQueueing()
          return true
        } catch (error) {
          showErrorToast(getPostErrorMessage(error))
          await afterQueueing()
          return false
        }
      }}
      onCancelWaiting={async (findId: string) => {
        const back = await cancelComment(findId).catch((error: unknown) => {
          showErrorToast(getPostErrorMessage(error))
          return null
        })
        await afterQueueing()
        return back
      }}
    />
  )

  const readReplies = async (findId: string) => {
    try {
      await readThread(findId)
      await afterQueueing()
      // The read is queued, so the replies say they are coming.
      await refreshDetail(findId)
    } catch (error) {
      showErrorToast(getRedditErrorMessage(error))
    }
  }

  /** The open post on the right, from a list of posts or from Today. `from` is what its row knows. */
  const postRecord = (actions: RecordAction[], from: { title: string; projectName: string } | null) => {
    const projectName = from?.projectName ?? detail?.project?.name
    const stands = openRow?.status ?? detail?.status
    const status = stands ? (stands === "commented" ? POST_STATUS.commented : stands === "skipped" ? POST_STATUS.skipped : POST_STATUS.new) : null
    return (
      <PostRecord
        network="reddit"
        openId={shownFind ?? ""}
        title={from?.title || detail?.title || "Post"}
        status={status}
        loading={detailLoading ? "Reading the post" : null}
        details={
          detail ? (
            <>
              <PropertyFact icon={<MapPinIcon />} label="Where" value={`r/${detail.subreddit}`} />
              <PropertyFact icon={<UserIcon />} label="Posted by" value={detail.author ? `u/${detail.author}` : "Account deleted"} tone={detail.author ? "plain" : "empty"} />
              <PropertyFact icon={<CalendarIcon />} label="Posted" value={detail.postedAt ? <PropertyDate value={detail.postedAt} time /> : "Unknown"} tone={detail.postedAt ? "plain" : "empty"} />
              <PropertyFact icon={<ArrowUpIcon />} label="Upvotes" value={detail.score.toLocaleString()} />
              <PropertyFact icon={<MessagesSquareIcon />} label="Replies" value={detail.commentCount.toLocaleString()} />
              {detail.keyword ? <PropertyFact icon={<SearchIcon />} label="Keyword" value={keywordTitle(detail.keyword)} /> : null}
              {projectName && !projectId ? <PropertyFact icon={<FolderIcon />} label="Project" value={projectName} /> : null}
            </>
          ) : null
        }
        box={commentBox}
        actions={actions.length || !detail ? actions : [openOnRedditAction(detail.url)]}
      >
        {detail ? (
          <FindWords find={detail} redditPaused={redditPaused} onRead={readReplies} />
        ) : (
          <ErrorRow message="The post could not be read." onRetry={() => (shownFind ? void refreshDetail(shownFind) : undefined)} />
        )}
      </PostRecord>
    )
  }

  /** A window that belongs to one project, asked for while every project's posts show: which project first. */
  const windowProject = search.window === "ideas" || search.window === "threads" ? projectId : null
  const asking = (search.window === "ideas" || search.window === "threads") && !windowProject
  const closeWindow = () => onSearch({ window: undefined })

  const windows = (
    <>
      <PickProject
        open={asking}
        title={search.window === "ideas" ? "Keyword ideas" : "Self-promotion threads"}
        description={
          search.window === "ideas"
            ? "Ideas are written from one project's description. Which project are they for?"
            : "Each project has its own subreddits. Whose threads do you want?"
        }
        projects={projects}
        onPick={(picked) => onSearch({ project: picked, keyword: undefined })}
        onClose={closeWindow}
      />
      {windowProject ? (
        <KeywordIdeasDropdown
          key={`ideas-${windowProject}`}
          projectId={windowProject}
          open={search.window === "ideas"}
          onClose={closeWindow}
          onAdd={async (idea) => {
            try {
              const { id } = await saveNewKeyword(
                "term" in idea
                  ? { term: idea.term, subreddits: [], sort: "relevance", timeWindow: "week", projectId: windowProject }
                  : { term: "", subreddits: [idea.subreddit], sort: "new", timeWindow: "week", projectId: windowProject }
              )
              await refreshKeywords()
              await runKeyword(id)
              await afterQueueing()
            } catch (error) {
              showErrorToast(getRedditErrorMessage(error))
              throw error
            }
          }}
        />
      ) : null}
      {windowProject ? (
        <PromoThreadsDropdown
          // Keyed by the project, so another project's threads never show.
          key={`threads-${windowProject}`}
          projectId={windowProject}
          open={search.window === "threads"}
          onClose={closeWindow}
          onOpen={(findId) => {
            // The thread opens beside the posts, so any other list gives way to To look at, the list it is on.
            onSearch({ window: undefined, list: undefined, page: undefined, open: findId, ...(isFindsTab(tab) ? (view === "keywords" ? { view: undefined, q: undefined } : {}) : { view: undefined, q: undefined }) })
          }}
        />
      ) : null}
      <JobsDropdown
        open={search.window === "jobs"}
        onClose={() => {
          closeWindow()
          // A job may have been cancelled or tried again in there, so the
          // queue is read again.
          void refreshJobs()
        }}
      />
    </>
  )

  const newKeyword = <NewRedditKeyword open={adding} onOpenChange={setAdding} projects={projectId ? null : projects} onAdd={addKeyword} />
  const listSearch = { q: search.q, open: search.open, page: search.page, size: search.size }
  const shared = { frame, filter, view: stalled, primary: newKeyword, windows }
  /** False once the open post's own read said it is gone; one in the list is always there. */
  const known = Boolean(openRow) || !detailReady || detail !== null

  let list: React.ReactNode
  if (view === "keywords") {
    list = (
      <CommentingKeywordsList
        network="Reddit"
        frame={frame}
        tabs={tabsWith(findsTabCounts(finds))}
        filter={filter}
        search={listSearch}
        keywords={keywords.map((row) => ({
          id: row.id,
          title: keywordTitle(row),
          projectId: row.projectId,
          projectName: row.projectName,
          kind: row.term ? "Search words" : "Watch one subreddit's new posts",
          where: keywordScopeText(row),
          toLook: row.newCount,
          found: `${row.postCount} ${plural(row.postCount, "post")}, ${row.newCount} to look at`,
          lastRunAt: row.lastRunAt,
          enabled: row.enabled,
          running: runningKeywords.has(row.id),
          failed: row.lastRun?.status === "failed" ? row.lastRun.error || "The last search failed." : null,
          runWords: row.term ? "Search again" : "Read again",
          goes: "Every post found under it goes too.",
          // Words only: a watch names a subreddit, not your name.
          mark: row.term ? { value: row.mark, choices: REDDIT_MARKS } : null,
          bell: null,
        }))}
        loading={keywordsLoading && !keywords.length}
        stalled={jobs ? !jobs.programRunning : false}
        newKeyword={(dropdown) => <NewRedditKeyword {...dropdown} projects={projectId ? null : projects} onAdd={addKeyword} />}
        onShowPosts={(keyword) => onSearch({ view: undefined, open: undefined, page: undefined, q: undefined, keyword: keyword.id, project: keyword.projectId })}
        pausedFor={(id) => projects.find((project) => project.id === id)?.pausedCommenting.includes("reddit") ?? false}
        changes={{
          run: async (id) => {
            await runKeyword(id)
            await afterQueueing()
          },
          switch: switchKeyword,
          mark: (id, mark) => markKeyword(id, mark === "you" ? "you" : ""),
          bell: async () => undefined,
          remove: async (id) => {
            await removeKeyword(id)
            // Its posts are not listed any more, so Filter lets it go.
            if (selectedKeyword === id) onSearch({ keyword: undefined })
          },
          pause: async (id, paused) => {
            await pauseProjectCommenting(id, "reddit", paused)
            await onProjectsChanged()
          },
        }}
        refresh={refreshKeywords}
        describeError={getRedditErrorMessage}
        windows={windows}
      />
    )
  } else if (tab === "today") {
    list = (
      <TodayList
        {...shared}
        tabs={tabsWith(findsTabCounts(finds))}
        search={listSearch}
        projectId={projectId}
        replies={todayReplies}
        onReplies={(replies) => onSearch({ list: replies ? "replies" : undefined, open: undefined, page: undefined, q: undefined })}
        known={known}
        onSkip={async (ids) => {
          const answer = await skip(ids)
          void refreshPosts()
          return answer
        }}
        record={(actions, row) => postRecord(detail ? [...actions, openOnRedditAction(detail.url)] : actions, row ? { title: row.title, projectName: row.project.name } : null)}
      />
    )
  } else if (tab === "comments") {
    list = (
      <CommentsLists
        {...shared}
        tabs={tabsWith(findsTabCounts(finds))}
        menuItems={sentMenu}
        search={listSearch}
        projectId={projectId}
        among={commentingIds}
        list={search.list === "failed" ? "failed" : "sent"}
        accountId={search.sender}
        onFailedCount={setFailedCount}
        onAccounts={setSentAccounts}
      />
    )
  } else {
    list = (
      <FindsList
        {...shared}
        tab={isFindsTab(tab) ? tab : "new"}
        tabs={tabsWith}
        search={listSearch}
        openId={shownFind ?? undefined}
        known={known}
        finds={finds}
        loading={findsLoading}
        error={findsError}
        onRetry={() => void refreshFinds(selectedKeyword)}
        everything={selectedKeyword === EVERYTHING}
        hasKeywords={keywords.length > 0}
        onNewKeyword={() => setAdding(true)}
        work={work}
        onSkip={skip}
        onBlock={block}
        record={(actionsOf) => postRecord(openRow ? actionsOf(openRow) : [], openRow ? { title: openRow.title, projectName: openRow.projectName } : null)}
      />
    )
  }
  return <ProjectNamesProvider value={!projectId}>{list}</ProjectNamesProvider>
}
