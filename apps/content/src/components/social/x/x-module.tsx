import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import { ProjectMenuButton } from "@/components/content-app/project-top"
import { CommentingFilter } from "@/components/content-app/commenting-filter"
import { PickProjectDialog } from "@/components/content-app/pick-project-dialog"
import { ProjectNamesProvider } from "@/components/social/project-names"
import { useKeptState } from "@/lib/hooks/use-kept-state"
import { readEveryProject, type ScopeProject } from "@/lib/content-app/every-project"
import { ListHeader } from "@/components/content-app/list-header"
import { HeaderActionsProvider } from "@/components/social/header-actions"
import { NetworkTabs } from "@/components/content-app/network-panes"
import { PanelReopenButton } from "@/components/shared/three-panels"
import { Link } from "@tanstack/react-router"
import { AlertTriangleIcon, MoonIcon, PauseIcon } from "lucide-react"

import { usePromoGuest } from "@/components/social/guest/guest-mode"
import { ProjectColumns } from "@/components/social/projects/project-columns"
import { JobsWindow } from "@/components/social/reddit/jobs-window"
import { ProjectHeaderLead } from "@/components/social/projects/project-header-lead"
import {
  changeXHidden,
  getXErrorMessage,
  loadXCommunities,
  loadXFindDetail,
  loadXFinds,
  loadXModule,
  loadXPosts,
  loadXReplies,
  loadXToday,
  setXStatus,
  type XCommunityView,
  type XFindDetail,
  type XFindView,
  type XMentionView,
  type XModuleView,
  type XPostsTab,
  type XReplyView,
  type XToday,
} from "@/lib/api/social/x"
import { getProjectErrorMessage, putAccountInProject, takeAccountOutOfProject } from "@/lib/api/social/projects"
import { useWideScreen } from "@/lib/layout/wide-screen"
import type { Side } from "@/lib/social/sides"
import { X_COMMENT_VIEWS, X_POST_VIEWS, X_VIEW_WORDS, type XView } from "@/lib/social/x/options"
import { showErrorToast } from "@/lib/toast/error-toast"

import { XAccountPicker } from "./x-account-picker"
import { XCommunitiesList, XCommunityPanel } from "./x-communities"
import { XFindPanel } from "./x-find-panel"
import { XFinds } from "./x-finds"
import { XIdeasDialog, XKeywords } from "./x-keywords"
import { XPostPanel, XPostsList } from "./x-posts"
import { PromoteAccountsPanel } from "@/components/social/promote-accounts-panel"
import { lastPostByAccount, promoteAccountLines } from "@/lib/social/promote-accounts"
import { XMentionPanel, XMentionsList, XRepliesList, XReplyPanel } from "./x-replies"
import { XTodayList } from "./x-today"

/** How often to ask what the queue is doing, while it is doing something. */
const POLL_MS = 2_000

/** How often to look whether the browser program has started, while jobs wait for it. */
const IDLE_POLL_MS = 10_000

/** How long the search box waits after the last key before asking. */
const SEARCH_WAIT_MS = 300

/**
 * What the X module keeps in the address: its tab (`?tab=`, none is the
 * side's first tab), the record open in the right column (`?open=<id>`), the
 * Sent tab's Failed list (`?list=failed`), the Jobs window, and on the
 * Commenting the picked keyword (`?keyword=<id>`).
 */
export type XSearch = {
  tab?: XView
  open?: string
  list?: "failed"
  /** Jobs, or from the Commenting block's ⋮ on the Projects dashboard, Ideas. */
  window?: "jobs" | "ideas"
  keyword?: string
}

type FindTab = "new" | "replied" | "skipped"

function isFindTab(tab: XView): tab is FindTab {
  return tab === "new" || tab === "replied" || tab === "skipped"
}

/**
 * X as a module (`workspace/tasks/X/01-x-features.md`): what fills the middle
 * and right columns when X is picked in a left column. Built as Medium's
 * module is. It draws one of two sides
 * (`workspace/tasks/Projects/commenting-dashboard.md`):
 *
 * - **posts**, on a project's dashboard: Posts, the accounts' own posts,
 *   threads, quotes and lists (parts 29 to 36); Replies, the posts naming the
 *   accounts, which is where people answer them (part 39); and Communities
 *   (part 35).
 * - **commenting**, on X's lists in the Commenting block: the keyword row (parts 9 to
 *   16), the notices about the search accounts that do all of X's reading
 *   (parts 3 to 5), then To look at, Replied and Skipped, the posts the
 *   keywords found; Today (part 20); and Sent, what went out and what failed
 *   (parts 37, 38 and 40). With no post picked, the first one opens.
 *
 * A link from one side to a tab of the other goes through `onSearch`, which
 * switches to the other row. The right column is whatever is
 * open.
 *
 * Every reply, quote, post, edit and delete is a job a person pressed for,
 * run once in the account's own browser or on its phone. A guest sent from
 * Project does not work X.
 */
export function XModule({
  side,
  projectId,
  projects,
  onProject,
  onKeywords,
  left,
  dialogs,
  search,
  onSearch,
  onProjectChanged,
}: {
  side: Side
  /**
   * The one project shown: always on Posts, on a project's page; on X's
   * lists from the Commenting block the project Filter names, or null for every project's
   * (`workspace/docs/commenting.md`).
   */
  projectId: string | null
  /** The projects whose lists are read when `projectId` is null: every project using X. */
  projects: ScopeProject[]
  /** Filter's Project row, on X's lists from the Commenting block; absent on a project's page. */
  onProject?: (projectId: string | null) => void
  /** The Keywords tab of X's lists from the Commenting block; absent on a project's page. */
  onKeywords?: () => void
  left: React.ReactNode
  dialogs: React.ReactNode
  search: XSearch
  onSearch: (patch: XSearch) => void
  /** Reads the project again, so the left column's X count follows. */
  onProjectChanged: () => Promise<void>
}) {
  const desktop = useWideScreen()
  const guest = usePromoGuest()
  const views: readonly XView[] = side === "commenting" ? X_COMMENT_VIEWS : X_POST_VIEWS
  const firstTab = views[0]
  const tab: XView = search.tab && views.includes(search.tab) ? search.tab : firstTab
  // Commenting leaves To look at out of the address. Your posts always name
  // their tab, so an old address with an open record and no tab can only be
  // a post found by search, and the project's page sends it to Commenting.
  const dropTab = (item: string) => side === "commenting" && item === firstTab
  const open = search.open ?? null
  const repliesList = search.list === "failed" ? "failed" : "sent"

  const navigate = useNavigate()
  /** The projects whose lists show: the one named, or every project using X. */
  const scope = React.useMemo(
    () => (projectId ? [projects.find((project) => project.id === projectId) ?? { id: projectId, name: "" }] : projects),
    [projectId, projects]
  )
  const scopeKey = scope.map((project) => project.id).join(",")
  /** Each project's X: its accounts, keywords, counts and spend, read side by side. */
  // Kept for this tab, keyed by the projects shown, so coming back draws the last read at once and reads again behind it.
  const [projectViews, setProjectViews] = useKeptState<Record<string, XModuleView>>(`x-views:${scopeKey}`, {})
  const [viewError, setViewError] = React.useState<string | null>(null)
  const keywordId = search.keyword ?? null
  const [accountId, setAccountId] = React.useState<string | null>(null)
  const [typed, setTyped] = React.useState("")
  const [words, setWords] = React.useState("")
  const [list, setList] = useKeptState<{
    /** Which tab, keyword, search and list these rows are for. Another key means they are on their way. */
    key: string
    error: string | null
    finds: XFindView[]
    replies: XReplyView[]
    mentions: XMentionView[]
    posts: XPostsTab | null
    communities: XCommunityView[]
    today: XToday | null
  }>(`x-list:${scopeKey}`, { key: "", error: null, finds: [], replies: [], mentions: [], posts: null, communities: [], today: null })
  const [detail, setDetail] = React.useState<{ id: string; find: XFindDetail | null }>({ id: "", find: null })

  // The search box asks once the typing stops.
  React.useEffect(() => {
    const timer = setTimeout(() => setWords(typed.trim()), SEARCH_WAIT_MS)
    return () => clearTimeout(timer)
  }, [typed])

  const listKey = `${tab}|${keywordId ?? ""}|${words}|${repliesList}`

  const refreshView = React.useCallback(
    (): Promise<void> =>
      guest
        ? Promise.resolve()
        : Promise.all(scope.map(async (project) => [project.id, await loadXModule(project.id)] as const)).then(
            (next) => {
              setProjectViews(Object.fromEntries(next))
              setViewError(null)
            },
            (failure: unknown) => setViewError(getXErrorMessage(failure))
          ),
    // `scopeKey` stands for the projects read.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [guest, scopeKey]
  )

  /** Every project's keywords, each naming its project while every project shows, for the dropdown and Filter. */
  const keywordOwners = React.useMemo(() => {
    const owners = new Map<string, ScopeProject>()
    for (const project of scope) for (const keyword of projectViews[project.id]?.keywords ?? []) owners.set(keyword.id, project)
    return owners
  }, [scope, projectViews])

  // The newest list asked for. A slower answer to an older ask is dropped, so
  // typing "a" then "ab" never ends on the "a" posts.
  const latestList = React.useRef("")
  const refreshList = React.useCallback(async () => {
    if (guest) return
    const key = listKey
    latestList.current = key
    const keep = <T,>(patch: T) => {
      if (latestList.current === key) setList((current) => ({ ...current, ...patch, key }))
    }
    // A keyword is one project's, so only its project is read; otherwise each project in scope, side by side.
    const owner = keywordId ? keywordOwners.get(keywordId) : undefined
    const reading = owner ? [owner] : scope
    // Posts, Replies and Communities are your own, on one project's page.
    const own = scope[0]?.id
    try {
      if (isFindTab(tab)) {
        const finds = await readEveryProject(reading, (each) => loadXFinds({ projectId: each, keywordId, tab, search: words || undefined }))
        keep({ error: null, finds: finds.sort((a, b) => b.rank - a.rank) })
      } else if (tab === "today") {
        const days = await Promise.all(reading.map(async (each) => ({ each, today: await loadXToday(each.id) })))
        keep({
          error: null,
          today: {
            strong: days.flatMap(({ each, today }) => today.strong.map((row) => ({ ...row, projectId: each.id, projectName: each.name }))).sort((a, b) => b.rank - a.rank),
            toAnswer: days.flatMap(({ each, today }) => today.toAnswer.map((row) => ({ ...row, projectId: each.id, projectName: each.name }))),
          },
        })
      } else if (tab === "replies") {
        const replies = await readEveryProject(reading, async (each) => (await loadXReplies(each, repliesList)).replies)
        keep({ error: null, replies: replies.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()) })
      } else if (!own) {
        keep({ error: null })
      } else if (tab === "mentions") {
        const { mentions } = await loadXReplies(own, "sent")
        keep({ error: null, mentions })
      } else if (tab === "posts") {
        keep({ error: null, posts: await loadXPosts(own) })
      } else {
        keep({ error: null, communities: await loadXCommunities(own) })
      }
    } catch (failure) {
      keep({ error: getXErrorMessage(failure) })
    }
  }, [guest, keywordId, keywordOwners, listKey, repliesList, scope, tab, words])

  // With no post picked, the first one in the list opens, so the right column
  // is never empty (part 14). Worked out here rather than written to the
  // address, so a narrow screen stays on the list nobody pressed.
  const firstFind = isFindTab(tab) && list.key === listKey ? (list.finds[0]?.id ?? null) : null
  const findOpen = isFindTab(tab) ? (open ?? firstFind) : tab === "today" ? open : null
  // The post whose read last failed, so the poll says so once, not every two seconds.
  const failedDetail = React.useRef<string | null>(null)
  const refreshDetail = React.useCallback(
    (): Promise<void> =>
      !findOpen || guest
        ? Promise.resolve()
        : loadXFindDetail(findOpen).then(
            (find) => {
              failedDetail.current = null
              setDetail({ id: findOpen, find })
            },
            (failure: unknown) => {
              setDetail({ id: findOpen, find: null })
              if (failedDetail.current !== findOpen) showErrorToast(getXErrorMessage(failure))
              failedDetail.current = findOpen
            }
          ),
    [guest, findOpen]
  )

  React.useEffect(() => {
    void refreshView()
  }, [refreshView])
  React.useEffect(() => {
    void refreshList()
  }, [refreshList])
  React.useEffect(() => {
    void refreshDetail()
  }, [refreshDetail])

  const refreshAll = React.useCallback(async () => {
    await Promise.all([refreshView(), refreshList(), refreshDetail(), onProjectChanged()])
  }, [onProjectChanged, refreshDetail, refreshList, refreshView])

  // A browser takes seconds to minutes and finishes without telling anybody,
  // so the module asks while the queue has something in it. With the browser
  // program stopped nothing can change, so it only looks every ten seconds
  // whether the program has started, and goes back to every two once it has.
  /**
   * The open row's project, whose accounts, voice and spend the right column
   * works with; Filter's project, or the first, while nothing is open.
   */
  const rowProject =
    list.finds.find((row) => row.id === findOpen)?.projectId ??
    list.today?.strong.find((row) => row.id === findOpen)?.projectId ??
    list.replies.find((row) => row.id === open)?.projectId
  const openProject = rowProject ?? projectId ?? scope[0]?.id ?? null
  const view = openProject ? (projectViews[openProject] ?? null) : null
  /** Any project's view: the queue and the search accounts are every project's alike. */
  const anyView = Object.values(projectViews)[0] ?? null
  /** Your own posts, replies and communities: the one project on its page. */
  const ownProject = scope[0]?.id ?? ""
  const working = anyView ? anyView.jobs.queued + anyView.jobs.running > 0 : false
  const programRunning = anyView?.jobs.programRunning ?? false
  React.useEffect(() => {
    if (!working) return
    const timer = programRunning
      ? setInterval(() => void Promise.all([refreshView(), refreshList(), refreshDetail()]), POLL_MS)
      : setInterval(() => void refreshView(), IDLE_POLL_MS)
    return () => clearInterval(timer)
  }, [programRunning, refreshDetail, refreshList, refreshView, working])

  // The account picked counts only among the open post's project's accounts, so one picked on one
  // project's post is never used on another's; the server refuses it as well.
  const account = view?.accounts.find((row) => row.id === accountId) ?? null
  // Every project's figures added up for the list dropdown.
  const scopeViews = scope.flatMap((project) => (projectViews[project.id] ? [projectViews[project.id]] : []))
  const counts = scopeViews.length
    ? {
        toLook: scopeViews.reduce((sum, each) => sum + each.counts.toLook, 0),
        replied: scopeViews.reduce((sum, each) => sum + each.counts.replied, 0),
        skipped: scopeViews.reduce((sum, each) => sum + each.counts.skipped, 0),
        failed: scopeViews.reduce((sum, each) => sum + each.counts.failed, 0),
        toAnswer: scopeViews.reduce((sum, each) => sum + each.counts.toAnswer, 0),
      }
    : undefined
  /** The keywords dropdown's view: Filter's project's, or every project's keywords, each naming its project. */
  const keywordsView: XModuleView | null =
    projectId || !anyView
      ? (projectId ? (projectViews[projectId] ?? null) : null)
      : {
          ...anyView,
          keywords: scope.flatMap((project) =>
            (projectViews[project.id]?.keywords ?? []).map((keyword) => ({ ...keyword, label: `${keyword.label} · ${project.name}` }))
          ),
          counts: { ...anyView.counts, toLook: counts?.toLook ?? 0 },
        }

  function openRecord(id: string | null, nextTab: XView = tab) {
    onSearch({ tab: dropTab(nextTab) ? undefined : nextTab, open: id ?? undefined })
  }

  async function skip(findIds: string[]) {
    try {
      if (findIds.includes(open ?? "")) openRecord(null)
      const answer = await setXStatus(findIds, "skipped")
      await refreshAll()
      if (answer.skipped.length) showErrorToast(`${answer.completed.length} skipped. ${answer.skipped.length} were left alone because they have been replied to.`)
    } catch (failure) {
      showErrorToast(getXErrorMessage(failure))
    }
  }

  const accountPicker = view ? (
    <XAccountPicker
      accounts={view.accounts}
      freeAccounts={view.freeAccounts}
      selectedId={account?.id ?? null}
      label="Comment as"
      onSelect={setAccountId}
      onAdd={async (added) => {
        if (!openProject) return
        try {
          await putAccountInProject(openProject, added)
          await refreshView()
        } catch (failure) {
          showErrorToast(getProjectErrorMessage(failure))
        }
      }}
      onRemove={async (removed) => {
        try {
          await takeAccountOutOfProject(removed)
          if (removed === accountId) setAccountId(null)
          await refreshView()
        } catch (failure) {
          showErrorToast(getProjectErrorMessage(failure))
        }
      }}
    />
  ) : null

  // The tabs, drawn after the arrow back: in the one Commenting header on
  // Commenting, and in a header of their own on Posts, as Reddit's are.
  const [actionsSlot, setActionsSlot] = React.useState<HTMLSpanElement | null>(null)
  const headerActions = React.useMemo(() => ({ element: actionsSlot }), [actionsSlot])
  // The lists this side has, with their counts, for the tabs and the narrow dropdown alike.
  const tabChoices = views.map((item) => {
    const count =
      item === "new"
      ? counts?.toLook
      : item === "replied"
        ? counts?.replied
        : item === "skipped"
          ? counts?.skipped
          : item === "replies"
            ? counts?.failed
              ? counts.failed
              : counts?.toAnswer
            : null
    return { value: item, label: X_VIEW_WORDS[item], count: count || undefined }
  })
  const pickTab = (next: string) => {
    if (next === "keywords") return onKeywords?.()
    const item = next as typeof tab
    onSearch({ tab: dropTab(item) ? undefined : item, open: undefined, list: undefined })
  }
  // The tabs from 768px wide, and below that one dropdown naming the list,
  // as Reddit's (`finds-panel.tsx`).
  const listTabs = { value: tab, onValueChange: pickTab, choices: onKeywords ? [...tabChoices, { value: "keywords", label: "Keywords", count: undefined }] : tabChoices }
  // The shell's dropdown of which list shows, as every network's on a project's page (`NetworkTabs`).
  const tabList = <NetworkTabs tabs={listTabs} />
  // Posts' one header, as Reddit's Posts has it: the arrow back and the tabs,
  // then the list's own buttons (Post ideas, New post) at its right end,
  // drawn there by the list through `HeaderActions`.
  const headerStart = (
    <>
      <PanelReopenButton side="left" label="Show the Projects page" />
      <ProjectHeaderLead />
      {tabList}
    </>
  )
  const tabs = (
    <ListHeader
      tabs={headerStart}
      end={<><ProjectMenuButton /><PanelReopenButton side="right" label="Show the open post" /></>}
      search={null}
      massSelect={null}
      menuLabel="More"
      view={<span ref={setActionsSlot} className="contents" />}
    />
  )


  // The projects X is paused on, named, and several folded into one line (Part 30).
  const pausedProjects = scope.filter((project) => projectViews[project.id]?.paused)
  const notices = anyView ? (
    <>
      {pausedProjects.length ? (
        <p className="flex shrink-0 items-start gap-2 border-b px-3 py-2 text-sm">
          <PauseIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {pausedProjects.length === 1
            ? `X is paused on ${pausedProjects[0].name}. Nothing is sent or warmed up there until it is resumed in its ⋮, under Networks.`
            : `X is paused on ${pausedProjects.length} projects: ${pausedProjects.map((project) => project.name).join(", ")}. Nothing is sent or warmed up there until it is resumed in each one's ⋮.`}
        </p>
      ) : null}
      {!anyView.searchers.length ? (
        // A setting not made yet, said as a notice like the paused one above, not in red as an error
        // (polish batch 5, 28 Nov 2026).
        <p className="flex shrink-0 items-start gap-2 border-b px-3 py-2 text-sm">
          <AlertTriangleIcon className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
          <span>
            There is no X search account, so nothing on X is read. Add one under X in{" "}
            <Link to="/admin/settings/$tab" params={{ tab: "behaviour" }} className="font-medium underline underline-offset-2">
              Settings → Behaviour
            </Link>
            .
          </span>
        </p>
      ) : (
        <>
          {anyView.searchers
            .filter((searcher) => searcher.stoppedReason)
            .map((searcher) => (
              <p key={searcher.id} className="flex shrink-0 items-start gap-2 border-b px-3 py-2 text-sm">
                <MoonIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <span>
                  The search account {searcher.handle ? `@${searcher.handle}` : searcher.profileName} rests today. {searcher.stoppedReason}
                </span>
              </p>
            ))}
          <p className="shrink-0 border-b px-3 py-1.5 text-xs text-muted-foreground">
            {anyView.searchers
              .map((searcher) => `${searcher.handle ? `@${searcher.handle}` : searcher.profileName}: ${searcher.viewsToday} of ${searcher.viewsPerDay} views today`)
              .join(" · ")}
          </p>
        </>
      )}
    </>
  ) : null

  // Rows for another tab, keyword or search are on their way, not these.
  const listLoading = list.key !== listKey
  // A phone's way back from a post picked by a press; one that opened by
  // itself has nothing to close, so its column name is the way back.
  const back = desktop || !open ? undefined : () => openRecord(null)

  let middleBody: React.ReactNode
  let right: React.ReactNode
  if (isFindTab(tab)) {
    middleBody = (
      <XFinds
        tab={tab}
        finds={list.key.startsWith(`${tab}|`) ? list.finds : []}
        loading={listLoading}
        error={list.error}
        selectedId={findOpen}
        everything={keywordId === null}
        hasKeywords={Boolean(view?.keywords.length)}
        hasSearcher={view ? view.searchers.length > 0 : true}
        searched={Boolean(words)}
        onSelect={(id) => openRecord(id)}
        onSkip={skip}
        onHide={async (findId) => {
          try {
            await changeXHidden({ change: "hide", findId })
            if (findId === open) openRecord(null)
            await refreshAll()
          } catch (failure) {
            showErrorToast(getXErrorMessage(failure))
          }
        }}
        onRetry={() => void refreshList()}
      />
    )
  } else if (tab === "today") {
    middleBody = (
      <XTodayList
        today={list.today}
        loading={listLoading}
        error={list.error}
        onOpenPost={(findId) => openRecord(findId, "new")}
        onOpenAnswer={(under, answerProject) => {
          if ("replyId" in under) return onSearch({ tab: "replies", open: under.replyId, list: undefined })
          // Your own posts and the replies naming you are the project's Posts, on its page.
          const own = { tab: "postRowId" in under ? ("posts" as const) : ("mentions" as const), open: "postRowId" in under ? under.postRowId : under.mentionId }
          if (side === "posts") return onSearch({ ...own, list: undefined })
          const onProjectPage = answerProject ?? openProject
          if (onProjectPage) void navigate({ to: "/admin/projects/$projectId", params: { projectId: onProjectPage }, search: { network: "x", ...own } })
        }}
        onRetry={() => void refreshList()}
      />
    )
  } else if (tab === "replies") {
    middleBody = (
      <XRepliesList
        list={repliesList}
        rows={listLoading ? [] : list.replies}
        loading={listLoading}
        error={list.error}
        selectedId={open}
        onList={(next) => onSearch({ list: next === "failed" ? "failed" : undefined, open: undefined })}
        onSelect={(id) => openRecord(id)}
        onRetry={() => void refreshList()}
        onChanged={refreshAll}
      />
    )
    const row = list.replies.find((item) => item.id === open) ?? null
    right = <XReplyPanel key={row?.id ?? "none"} projectId={row?.projectId ?? openProject ?? ""} row={row} onBack={back} onClose={() => openRecord(null)} onChanged={refreshAll} />
  } else if (tab === "mentions") {
    middleBody = (
      <XMentionsList
        mentions={listLoading ? [] : list.mentions}
        loading={listLoading}
        error={list.error}
        selectedId={open}
        onSelect={(id) => openRecord(id)}
        onRetry={() => void refreshList()}
      />
    )
    const mention = list.mentions.find((item) => item.id === open) ?? null
    right = mention ? (
      <XMentionPanel key={mention.id} projectId={ownProject} mention={mention} onBack={back} onChanged={refreshAll} />
    ) : (
      <p className="p-4 text-sm text-muted-foreground">Click a reply to read it and answer it here.</p>
    )
  } else if (tab === "posts") {
    middleBody = (
      <XPostsList
        projectId={ownProject}
        accounts={view?.accounts ?? []}
        data={list.posts}
        loading={listLoading}
        error={list.error}
        selectedId={open}
        onSelect={(id) => openRecord(id)}
        onOpenQuote={(quote) => onSearch({ tab: "replies", open: quote.id, list: quote.status === "failed" ? "failed" : undefined })}
        onRetry={() => void refreshList()}
        onChanged={refreshAll}
      />
    )
    const post = list.posts?.posts.find((item) => item.id === open) ?? null
    // No post open: the project's X accounts, New post being the header's + and its popover (Tyler, 2 Dec 2026).
    right = post ? (
      <XPostPanel
        projectId={ownProject}
        post={post}
        accounts={view?.accounts ?? []}
        communities={view?.communities ?? []}
        sources={list.posts?.sources ?? []}
        onBack={back}
        onClose={() => openRecord(null)}
        onChanged={refreshAll}
      />
    ) : (
      <PromoteAccountsPanel
        network="x"
        accounts={view ? promoteAccountLines("x", view.accounts, lastPostByAccount(list.posts?.posts ?? [])) : null}
      />
    )
  } else {
    middleBody = (
      <XCommunitiesList
        projectId={ownProject}
        rows={list.communities}
        loading={listLoading}
        error={list.error}
        selectedId={open}
        onSelect={(id) => openRecord(id)}
        onRetry={() => void refreshList()}
        onChanged={refreshAll}
      />
    )
    const community = list.communities.find((item) => item.id === open) ?? null
    right = <XCommunityPanel key={community?.id ?? "none"} community={community} onBack={back} onClose={() => openRecord(null)} onChanged={refreshAll} />
  }
  if (isFindTab(tab) || tab === "today") {
    right = (
      <XFindPanel
        key={findOpen ?? "none"}
        projectId={openProject ?? ""}
        find={detail.id === findOpen ? detail.find : null}
        loading={findOpen !== null && detail.id !== findOpen}
        account={account}
        accountPicker={accountPicker}
        onBack={back}
        onSkip={async (findId) => {
          await skip([findId])
        }}
        onChanged={refreshAll}
      />
    )
  }

  const middle = guest ? (
    <p className="p-4 text-sm text-muted-foreground">X is worked by the project&apos;s owner. Open Reddit, Instagram or TikTok in the left column.</p>
  ) : side === "posts" ? (
    <HeaderActionsProvider value={headerActions}>
      {tabs}
      {viewError ? <p className="border-b px-3 py-2 text-sm text-destructive">{viewError}</p> : null}
      {view?.paused ? (
        <p className="flex shrink-0 items-start gap-2 border-b px-3 py-2 text-sm">
          <PauseIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          X is paused on this project. Nothing is sent or warmed up until it is resumed in the left column.
        </p>
      ) : null}
      <div className="flex min-h-0 flex-1 flex-col">{middleBody}</div>
    </HeaderActionsProvider>
  ) : (
    <>
      <XKeywords
        view={keywordsView}
        failed={Boolean(viewError)}
        projectId={projectId}
        projects={scope}
        filter={
          onProject ? (
            <CommentingFilter
              network="x"
              projects={projects}
              project={projectId ?? undefined}
              keywords={[...keywordOwners].map(([id, owner]) => ({
                id,
                label: projectViews[owner.id]?.keywords.find((keyword) => keyword.id === id)?.label ?? "",
                projectName: owner.name,
              }))}
              keyword={keywordId ?? undefined}
              onChange={(patch) => {
                if ("project" in patch && patch.project !== (projectId ?? undefined)) onProject(patch.project ?? null)
                else onSearch({ keyword: patch.keyword, open: undefined })
              }}
            />
          ) : null
        }
        selectedId={keywordId}
        search={isFindTab(tab) ? { value: typed, onChange: setTyped } : null}
        tabs={tabList}
        onSelect={(next) => {
          onSearch({ keyword: next ?? undefined, open: undefined, ...(isFindTab(tab) ? {} : { tab: undefined, list: undefined }) })
        }}
        onChanged={refreshAll}
        onOpenJobs={() => onSearch({ window: "jobs" })}
      />
      {viewError ? <p className="border-b px-3 py-2 text-sm text-destructive">{viewError}</p> : null}
      {notices}
      <div className="flex min-h-0 flex-1 flex-col">{middleBody}</div>
    </>
  )

  return (
    <ProjectNamesProvider value={side === "commenting" && !projectId}>
      <ProjectColumns
        left={left}
        middle={middle}
        right={guest ? <p className="p-4 text-sm text-muted-foreground">Nothing to show here.</p> : right}
        rightOpen={Boolean(open)}
        rightId={open}
        onCloseRight={() => openRecord(null)}
        rightLabel="Show the right column"
      >
        {dialogs}
        {side === "commenting" ? (
          <>
            <JobsWindow
              open={search.window === "jobs" && !guest}
              onClose={() => {
                onSearch({ window: undefined })
                void refreshAll()
              }}
            />
            {/* Ideas, from the Commenting block's ⋮: one project's, so which project first while every project shows. */}
            <PickProjectDialog
              open={search.window === "ideas" && !projectId}
              title="Search word and account ideas"
              description="Ideas are written from one project's description. Which project are they for?"
              projects={projects}
              onPick={(picked) => onProject?.(picked)}
              onClose={() => onSearch({ window: undefined })}
            />
            {search.window === "ideas" && projectId ? (
              <XIdeasDialog
                projectId={projectId}
                keywords={(projectViews[projectId]?.keywords ?? []).map((keyword) => keyword.label)}
                onClose={() => onSearch({ window: undefined })}
                onChanged={refreshAll}
              />
            ) : null}
          </>
        ) : null}
      </ProjectColumns>
    </ProjectNamesProvider>
  )
}
