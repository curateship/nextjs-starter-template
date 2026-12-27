import * as React from "react"
import { isString, keptKey, useKept, useKeptOwner, useKeptPath } from "@/lib/content-app/kept-in-browser"
import { AlertTriangleIcon, SendIcon } from "lucide-react"

import { CommentsDashboard, type CommentsTab } from "@/components/social/comments/comments-dashboard"
import { CommentingFilter } from "@/components/content-app/commenting-filter"
import { PickProjectDialog } from "@/components/content-app/pick-project-dialog"
import { CommentingPauseContext } from "@/components/social/commenting-pause"
import { ProjectNamesProvider } from "@/components/social/project-names"
import { ProjectColumns } from "@/components/social/projects/project-columns"
import { PromoThreadsDialog } from "@/components/social/projects/promo-threads"
import { TodayDashboard } from "@/components/social/today/today-dashboard"
import { loadJobCounts, type JobCounts } from "@/lib/api/social/jobs"
import {
  getNetworkErrorMessage,
  getProjectErrorMessage,
  loadProject,
  pauseProjectCommenting,
  putAccountInProject,
  takeAccountOutOfProject,
  type ProjectView,
} from "@/lib/api/social/projects"
import {
  blockRedditSubreddit,
  getBlockedErrorMessage,
} from "@/lib/api/social/reddit/blocked"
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
  getRedditErrorMessage,
  loadFind,
  loadFinds,
  loadKeywords,
  readSubredditRules,
  readThread,
  removeKeyword,
  runKeyword,
  saveNewKeyword,
  setFindsStatus,
  markKeyword,
  switchKeyword,
} from "@/lib/api/social/reddit/keywords"
import type { CommentingWindow } from "@/lib/content-app/commenting-search"
import { plural } from "@/lib/format/plural"
import { useWideScreen } from "@/lib/layout/wide-screen"
import { EVERYTHING, isFindsTab, type RedditView } from "@/lib/social/reddit/options"
import {
  keywordChipTimeText,
  keywordScopeText,
  keywordTitle,
  postButtonWords,
  postingBlockedReason,
} from "@/lib/social/wording"
import { showErrorToast } from "@/lib/toast/error-toast"
import type { FindRow, KeywordRow } from "@/server/social/keywords"

import { AccountPicker } from "./account-picker"
import { AnswerPanel, type DraftView, type FindDetail } from "./answer-panel"
import { firstFindInTab } from "@/lib/social/reddit/first-find"
import { FindsPanel, findsTabChoices, findsTabCounts, type FindsHeaderTools } from "./finds-panel"
import { NetworkTabs } from "@/components/content-app/network-panes"
import { KeywordIdeasDialog } from "./keyword-ideas-dialog"
import { AddKeywordForm, KeywordsBar } from "./keywords-panel"
import { JobsWindow } from "./jobs-window"
import { CommentingKeywordsList } from "@/components/content-app/commenting-keywords"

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
 * the posts, Today and Sent their own lists, Keywords every keyword. The
 * right is the post and the comment box. With no post picked, the first one
 * in the list opens.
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

/** What the module keeps in the address, so a reload or a link lands on the same list, project, keyword and window. */
export type RedditSearch = {
  view?: RedditView | "keywords"
  list?: CommentsTab
  replies?: string
  comment?: string
  /** A window from the block's ⋮ (`commenting-blocks.tsx`). */
  window?: CommentingWindow
  /** The one project whose posts are listed; none is every project's. */
  project?: string
  /** The keyword whose posts are listed; none is every keyword's. */
  keyword?: string
  /** Sent's comments from one account; none is every account's (Features task Part 5). */
  sender?: string
  /** A post, or on Keywords a keyword, opened from a link. */
  open?: string
}

/** What Reddit's words can be marked as, on the Keywords row's right panel. */
const REDDIT_MARKS = [
  { value: "", label: "Ordinary search words" },
  { value: "you", label: "Names you, rings the bell on new posts" },
]

/** A project that uses Reddit, as the Projects dashboard read it. */
export type RedditProject = { id: string; name: string; pausedCommenting: string[] }

export function RedditModule({
  projects,
  onProjectsChanged,
  left,
  search,
  onSearch,
  retry,
}: {
  /** Every project that uses Reddit, for Filter, New keyword and the windows that belong to one project. */
  projects: RedditProject[]
  /** Reads the projects again, after a project's commenting is paused or resumed. */
  onProjectsChanged: () => Promise<void>
  /** The Projects dashboard's left panel. */
  left: React.ReactNode
  search: RedditSearch
  /** Changes the address, keeping whatever the patch leaves out. */
  onSearch: (patch: RedditSearch) => void
  /**
   * A failed comment's words, put back in the box for its post, with the
   * account that tried, from Try again on Sent. Never sent.
   */
  retry: { findId: string; text: string; accountId: string | null } | null
}) {
  const desktop = useWideScreen()
  const view = search.view ?? "new"
  const tab: RedditView = view === "keywords" ? "new" : view
  /** The project Filter narrows to, or null for every project's posts. */
  const projectId = search.project && projects.some((project) => project.id === search.project) ? search.project : null
  const filterProject = projects.find((project) => project.id === projectId) ?? null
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
  const setSelectedKeyword = (id: string) => onSearch({ keyword: id === EVERYTHING ? undefined : id })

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

  /**
   * The posts' search box, in the keywords row. Kept while the keyword or the
   * tab changes, since the words are still in the box to see and clear.
   */
  // Kept per page after a reload too (coming-back.md).
  const [findSearch, setFindSearch] = useKept(keptKey("reddit-find-search", useKeptOwner(), useKeptPath()), "", isString)
  const [selectedFind, setSelectedFind] = React.useState<string | null>(retry?.findId ?? (view === "keywords" ? null : (search.open ?? null)))
  const [detailState, setDetailState] = React.useState<{
    findId: string | null
    detail: FindDetail | null
    drafts: DraftView[]
  }>({ findId: null, detail: null, drafts: [] })

  // Still reading is worked out from what is on screen against what was asked
  // for, rather than switched on. Rows belonging to a different list are
  // simply not shown.
  const findsReady = findsState.keywordId === selectedKeyword
  const findsLoading = !findsReady
  const finds = findsReady ? findsState.rows : []
  const findsError = findsReady ? findsState.error : null

  /**
   * The post the right column shows: the one picked, or with none picked the
   * first in the list, so the column is never empty (part 14). Worked out
   * rather than picked, so a narrow screen stays on the list nobody pressed.
   */
  const shownFind =
    selectedFind ?? (isFindsTab(tab) && findsReady ? firstFindInTab(finds, tab, findSearch) : null)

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
  const postProjectId = openRow?.projectId || projectId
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
          setDetailState({
            findId,
            detail: {
              id: found.id,
              url: found.url,
              subreddit: found.subreddit,
              title: found.title,
              author: found.author,
              score: found.score,
              commentCount: found.commentCount,
              postedAt: found.postedAt,
              body: found.body,
              linkUrl: found.linkUrl,
              linkPage: found.linkPage,
              linkReadAt: found.linkReadAt,
              linkError: found.linkError,
              thread: found.thread,
              threadReadAt: found.threadReadAt,
              threadReading: found.threadReading,
              rules: found.rules,
              pastAnswers: found.pastAnswers,
              removals: found.removals,
              helpAccountId: found.helpAccountId,
            },
            drafts: found.drafts,
          })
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

  // The middle's one header, drawn by the list with its tabs in it.
  /** Saves a keyword, in Filter's project or the one the add box asked for, then searches it at once. */
  const addKeyword = async ({ projectId: picked, ...input }: Parameters<React.ComponentProps<typeof KeywordsBar>["onAdd"]>[0]) => {
    const into = projectId ?? picked
    if (!into) return
    try {
      const { id } = await saveNewKeyword({ ...input, projectId: into })
      await refreshKeywords()
      // On Keywords the new one opens on the right; on a list of posts, its posts are listed.
      if (view === "keywords") onSearch({ open: id })
      else setSelectedKeyword(id)
      setSelectedFind(null)
      await runKeyword(id)
      await afterQueueing()
    } catch (error) {
      showErrorToast(getRedditErrorMessage(error))
    }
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
        setSelectedFind(null)
        // Filter's Account is the address's `sender`.
        const { account, ...rest } = patch
        onSearch({ ...rest, ...("account" in patch ? { sender: account } : {}) })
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
        ? [{ label: "Sent comments", icon: <SendIcon className="size-4" />, onClick: () => onSearch({ list: "sent", comment: undefined }) }]
        : [
            {
              label: failedCount ? `Failed comments · ${failedCount}` : "Failed comments",
              icon: <AlertTriangleIcon className="size-4" />,
              onClick: () => onSearch({ list: "failed", replies: undefined, comment: undefined }),
            },
          ]

  const keywordsPanel = (tabs: React.ReactNode, tools: FindsHeaderTools, slot: (element: HTMLElement | null) => void) => (
    <KeywordsBar
      tabs={tabs}
      tools={tools}
      slot={slot}
      menuItems={sentMenu}
      stalledJobs={stalled}
      searchText={findSearch}
      onSearchText={setFindSearch}
      addProjects={projectId ? null : projects}
      filter={filter}
      keywords={keywords}
      loading={keywordsLoading}
      selectedId={selectedKeyword}
      runningIds={runningKeywords}
      stalled={jobs ? !jobs.programRunning : false}
      onSelect={(id) => {
        setSelectedKeyword(id ?? EVERYTHING)
        setSelectedFind(null)
      }}
      onAdd={addKeyword}
      onRun={async (id) => {
        try {
          await runKeyword(id)
          await afterQueueing()
        } catch (error) {
          showErrorToast(getRedditErrorMessage(error))
        }
      }}
      onSwitch={async (id, enabled) => {
        try {
          await switchKeyword(id, enabled)
          await refreshKeywords()
        } catch (error) {
          showErrorToast(getRedditErrorMessage(error))
        }
      }}
      onMark={async (id, mark) => {
        try {
          await markKeyword(id, mark)
          await refreshKeywords()
        } catch (error) {
          showErrorToast(getRedditErrorMessage(error))
        }
      }}
      onDelete={async (id) => {
        try {
          await removeKeyword(id)
          // The open post goes with its keyword, wherever it is listed.
          if (finds.some((row) => row.id === selectedFind && row.keywordId === id)) {
            setSelectedFind(null)
          }
          if (selectedKeyword === id) {
            setSelectedKeyword(EVERYTHING)
            setSelectedFind(null)
          } else if (selectedKeyword === EVERYTHING) {
            // Everything stays chosen, so nothing else re-reads it, and the
            // removed keyword's posts would stay listed.
            await refreshFinds(EVERYTHING)
          }
          await refreshKeywords()
        } catch (error) {
          showErrorToast(getRedditErrorMessage(error))
        }
      }}
    />
  )

  const keywordNames = React.useMemo(
    () => new Map(keywords.map((row) => [row.id, keywordTitle(row)])),
    [keywords]
  )

  /** Another list: the address keeps it, and drops Sent's own list, window and comment once Sent is left. */
  const pickTab = (next: RedditView | "keywords") => {
    onSearch({
      view: next === "new" ? undefined : next,
      open: undefined,
      ...(next === "comments" ? {} : { list: undefined, replies: undefined, comment: undefined }),
    })
    // The open post may not be in the tab being switched to, and a panel
    // showing a post the list no longer lists is the kind of mismatch
    // nobody can explain afterwards.
    setSelectedFind(null)
  }

  /** Re-reads the list and the keyword counts after a block or an unblock. */
  async function afterBlockChange() {
    await refreshFinds(selectedKeyword)
    await refreshKeywords()
  }

  async function blockSubreddit(subreddit: string) {
    try {
      const answer = await blockRedditSubreddit(subreddit)
      // The open post is leaving the list with the rest of its subreddit,
      // unless it has been replied to, which is never hidden.
      const open = finds.find((row) => row.id === selectedFind)
      if (
        open &&
        open.subreddit.toLowerCase() === answer.subreddit.toLowerCase() &&
        open.status !== "commented"
      ) {
        setSelectedFind(null)
      }
      await afterBlockChange()
    } catch (error) {
      showErrorToast(getBlockedErrorMessage(error))
    }
  }

  /**
   * Said above the posts while jobs wait and the browser program is not
   * running, because nothing else on this dashboard can tell a search that
   * is coming from one that never will. Tyler, 13 Oct 2026.
   */
  // In the header as a small amber warning rather than a row of its own
  // (Tyler, 12 Nov 2026: "this belong somewhere else so that it doesnt take up
  // a row of space"). Its words are its tooltip; pressing it opens the jobs.
  const stalled =
    jobs && !jobs.programRunning && jobs.queued > 0 ? { queued: jobs.queued, onOpen: () => onSearch({ window: "jobs" }) } : null

  /** Today and Comments, drawn under the tabs in place of the posts. */
  const otherView =
    tab === "today" ? (
      <TodayDashboard
        projectId={projectId}
        onOpenPost={(findId) => {
          // A Strong fit post waiting for an answer is on To look at, so the
          // list beside it is the one it belongs to.
          onSearch({ view: undefined })
          setSelectedFind(findId)
        }}
        onOpenReplies={(commentId) => onSearch({ view: "comments", list: undefined, replies: commentId })}
      />
    ) : tab === "comments" ? (
      <CommentsDashboard
        projectId={projectId}
        among={commentingIds}
        onFailedCount={setFailedCount}
        accountId={search.sender}
        onAccounts={setSentAccounts}
        list={search.list ?? "sent"}
        repliesId={search.replies}
        commentId={search.comment}
      />
    ) : null

  const findsPanel = (
    <FindsPanel
      header={keywordsPanel}
      searchText={findSearch}
      everything={selectedKeyword === EVERYTHING}
      keywordNames={keywordNames}
      hasKeywords={keywords.length > 0}
      tab={tab}
      onTabChange={pickTab}
      otherView={otherView}
      finds={finds}
      loading={findsLoading}
      error={findsError}
      selectedId={shownFind}
      onSelect={setSelectedFind}
      onRetry={() => void refreshFinds(selectedKeyword)}
      onBlock={blockSubreddit}
      onSkip={async (findIds) => {
        try {
          if (findIds.includes(selectedFind ?? "")) setSelectedFind(null)
          const answer = await setFindsStatus(findIds, "skipped")
          await refreshFinds(selectedKeyword)
          await refreshKeywords()
          if (answer.skipped.length) {
            showErrorToast(
              `${answer.completed.length} skipped. ${answer.skipped.length} were left alone because they have already been commented on.`
            )
          }
        } catch (error) {
          showErrorToast(getRedditErrorMessage(error))
        }
      }}
    />
  )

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

  const answerPanel = (
    <AnswerPanel
      find={detail}
      prefill={retry}
      handle={handle}
      postWords={postButtonWords(account)}
      drafts={drafts}
      loading={detailLoading}
      working={working}
      redditPaused={redditPaused}
      disabledReason={postingBlockedReason(account, detail)}
      postingState={account?.posting ?? null}
      voiceName={account?.voice?.name ?? null}
      accountPicker={accountPicker}
      // Only the narrow layout, where the post covers the list. Clears the
      // chosen post and nothing else, so the keyword and the tab stay put.
      onBack={desktop || !selectedFind ? undefined : () => setSelectedFind(null)}
      onRead={async (findId: string) => {
        try {
          await readThread(findId)
          await afterQueueing()
          // The read is queued, so the replies say they are coming.
          await refreshDetail(findId)
        } catch (error) {
          showErrorToast(getRedditErrorMessage(error))
        }
      }}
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
      onSkip={async (findId: string) => {
        try {
          // Closed before the request, not after: the post is leaving this tab
          // either way, and waiting would leave it on screen for a moment
          // after it had gone from the list.
          setSelectedFind(null)
          await setFindsStatus([findId], "skipped")
          await refreshFinds(selectedKeyword)
          await refreshKeywords()
        } catch (error) {
          showErrorToast(getRedditErrorMessage(error))
        }
      }}
    />
  )

  /** A window that belongs to one project, asked for while every project's posts show: which project first. */
  const windowProject = search.window === "ideas" || search.window === "threads" ? projectId : null
  const asking = (search.window === "ideas" || search.window === "threads") && !windowProject
  const closeWindow = () => onSearch({ window: undefined })

  /** One project's commenting pause, at the foot of the keywords dropdown, while Filter shows one project. */
  const pause = React.useMemo(
    () =>
      filterProject
        ? {
            networkName: "Reddit",
            paused: filterProject.pausedCommenting.includes("reddit"),
            onToggle: async (paused: boolean) => {
              try {
                await pauseProjectCommenting(filterProject.id, "reddit", paused)
                await onProjectsChanged()
              } catch (error) {
                showErrorToast(getNetworkErrorMessage(error))
              }
            },
          }
        : null,
    [filterProject, onProjectsChanged]
  )

  const windows = (
    <>
      <PickProjectDialog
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
        <KeywordIdeasDialog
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
        <PromoThreadsDialog
          // Keyed by the project, so another project's threads never show.
          key={`threads-${windowProject}`}
          projectId={windowProject}
          open={search.window === "threads"}
          onClose={closeWindow}
          onOpen={(findId) => {
            // The thread opens beside the posts, so Today or Sent gives way
            // to To look at, the list it is on.
            onSearch({ window: undefined, ...(isFindsTab(tab) && view !== "keywords" ? {} : { view: undefined, list: undefined, replies: undefined, comment: undefined }) })
            setSelectedFind(findId)
          }}
        />
      ) : null}
      <JobsWindow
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

  if (view === "keywords") {
    return (
      <ProjectNamesProvider value={!projectId}>
        <CommentingPauseContext.Provider value={pause}>
          <CommentingKeywordsList
            network="Reddit"
            left={left}
            header={{
              tabs: (
                <NetworkTabs
                  tabs={{
                    value: "keywords",
                    onValueChange: (next) => pickTab(next as RedditView | "keywords"),
                    choices: findsTabChoices(findsTabCounts(finds)),
                  }}
                />
              ),
              filter,
            }}
            keywords={keywords.map((row) => ({
              id: row.id,
              title: keywordTitle(row),
              projectId: row.projectId,
              projectName: row.projectName,
              kind: row.term ? "Search words" : "Watch one subreddit's new posts",
              where: keywordScopeText(row),
              found: `${row.postCount} ${plural(row.postCount, "post")}, ${row.newCount} to look at`,
              lastSearch: keywordChipTimeText(row),
              enabled: row.enabled,
              running: runningKeywords.has(row.id),
              failed: row.lastRun?.status === "failed" ? row.lastRun.error || "The last search failed." : null,
              runWords: row.term ? "Search again" : "Read again",
              // Words only: a watch names a subreddit, not your name.
              mark: row.term ? { value: row.mark, choices: REDDIT_MARKS } : null,
              bell: null,
            }))}
            loading={keywordsLoading}
            stalled={jobs ? !jobs.programRunning : false}
            addForm={(close) => (
              <AddKeywordForm
                projects={projectId ? null : projects}
                onAdd={async (input) => {
                  await addKeyword(input)
                  close()
                }}
                onCancel={close}
              />
            )}
            openId={search.open ?? null}
            onOpen={(id) => onSearch({ open: id ?? undefined })}
            actions={{
              onShowPosts: (keyword) => {
                setSelectedFind(null)
                onSearch({ view: undefined, open: undefined, keyword: keyword.id, project: keyword.projectId })
              },
              onRun: async (id) => {
                try {
                  await runKeyword(id)
                  await afterQueueing()
                } catch (error) {
                  showErrorToast(getRedditErrorMessage(error))
                }
              },
              onSwitch: async (id, enabled) => {
                try {
                  await switchKeyword(id, enabled)
                  await refreshKeywords()
                } catch (error) {
                  showErrorToast(getRedditErrorMessage(error))
                }
              },
              onMark: async (id, mark) => {
                try {
                  await markKeyword(id, mark === "you" ? "you" : "")
                  await refreshKeywords()
                } catch (error) {
                  showErrorToast(getRedditErrorMessage(error))
                }
              },
              onBell: async () => undefined,
              onDelete: async (id) => {
                try {
                  await removeKeyword(id)
                  if (search.open === id) onSearch({ open: undefined })
                  if (selectedKeyword === id) setSelectedKeyword(EVERYTHING)
                  await refreshKeywords()
                } catch (error) {
                  showErrorToast(getRedditErrorMessage(error))
                }
              },
              pausedFor: (id) => projects.find((project) => project.id === id)?.pausedCommenting.includes("reddit") ?? false,
              onPauseProject: async (id, paused) => {
                try {
                  await pauseProjectCommenting(id, "reddit", paused)
                  await onProjectsChanged()
                } catch (error) {
                  showErrorToast(getNetworkErrorMessage(error))
                }
              },
            }}
          >
            {windows}
          </CommentingKeywordsList>
        </CommentingPauseContext.Provider>
      </ProjectNamesProvider>
    )
  }

  return (
    <ProjectNamesProvider value={!projectId}>
      <CommentingPauseContext.Provider value={pause}>
        <ProjectColumns
          left={left}
          middle={findsPanel}
          right={answerPanel}
          reopenInHeader
          // Below 1280px the post takes the screen once one is open, and only on
          // a tab of posts: Today and Sent have nothing open beside them.
          rightOpen={Boolean(selectedFind) && isFindsTab(tab)}
          rightId={selectedFind}
          onCloseRight={() => setSelectedFind(null)}
          rightLabel="Show the post and your comment"
        >
          {windows}
        </ProjectColumns>
      </CommentingPauseContext.Provider>
    </ProjectNamesProvider>
  )
}
