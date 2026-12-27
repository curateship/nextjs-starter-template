import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import { ProjectMenuButton } from "@/components/content-app/project-top"
import { CommentingFilter } from "@/components/content-app/commenting-filter"
import { PickProjectDialog } from "@/components/content-app/pick-project-dialog"
import { ProjectNamesProvider } from "@/components/social/project-names"
import { Button } from "@/components/ui/button"
import { useKeptState } from "@/lib/hooks/use-kept-state"
import { readEveryProject, type ScopeProject } from "@/lib/content-app/every-project"
import { ListHeader } from "@/components/content-app/list-header"
import { HeaderActionsProvider } from "@/components/social/header-actions"
import { NetworkTabs } from "@/components/content-app/network-panes"
import { PanelReopenButton } from "@/components/shared/three-panels"
import { Link } from "@tanstack/react-router"
import { AlertTriangleIcon, MailIcon, MoonIcon, PauseIcon, UsersIcon } from "lucide-react"

import { usePromoGuest } from "@/components/social/guest/guest-mode"
import { ProjectColumns } from "@/components/social/projects/project-columns"
import { JobsWindow } from "@/components/social/reddit/jobs-window"
import { ProjectHeaderLead } from "@/components/social/projects/project-header-lead"
import {
  changeLinkedinHidden,
  getLinkedinErrorMessage,
  loadLinkedinComments,
  loadLinkedinFindDetail,
  loadLinkedinFinds,
  loadLinkedinModule,
  loadLinkedinPeople,
  loadLinkedinPosts,
  loadLinkedinToday,
  setLinkedinStatus,
  type LinkedinCommentView,
  type LinkedinFindDetail,
  type LinkedinFindView,
  type LinkedinModuleView,
  type LinkedinPeople,
  type LinkedinPostsTab,
  type LinkedinToday,
} from "@/lib/api/social/linkedin"
import { getProjectErrorMessage, putAccountInProject, takeAccountOutOfProject } from "@/lib/api/social/projects"
import { useWideScreen } from "@/lib/layout/wide-screen"
import { LINKEDIN_COMMENT_VIEWS, LINKEDIN_POST_VIEWS, LINKEDIN_VIEW_WORDS, type LinkedinView } from "@/lib/social/linkedin/options"
import type { Side } from "@/lib/social/sides"
import { showErrorToast } from "@/lib/toast/error-toast"

import { XPanelFrame } from "../x/x-panel-frame"
import { LinkedinAccountPicker, type LinkedinSpeaker } from "./linkedin-account-picker"
import { LinkedinCommentPanel, LinkedinCommentsList } from "./linkedin-comments"
import { LinkedinFindPanel } from "./linkedin-find-panel"
import { LinkedinFinds } from "./linkedin-finds"
import { LinkedinIdeasDialog, LinkedinKeywords } from "./linkedin-keywords"
import { LinkedinPeopleTab } from "./linkedin-people"
import { LinkedinPostPanel, LinkedinPostsList } from "./linkedin-posts"
import { PromoteAccountsPanel } from "@/components/social/promote-accounts-panel"
import { lastPostByAccount, promoteAccountLines } from "@/lib/social/promote-accounts"
import { LinkedinTodayList } from "./linkedin-today"
import { linkedinAccountName } from "./linkedin-words"

/** How often to ask what the queue is doing, while it is doing something. */
const POLL_MS = 2_000

/** How often to look whether the browser program has started, while jobs wait for it. */
const IDLE_POLL_MS = 10_000

/** How long the search box waits after the last key before asking. */
const SEARCH_WAIT_MS = 300

/**
 * What the LinkedIn module keeps in the address: its tab (`?tab=`, none is
 * the side's first tab), the record open in the right column (`?open=<id>`),
 * the Sent tab's Failed list (`?list=failed`), the Jobs window, and on the
 * Commenting the picked keyword (`?keyword=<id>`).
 */
export type LinkedinSearch = {
  tab?: LinkedinView
  open?: string
  list?: "failed"
  /** Jobs, or from the Commenting block's ⋮ on the Projects dashboard, Ideas. */
  window?: "jobs" | "ideas"
  keyword?: string
}

type FindTab = "new" | "commented" | "skipped"

function isFindTab(tab: LinkedinView): tab is FindTab {
  return tab === "new" || tab === "commented" || tab === "skipped"
}

/**
 * LinkedIn as a module (`workspace/tasks/LinkedIn/01-linkedin-features.md`):
 * what fills the middle and right columns when LinkedIn is picked in a left
 * column. Built as X's module is. It draws one of two sides
 * (`workspace/tasks/Projects/commenting-dashboard.md`):
 *
 * - **posts**, on a project's dashboard: Posts, the accounts' own posts,
 *   reposts and newsletter issues (parts 28 to 38).
 * - **commenting**, on LinkedIn's lists in the Commenting block: the keyword row (parts 10 to
 *   17), the notices about the search accounts that do LinkedIn's reading
 *   (part 3) and the accounts LinkedIn is asking for a code (part 4), then
 *   To look at, Replied (`commented`) and Skipped, the posts the keywords and
 *   feeds found; Today (part 21); Sent (`comments`), what went out and what
 *   failed (parts 43 to 45); and People, connection requests and profile
 *   viewers (parts 39 to 41), since Connect is pressed on a sent comment.
 *   With no post picked, the first one opens.
 *
 * The right column is whatever is open.
 *
 * Every comment, post, edit, delete, connection and accept is a job a person
 * pressed for, run once in the account's own browser or on its phone, in its
 * workday. A guest sent from Project does not work LinkedIn.
 */
export function LinkedinModule({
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
   * The one project shown: always on Posts, on a project's page; on the
   * LinkedIn lists from the Commenting block, the project Filter names, or null for every
   * project's (`workspace/docs/commenting.md`).
   */
  projectId: string | null
  /** The projects whose lists are read when `projectId` is null: every project using LinkedIn. */
  projects: ScopeProject[]
  /** Filter's Project row, on LinkedIn's lists from the Commenting block; absent on a project's page. */
  onProject?: (projectId: string | null) => void
  /** The Keywords tab of LinkedIn's lists from the Commenting block; absent on a project's page. */
  onKeywords?: () => void
  left: React.ReactNode
  dialogs: React.ReactNode
  search: LinkedinSearch
  onSearch: (patch: LinkedinSearch) => void
  /** Reads the project again, so the left column's LinkedIn count follows. */
  onProjectChanged: () => Promise<void>
}) {
  const desktop = useWideScreen()
  const guest = usePromoGuest()
  const views: readonly LinkedinView[] = side === "commenting" ? LINKEDIN_COMMENT_VIEWS : LINKEDIN_POST_VIEWS
  const firstTab = views[0]
  const tab: LinkedinView = search.tab && views.includes(search.tab) ? search.tab : firstTab
  // Commenting leaves To look at out of the address. Your posts always name
  // their tab, so an old address with an open record and no tab can only be
  // a post found by search, and the project's page sends it to Commenting.
  const dropTab = (item: string) => side === "commenting" && item === firstTab
  const open = search.open ?? null
  const commentsList = search.list === "failed" ? "failed" : "sent"

  const navigate = useNavigate()
  /** The projects whose lists show: the one named, or every project using LinkedIn. */
  const scope = React.useMemo(
    () => (projectId ? [projects.find((project) => project.id === projectId) ?? { id: projectId, name: "" }] : projects),
    [projectId, projects]
  )
  const scopeKey = scope.map((project) => project.id).join(",")
  /** Each project's LinkedIn: its accounts, keywords, counts and spend, read side by side. */
  // Kept for this tab, keyed by the projects shown, so coming back draws the last read at once and reads again behind it.
  const [projectViews, setProjectViews] = useKeptState<Record<string, LinkedinModuleView>>(`linkedin-views:${scopeKey}`, {})
  const [viewError, setViewError] = React.useState<string | null>(null)
  const keywordId = search.keyword ?? null
  const [speaker, setSpeaker] = React.useState<LinkedinSpeaker | null>(null)
  const [typed, setTyped] = React.useState("")
  const [words, setWords] = React.useState("")
  const [list, setList] = useKeptState<{
    /** Which tab, keyword, search and list these rows are for. Another key means they are on their way. */
    key: string
    error: string | null
    finds: LinkedinFindView[]
    comments: LinkedinCommentView[]
    posts: LinkedinPostsTab | null
    people: LinkedinPeople | null
    today: LinkedinToday | null
  }>(`linkedin-list:${scopeKey}`, { key: "", error: null, finds: [], comments: [], posts: null, people: null, today: null })
  const [detail, setDetail] = React.useState<{ key: string; find: LinkedinFindDetail | null }>({ key: "", find: null })

  // The search box asks once the typing stops.
  React.useEffect(() => {
    const timer = setTimeout(() => setWords(typed.trim()), SEARCH_WAIT_MS)
    return () => clearTimeout(timer)
  }, [typed])

  const listKey = `${tab}|${keywordId ?? ""}|${words}|${commentsList}`

  const refreshView = React.useCallback(
    (): Promise<void> =>
      guest
        ? Promise.resolve()
        : Promise.all(scope.map(async (project) => [project.id, await loadLinkedinModule(project.id)] as const)).then(
            (next) => {
              setProjectViews(Object.fromEntries(next))
              setViewError(null)
            },
            (failure: unknown) => setViewError(getLinkedinErrorMessage(failure))
          ),
    // `scopeKey` stands for the projects read.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [guest, scopeKey]
  )

  /** Every project's keywords and the project each belongs to, for the dropdown and Filter. */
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
    // Your own posts are one project's page; People is one project's, picked in Filter.
    const own = projectId ?? (scope.length === 1 ? scope[0].id : null)
    try {
      if (isFindTab(tab)) {
        const finds = await readEveryProject(reading, (each) => loadLinkedinFinds({ projectId: each, keywordId, tab, search: words || undefined }))
        keep({ error: null, finds: finds.sort((a, b) => b.rank - a.rank) })
      } else if (tab === "today") {
        const days = await Promise.all(reading.map(async (each) => ({ each, today: await loadLinkedinToday(each.id) })))
        keep({
          error: null,
          today: {
            strong: days.flatMap(({ each, today }) => today.strong.map((row) => ({ ...row, projectId: each.id, projectName: each.name }))).sort((a, b) => b.rank - a.rank),
            toAnswer: days.flatMap(({ each, today }) => today.toAnswer.map((row) => ({ ...row, projectId: each.id, projectName: each.name }))),
            invites: days.reduce((sum, { today }) => sum + today.invites, 0),
          },
        })
      } else if (tab === "comments") {
        const comments = await readEveryProject(reading, (each) => loadLinkedinComments(each, commentsList))
        keep({ error: null, comments: comments.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()) })
      } else if (!own) {
        keep({ error: null, people: null })
      } else if (tab === "posts") {
        keep({ error: null, posts: await loadLinkedinPosts(own) })
      } else {
        keep({ error: null, people: await loadLinkedinPeople(own) })
      }
    } catch (failure) {
      keep({ error: getLinkedinErrorMessage(failure) })
    }
  }, [guest, keywordId, keywordOwners, listKey, projectId, commentsList, scope, tab, words])

  // With no post picked, the first one in the list opens, so the right column
  // is never empty (part 14). Worked out here rather than written to the
  // address, so a narrow screen stays on the list nobody pressed.
  const firstFind = isFindTab(tab) && list.key === listKey ? (list.finds[0]?.id ?? null) : null
  const findOpen = isFindTab(tab) ? (open ?? firstFind) : tab === "today" ? open : null
  const speakerId = speaker?.accountId ?? null
  // What you said before is the picked account's, so the post is read again for it.
  const detailKey = `${findOpen ?? ""}|${speakerId ?? ""}`
  // The post whose read last failed, so the poll says so once, not every two seconds.
  const failedDetail = React.useRef<string | null>(null)
  const refreshDetail = React.useCallback(
    (): Promise<void> =>
      !findOpen || guest
        ? Promise.resolve()
        : loadLinkedinFindDetail(findOpen, speakerId).then(
            (find) => {
              failedDetail.current = null
              setDetail({ key: detailKey, find })
            },
            (failure: unknown) => {
              setDetail({ key: detailKey, find: null })
              if (failedDetail.current !== findOpen) showErrorToast(getLinkedinErrorMessage(failure))
              failedDetail.current = findOpen
            }
          ),
    [guest, findOpen, speakerId, detailKey]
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
    list.comments.find((row) => row.id === open)?.projectId
  const openProject = rowProject ?? projectId ?? scope[0]?.id ?? null
  const view = openProject ? (projectViews[openProject] ?? null) : null
  /** Any project's view: the queue and the search accounts are every project's alike. */
  const anyView = Object.values(projectViews)[0] ?? null
  /** Your own posts and People: the one project, on its page or picked in Filter. */
  const ownProject = projectId ?? (scope.length === 1 ? scope[0].id : "")
  const working = anyView ? anyView.jobs.queued + anyView.jobs.running > 0 : false
  const programRunning = anyView?.jobs.programRunning ?? false
  React.useEffect(() => {
    if (!working) return
    const timer = programRunning
      ? setInterval(() => void Promise.all([refreshView(), refreshList(), refreshDetail()]), POLL_MS)
      : setInterval(() => void refreshView(), IDLE_POLL_MS)
    return () => clearInterval(timer)
  }, [programRunning, refreshDetail, refreshList, refreshView, working])

  const account = view?.accounts.find((row) => row.id === speakerId) ?? null
  // A page the account no longer runs, or a throwaway's, is never kept picked.
  const asPageId = account?.important && account.pages.some((page) => page.pageId === speaker?.asPageId) ? (speaker?.asPageId ?? "") : ""
  // Every project's figures added up for the list dropdown.
  const scopeViews = scope.flatMap((project) => (projectViews[project.id] ? [projectViews[project.id]] : []))
  const sum = (pick: (counts: LinkedinModuleView["counts"]) => number) => scopeViews.reduce((total, each) => total + pick(each.counts), 0)
  const counts = scopeViews.length
    ? {
        toLook: sum((c) => c.toLook),
        commented: sum((c) => c.commented),
        skipped: sum((c) => c.skipped),
        failed: sum((c) => c.failed),
        toAnswer: sum((c) => c.toAnswer),
        invites: sum((c) => c.invites),
      }
    : undefined
  /** The keywords dropdown's view: Filter's project's, or every project's keywords, each naming its project. */
  const keywordsView: LinkedinModuleView | null =
    projectId || !anyView
      ? projectId
        ? (projectViews[projectId] ?? null)
        : null
      : {
          ...anyView,
          keywords: scope.flatMap((project) =>
            (projectViews[project.id]?.keywords ?? []).map((keyword) => ({ ...keyword, label: `${keyword.label} · ${project.name}` }))
          ),
          counts: { ...anyView.counts, toLook: counts?.toLook ?? 0 },
        }

  function openRecord(id: string | null, nextTab: LinkedinView = tab) {
    onSearch({ tab: dropTab(nextTab) ? undefined : nextTab, open: id ?? undefined })
  }

  async function skip(findIds: string[]) {
    try {
      if (findIds.includes(open ?? "")) openRecord(null)
      const answer = await setLinkedinStatus(findIds, "skipped")
      await refreshAll()
      if (answer.skipped.length) showErrorToast(`${answer.completed.length} skipped. ${answer.skipped.length} were left alone because they have been commented on.`)
    } catch (failure) {
      showErrorToast(getLinkedinErrorMessage(failure))
    }
  }

  const accountPicker = view ? (
    <LinkedinAccountPicker
      accounts={view.accounts}
      freeAccounts={view.freeAccounts}
      selected={account ? { accountId: account.id, asPageId } : null}
      label="Comment as"
      onSelect={setSpeaker}
      onAdd={async (added) => {
        try {
          if (!openProject) return
          await putAccountInProject(openProject, added)
          await refreshView()
        } catch (failure) {
          showErrorToast(getProjectErrorMessage(failure))
        }
      }}
      onRemove={async (removed) => {
        try {
          await takeAccountOutOfProject(removed)
          if (removed === speakerId) setSpeaker(null)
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
      : item === "commented"
        ? counts?.commented
        : item === "skipped"
          ? counts?.skipped
          : item === "comments"
            ? counts?.failed
              ? counts.failed
              : counts?.toAnswer
            : item === "people"
              ? counts?.invites
              : null
    return { value: item, label: LINKEDIN_VIEW_WORDS[item], count: count || undefined }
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


  // The projects LinkedIn is paused on, named, and several folded into one line (Part 30).
  const pausedProjects = scope.filter((project) => projectViews[project.id]?.paused)
  const notices = anyView ? (
    <>
      {pausedProjects.length ? (
        <p className="flex shrink-0 items-start gap-2 border-b px-3 py-2 text-sm">
          <PauseIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {pausedProjects.length === 1
            ? `LinkedIn is paused on ${pausedProjects[0].name}. Nothing is sent or warmed up there until it is resumed in its ⋮, under Networks.`
            : `LinkedIn is paused on ${pausedProjects.length} projects: ${pausedProjects.map((project) => project.name).join(", ")}. Nothing is sent or warmed up there until it is resumed in each one's ⋮.`}
        </p>
      ) : null}
      {scopeViews
        .flatMap((each) => each.accounts)
        .filter((row) => row.codeAsked)
        .map((row) => (
          <p key={row.id} className="flex shrink-0 items-start gap-2 border-b px-3 py-2 text-sm">
            <MailIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>
              LinkedIn emailed {row.handle ? linkedinAccountName(row.handle) : `the account in ${row.runsIn ?? "its browser"}`} a code and waits for it.{" "}
              {row.onPhone ? (
                "Type it into the LinkedIn app through the phone's screen on the Anti Detect dashboard's Phones."
              ) : (
                <>
                  Paste it in the account&apos;s settings on the{" "}
                  <Link to="/admin/projects" search={{ section: "accounts", platform: "linkedin" }} className="font-medium underline underline-offset-2">
                    Accounts dashboard
                  </Link>{" "}
                  within 15 minutes.
                </>
              )}
            </span>
          </p>
        ))}
      {!anyView.searchers.length ? (
        <p className="flex shrink-0 items-start gap-2 border-b px-3 py-2 text-sm text-destructive">
          <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>
            There is no LinkedIn search account, so nothing on LinkedIn is read. Add one under LinkedIn in{" "}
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
                  The search account {searcher.slug ? `in/${searcher.slug}` : searcher.profileName} rests today. {searcher.stoppedReason}
                </span>
              </p>
            ))}
          <p className="shrink-0 border-b px-3 py-1.5 text-xs text-muted-foreground">
            {anyView.searchers
              .map((searcher) => `${searcher.slug ? `in/${searcher.slug}` : searcher.profileName}: ${searcher.viewsToday} of ${searcher.viewsPerDay} views today`)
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
      <LinkedinFinds
        tab={tab}
        finds={list.key.startsWith(`${tab}|`) ? list.finds : []}
        loading={listLoading}
        error={list.error}
        selectedId={findOpen}
        everything={keywordId === null}
        hasKeywords={keywordOwners.size > 0}
        hasSearcher={anyView ? anyView.searchers.length > 0 : true}
        searched={Boolean(words)}
        onSelect={(id) => openRecord(id)}
        onSkip={skip}
        onHide={async (findId) => {
          try {
            await changeLinkedinHidden({ change: "hide", findId })
            if (findId === open) openRecord(null)
            await refreshAll()
          } catch (failure) {
            showErrorToast(getLinkedinErrorMessage(failure))
          }
        }}
        onRetry={() => void refreshList()}
      />
    )
  } else if (tab === "today") {
    middleBody = (
      <LinkedinTodayList
        today={list.today}
        loading={listLoading}
        error={list.error}
        onOpenPost={(findId) => openRecord(findId, "new")}
        onOpenAnswer={(under, answerProject) => {
          if ("commentRowId" in under) return onSearch({ tab: "comments", open: under.commentRowId, list: undefined })
          // Your own posts are the project's Posts, on its page.
          if (side === "posts") return onSearch({ tab: "posts", open: under.postRowId, list: undefined })
          const onProjectPage = answerProject ?? openProject
          if (onProjectPage) void navigate({ to: "/admin/projects/$projectId", params: { projectId: onProjectPage }, search: { network: "linkedin", tab: "posts", open: under.postRowId } })
        }}
        onOpenPeople={() => onSearch({ tab: "people", open: undefined, list: undefined })}
        onRetry={() => void refreshList()}
      />
    )
  } else if (tab === "comments") {
    middleBody = (
      <LinkedinCommentsList
        list={commentsList}
        rows={listLoading ? [] : list.comments}
        loading={listLoading}
        error={list.error}
        selectedId={open}
        onList={(next) => onSearch({ list: next === "failed" ? "failed" : undefined, open: undefined })}
        onSelect={(id) => openRecord(id)}
        onRetry={() => void refreshList()}
        onChanged={refreshAll}
      />
    )
    const row = list.comments.find((item) => item.id === open) ?? null
    right = (
      <LinkedinCommentPanel
        key={row?.id ?? "none"}
        projectId={row?.projectId ?? openProject ?? ""}
        row={row}
        accounts={view?.accounts ?? []}
        onBack={back}
        onClose={() => openRecord(null)}
        onChanged={refreshAll}
      />
    )
  } else if (tab === "posts") {
    middleBody = (
      <LinkedinPostsList
        projectId={ownProject}
        accounts={view?.accounts ?? []}
        data={list.posts}
        loading={listLoading}
        error={list.error}
        selectedId={open}
        onSelect={(id) => openRecord(id)}
        onRetry={() => void refreshList()}
        onChanged={refreshAll}
      />
    )
    const post = list.posts?.posts.find((item) => item.id === open) ?? null
    // No post open: the project's LinkedIn accounts, New post being the header's + and its popover (Tyler, 2 Dec 2026).
    right = post ? (
      <LinkedinPostPanel
        projectId={ownProject}
        post={post}
        accounts={view?.accounts ?? []}
        groups={view?.groups ?? []}
        sources={list.posts?.sources ?? []}
        onBack={back}
        onClose={() => openRecord(null)}
        onChanged={refreshAll}
      />
    ) : (
      <PromoteAccountsPanel
        network="linkedin"
        accounts={view ? promoteAccountLines("linkedin", view.accounts, lastPostByAccount(list.posts?.posts ?? [])) : null}
      />
    )
  } else {
    // People is one project's: its accounts' requests and who viewed them. With every project showing, it asks which.
    middleBody = ownProject ? (
      <LinkedinPeopleTab projectId={ownProject} data={list.people} loading={listLoading} error={list.error} onRetry={() => void refreshList()} onChanged={refreshAll} />
    ) : (
      <div className="grid justify-items-start gap-3 p-4 text-sm text-muted-foreground">
        <p>People is each project&apos;s own: its accounts&apos; connection requests and who viewed them. Which project?</p>
        <div className="flex flex-wrap gap-2">
          {scope.map((project) => (
            <Button key={project.id} type="button" variant="outline" onClick={() => onProject?.(project.id)}>
              {project.name}
            </Button>
          ))}
        </div>
      </div>
    )
    right = (
      <XPanelFrame title="People" icon={<UsersIcon />} onBack={back}>
        <p className="p-4 text-sm text-muted-foreground">Everything on the People tab happens in the middle column: accept requests, and connect with people who viewed a profile.</p>
      </XPanelFrame>
    )
  }
  if (isFindTab(tab) || tab === "today") {
    right = (
      <LinkedinFindPanel
        key={findOpen ?? "none"}
        projectId={openProject ?? ""}
        find={detail.key === detailKey ? detail.find : null}
        loading={findOpen !== null && detail.key !== detailKey}
        account={account}
        asPageId={asPageId}
        accountPicker={accountPicker}
        onBack={back}
        onSkip={async (findId) => {
          await skip([findId])
        }}
        onRepost={(postRowId) => {
          if (side === "posts") return onSearch({ tab: "posts", open: postRowId, list: undefined })
          // A repost is the project's own post, on its page.
          if (openProject) void navigate({ to: "/admin/projects/$projectId", params: { projectId: openProject }, search: { network: "linkedin", tab: "posts", open: postRowId } })
        }}
        onChanged={refreshAll}
      />
    )
  }

  const middle = guest ? (
    <p className="p-4 text-sm text-muted-foreground">LinkedIn is worked by the project&apos;s owner. Open Reddit, Instagram or TikTok in the left column.</p>
  ) : side === "posts" ? (
    <HeaderActionsProvider value={headerActions}>
      {tabs}
      {viewError ? <p className="border-b px-3 py-2 text-sm text-destructive">{viewError}</p> : null}
      {view?.paused ? (
        <p className="flex shrink-0 items-start gap-2 border-b px-3 py-2 text-sm">
          <PauseIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          LinkedIn is paused on this project. Nothing is sent or warmed up until it is resumed in the left column.
        </p>
      ) : null}
      <div className="flex min-h-0 flex-1 flex-col">{middleBody}</div>
    </HeaderActionsProvider>
  ) : (
    <>
      <LinkedinKeywords
        view={keywordsView}
        failed={Boolean(viewError)}
        projectId={projectId}
        projects={scope}
        filter={
          onProject ? (
            <CommentingFilter
              network="linkedin"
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
              title="Search word and people ideas"
              description="Ideas are written from one project's description. Which project are they for?"
              projects={projects}
              onPick={(picked) => onProject?.(picked)}
              onClose={() => onSearch({ window: undefined })}
            />
            {search.window === "ideas" && projectId ? (
              <LinkedinIdeasDialog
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
