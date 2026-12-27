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
import { AlertTriangleIcon, PauseIcon } from "lucide-react"

import { usePromoGuest } from "@/components/social/guest/guest-mode"
import { ProjectColumns } from "@/components/social/projects/project-columns"
import { JobsWindow } from "@/components/social/reddit/jobs-window"
import { ProjectHeaderLead } from "@/components/social/projects/project-header-lead"
import {
  changeMediumHidden,
  getMediumErrorMessage,
  loadMediumArticles,
  loadMediumFindDetail,
  loadMediumFinds,
  loadMediumModule,
  loadMediumPublications,
  loadMediumResponses,
  loadMediumToday,
  setMediumStatus,
  type ListItemView,
  type MediumArticleView,
  type MediumFindDetail,
  type MediumFindView,
  type MediumModuleView,
  type MediumPublicationView,
  type MediumResponseView,
  type MediumToday,
} from "@/lib/api/social/medium"
import { getProjectErrorMessage, putAccountInProject, takeAccountOutOfProject } from "@/lib/api/social/projects"
import { useWideScreen } from "@/lib/layout/wide-screen"
import { MEDIUM_COMMENT_VIEWS, MEDIUM_POST_VIEWS, MEDIUM_VIEW_WORDS, type MediumView } from "@/lib/social/medium/options"
import type { Side } from "@/lib/social/sides"
import { showErrorToast } from "@/lib/toast/error-toast"

import { MediumAccountPicker } from "./medium-account-picker"
import { MediumArticlePanel, MediumArticlesList } from "./medium-articles"
import { PromoteAccountsPanel } from "@/components/social/promote-accounts-panel"
import { lastPostByAccount, promoteAccountLines } from "@/lib/social/promote-accounts"
import { MediumIdeasDialog, MediumKeywords } from "./medium-keywords"
import { MediumPublicationPanel, MediumPublicationsList } from "./medium-publications"
import { MediumResponsePanel, MediumResponsesList } from "./medium-responses"
import { MediumStories } from "./medium-stories"
import { MediumStoryPanel } from "./medium-story-panel"
import { MediumTodayList } from "./medium-today"

/** How often to ask what the queue is doing, while it is doing something. */
const POLL_MS = 2_000

/** How long the search box waits after the last key before asking. */
const SEARCH_WAIT_MS = 300

/**
 * What the Medium module keeps in the address: its tab (`?tab=`, none is the
 * side's first tab), the record open in the right column (`?open=<id>`), the
 * Sent tab's Failed list (`?list=failed`), the Jobs window, and on the
 * Commenting the picked keyword (`?keyword=<id>`).
 */
export type MediumSearch = {
  tab?: MediumView
  open?: string
  list?: "failed"
  /** Jobs, or from the Commenting block's ⋮ on the Projects dashboard, Ideas. */
  window?: "jobs" | "ideas"
  keyword?: string
}

type StoryTab = "new" | "replied" | "skipped"

function isStoryTab(tab: MediumView): tab is StoryTab {
  return tab === "new" || tab === "replied" || tab === "skipped"
}

/**
 * Medium as a module (`workspace/tasks/Medium/01-medium-features.md`): what
 * fills the middle and right columns when Medium is picked in a left column.
 * It draws one of two sides
 * (`workspace/tasks/Projects/commenting-dashboard.md`):
 *
 * - **posts**, on a project's dashboard: Posts (`articles`), the account's
 *   own writing and its Medium lists (parts 26 to 34 and 40), and
 *   Publications, the group blogs that suit the project (parts 32 and 33).
 * - **commenting**, on Medium's lists in the Commenting block: the keyword row (part 6),
 *   then To look at, Replied and Skipped, the stories the keywords found;
 *   Today, what is worth doing now (part 15); and Sent (`responses`), what
 *   went out and what failed (parts 35 to 38). With no story picked, the
 *   first one opens.
 *
 * The right column is whatever is open: a story and the response to it, a
 * sent response, an article, or a publication.
 *
 * Every response, article, edit and delete is a job a person pressed for,
 * run once in the account's own browser. A guest sent from Project does not
 * work Medium (feature 50 was not picked).
 */
export function MediumModule({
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
   * Medium lists from the Commenting block, the project Filter names, or null for every
   * project's (`workspace/docs/commenting.md`).
   */
  projectId: string | null
  /** The projects whose lists are read when `projectId` is null: every project using Medium. */
  projects: ScopeProject[]
  /** Filter's Project row, on Medium's lists from the Commenting block; absent on a project's page. */
  onProject?: (projectId: string | null) => void
  /** The Keywords tab of Medium's lists from the Commenting block; absent on a project's page. */
  onKeywords?: () => void
  left: React.ReactNode
  dialogs: React.ReactNode
  search: MediumSearch
  onSearch: (patch: MediumSearch) => void
  /** Reads the project again, so the left column's Medium count follows. */
  onProjectChanged: () => Promise<void>
}) {
  const desktop = useWideScreen()
  const guest = usePromoGuest()
  const views: readonly MediumView[] = side === "commenting" ? MEDIUM_COMMENT_VIEWS : MEDIUM_POST_VIEWS
  const firstTab = views[0]
  const tab: MediumView = search.tab && views.includes(search.tab) ? search.tab : firstTab
  // Commenting leaves To look at out of the address. Your posts always name
  // their tab, so an old address with an open record and no tab can only be
  // a post found by search, and the project's page sends it to Commenting.
  const dropTab = (item: string) => side === "commenting" && item === firstTab
  const open = search.open ?? null
  const responsesList = search.list === "failed" ? "failed" : "sent"

  const navigate = useNavigate()
  /** The projects whose lists show: the one named, or every project using Medium. */
  const scope = React.useMemo(
    () => (projectId ? [projects.find((project) => project.id === projectId) ?? { id: projectId, name: "" }] : projects),
    [projectId, projects]
  )
  const scopeKey = scope.map((project) => project.id).join(",")
  /** Each project's Medium: its accounts, keywords, counts and spend, read side by side. */
  // Kept for this tab, keyed by the projects shown, so coming back draws the last read at once and reads again behind it.
  const [projectViews, setProjectViews] = useKeptState<Record<string, MediumModuleView>>(`medium-views:${scopeKey}`, {})
  const [viewError, setViewError] = React.useState<string | null>(null)
  const keywordId = search.keyword ?? null
  const [accountId, setAccountId] = React.useState<string | null>(null)
  const [typed, setTyped] = React.useState("")
  const [words, setWords] = React.useState("")
  const [list, setList] = useKeptState<{
    /** Which tab, keyword, search and list these rows are for. Another key means they are on their way. */
    key: string
    error: string | null
    finds: MediumFindView[]
    responses: MediumResponseView[]
    articles: MediumArticleView[]
    listItems: ListItemView[]
    publications: MediumPublicationView[]
    today: MediumToday | null
  }>(`medium-list:${scopeKey}`, { key: "", error: null, finds: [], responses: [], articles: [], listItems: [], publications: [], today: null })
  const [detail, setDetail] = React.useState<{ id: string; find: MediumFindDetail | null }>({ id: "", find: null })

  // The search box asks once the typing stops.
  React.useEffect(() => {
    const timer = setTimeout(() => setWords(typed.trim()), SEARCH_WAIT_MS)
    return () => clearTimeout(timer)
  }, [typed])

  const listKey = `${tab}|${keywordId ?? ""}|${words}|${responsesList}`

  const refreshView = React.useCallback(
    (): Promise<void> =>
      guest
        ? Promise.resolve()
        : Promise.all(scope.map(async (project) => [project.id, await loadMediumModule(project.id)] as const)).then(
            (next) => {
              setProjectViews(Object.fromEntries(next))
              setViewError(null)
            },
            (failure: unknown) => setViewError(getMediumErrorMessage(failure))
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
  // typing "a" then "ab" never ends on the "a" stories.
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
    // Articles and Publications are your own, on one project's page.
    const own = scope[0]?.id
    try {
      if (isStoryTab(tab)) {
        const finds = await readEveryProject(reading, (each) => loadMediumFinds({ projectId: each, keywordId, tab, search: words || undefined }))
        keep({ error: null, finds: finds.sort((a, b) => b.rank - a.rank) })
      } else if (tab === "today") {
        const days = await Promise.all(reading.map(async (each) => ({ each, today: await loadMediumToday(each.id) })))
        keep({
          error: null,
          today: {
            strong: days.flatMap(({ each, today }) => today.strong.map((row) => ({ ...row, projectId: each.id, projectName: each.name }))).sort((a, b) => b.rank - a.rank),
            toAnswer: days.flatMap(({ each, today }) => today.toAnswer.map((row) => ({ ...row, projectId: each.id, projectName: each.name }))),
          },
        })
      } else if (tab === "responses") {
        const responses = await readEveryProject(reading, (each) => loadMediumResponses(each, responsesList))
        keep({ error: null, responses: responses.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()) })
      } else if (!own) {
        keep({ error: null })
      } else if (tab === "articles") {
        const { articles, list: listItems } = await loadMediumArticles(own)
        keep({ error: null, articles, listItems })
      } else {
        const publications = await loadMediumPublications(own)
        keep({ error: null, publications })
      }
    } catch (failure) {
      keep({ error: getMediumErrorMessage(failure) })
    }
  }, [guest, keywordId, keywordOwners, listKey, responsesList, scope, tab, words])

  // With no story picked, the first one in the list opens, so the right
  // column is never empty (part 14). Worked out here rather than written to
  // the address, so a narrow screen stays on the list nobody pressed.
  const firstStory = isStoryTab(tab) && list.key === listKey ? (list.finds[0]?.id ?? null) : null
  const storyOpen = isStoryTab(tab) ? (open ?? firstStory) : tab === "today" ? open : null
  // The story whose read last failed, so the poll says so once, not every two seconds.
  const failedDetail = React.useRef<string | null>(null)
  const refreshDetail = React.useCallback(
    (): Promise<void> =>
      !storyOpen || guest
        ? Promise.resolve()
        : loadMediumFindDetail(storyOpen).then(
            (find) => {
              failedDetail.current = null
              setDetail({ id: storyOpen, find })
            },
            (failure: unknown) => {
              setDetail({ id: storyOpen, find: null })
              if (failedDetail.current !== storyOpen) showErrorToast(getMediumErrorMessage(failure))
              failedDetail.current = storyOpen
            }
          ),
    [guest, storyOpen]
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
  // so the module asks while the queue has something in it.
  /**
   * The open row's project, whose accounts, voice and spend the right column
   * works with; Filter's project, or the first, while nothing is open.
   */
  const rowProject =
    list.finds.find((row) => row.id === storyOpen)?.projectId ??
    list.today?.strong.find((row) => row.id === storyOpen)?.projectId ??
    list.responses.find((row) => row.id === open)?.projectId
  const openProject = rowProject ?? projectId ?? scope[0]?.id ?? null
  const view = openProject ? (projectViews[openProject] ?? null) : null
  /** Any project's view: the queue and the reader browser are every project's alike. */
  const anyView = Object.values(projectViews)[0] ?? null
  /** Your own articles and publications: the one project on its page. */
  const ownProject = scope[0]?.id ?? ""
  const working = anyView ? anyView.jobs.queued + anyView.jobs.running > 0 : false
  React.useEffect(() => {
    if (!working) return
    const timer = setInterval(() => void Promise.all([refreshView(), refreshList(), refreshDetail()]), POLL_MS)
    return () => clearInterval(timer)
  }, [refreshDetail, refreshList, refreshView, working])

  const account = view?.accounts.find((row) => row.id === accountId) ?? null
  // Every project's figures added up for the list dropdown.
  const scopeViews = scope.flatMap((project) => (projectViews[project.id] ? [projectViews[project.id]] : []))
  const sum = (pick: (counts: MediumModuleView["counts"]) => number) => scopeViews.reduce((total, each) => total + pick(each.counts), 0)
  const counts = scopeViews.length
    ? { toLook: sum((c) => c.toLook), replied: sum((c) => c.replied), skipped: sum((c) => c.skipped), failed: sum((c) => c.failed), toAnswer: sum((c) => c.toAnswer) }
    : undefined
  /** The keywords dropdown's view: Filter's project's, or every project's keywords, each naming its project. */
  const keywordsView: MediumModuleView | null =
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

  function openRecord(id: string | null, nextTab: MediumView = tab) {
    onSearch({ tab: dropTab(nextTab) ? undefined : nextTab, open: id ?? undefined })
  }

  async function skip(findIds: string[]) {
    try {
      if (findIds.includes(open ?? "")) openRecord(null)
      const answer = await setMediumStatus(findIds, "skipped")
      await refreshAll()
      if (answer.skipped.length) showErrorToast(`${answer.completed.length} skipped. ${answer.skipped.length} were left alone because they have been responded to.`)
    } catch (failure) {
      showErrorToast(getMediumErrorMessage(failure))
    }
  }

  const accountPicker = view ? (
    <MediumAccountPicker
      accounts={view.accounts}
      freeAccounts={view.freeAccounts}
      selectedId={account?.id ?? null}
      label="Comment as"
      onSelect={setAccountId}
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
          if (removed === accountId) setAccountId(null)
          await refreshView()
        } catch (failure) {
          showErrorToast(getProjectErrorMessage(failure))
        }
      }}
      onSignInQueued={() => void refreshView()}
    />
  ) : null

  // The tabs, drawn after the arrow back: in the one Commenting header on
  // Commenting, and in a header of their own on Posts, as Reddit's are.
  const [actionsSlot, setActionsSlot] = React.useState<HTMLSpanElement | null>(null)
  const headerActions = React.useMemo(() => ({ element: actionsSlot }), [actionsSlot])
  // The lists this side has, with their counts, for the tabs and the narrow dropdown alike.
  const tabChoices = views.map((item) => {
    const count =
      item === "new" ? counts?.toLook : item === "replied" ? counts?.replied : item === "skipped" ? counts?.skipped : item === "responses" ? (counts?.failed ? counts.failed : counts?.toAnswer) : null
    return { value: item, label: MEDIUM_VIEW_WORDS[item], count: count || undefined }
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


  // The projects Medium is paused on, named, and several folded into one line (Part 30).
  const pausedProjects = scope.filter((project) => projectViews[project.id]?.paused)
  const notices = anyView ? (
    <>
      {pausedProjects.length ? (
        <p className="flex shrink-0 items-start gap-2 border-b px-3 py-2 text-sm">
          <PauseIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {pausedProjects.length === 1
            ? `Medium is paused on ${pausedProjects[0].name}. Nothing is sent or warmed up there until it is resumed in its ⋮, under Networks.`
            : `Medium is paused on ${pausedProjects.length} projects: ${pausedProjects.map((project) => project.name).join(", ")}. Nothing is sent or warmed up there until it is resumed in each one's ⋮.`}
        </p>
      ) : null}
      {!anyView.readerPicked ? (
        <p className="flex shrink-0 items-start gap-2 border-b px-3 py-2 text-sm text-destructive">
          <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          There is no reader browser, so nothing is searched or read. Pick one in Settings → Behaviour.
        </p>
      ) : null}
    </>
  ) : null

  // Rows for another tab, keyword or search are on their way, not these.
  const listLoading = list.key !== listKey
  // A phone's way back from a post picked by a press; one that opened by
  // itself has nothing to close, so its column name is the way back.
  const back = desktop || !open ? undefined : () => openRecord(null)

  let middleBody: React.ReactNode
  let right: React.ReactNode
  if (isStoryTab(tab)) {
    middleBody = (
      <MediumStories
        tab={tab}
        finds={list.key.startsWith(`${tab}|`) ? list.finds : []}
        loading={listLoading}
        error={list.error}
        selectedId={storyOpen}
        everything={keywordId === null}
        hasKeywords={keywordOwners.size > 0}
        readerPicked={anyView?.readerPicked ?? true}
        searched={Boolean(words)}
        onSelect={(id) => openRecord(id)}
        onSkip={skip}
        onHide={async (findId, kind) => {
          try {
            await changeMediumHidden({ change: "hide", findId, kind })
            if (findId === open) openRecord(null)
            await refreshAll()
          } catch (failure) {
            showErrorToast(getMediumErrorMessage(failure))
          }
        }}
        onRetry={() => void refreshList()}
      />
    )
  } else if (tab === "today") {
    middleBody = (
      <MediumTodayList
        today={list.today}
        loading={listLoading}
        error={list.error}
        onOpenStory={(findId) => openRecord(findId, "new")}
        onOpenAnswer={(under, answerProject) => {
          if ("responseId" in under) return onSearch({ tab: "responses", open: under.responseId, list: undefined })
          // Your own articles are the project's Posts, on its page.
          if (side === "posts") return onSearch({ tab: "articles", open: under.articleId })
          const onProjectPage = answerProject ?? openProject
          if (onProjectPage) void navigate({ to: "/admin/projects/$projectId", params: { projectId: onProjectPage }, search: { network: "medium", tab: "articles", open: under.articleId } })
        }}
        onRetry={() => void refreshList()}
      />
    )
  } else if (tab === "responses") {
    middleBody = (
      <MediumResponsesList
        list={responsesList}
        rows={listLoading ? [] : list.responses}
        loading={listLoading}
        error={list.error}
        selectedId={open}
        onList={(next) => onSearch({ list: next === "failed" ? "failed" : undefined, open: undefined })}
        onSelect={(id) => openRecord(id)}
        onRetry={() => void refreshList()}
        onChanged={refreshAll}
      />
    )
    const row = list.responses.find((item) => item.id === open) ?? null
    right = <MediumResponsePanel key={row?.id ?? "none"} projectId={row?.projectId ?? openProject ?? ""} row={row} onBack={back} onClose={() => openRecord(null)} onChanged={refreshAll} />
  } else if (tab === "articles") {
    middleBody = (
      <MediumArticlesList
        projectId={ownProject}
        accounts={view?.accounts ?? []}
        articles={list.articles}
        list={list.listItems}
        loading={listLoading}
        error={list.error}
        selectedId={open}
        onSelect={(id) => openRecord(id)}
        onRetry={() => void refreshList()}
        onChanged={refreshAll}
      />
    )
    const article = list.articles.find((item) => item.id === open) ?? null
    // No article open: the project's Medium accounts, New post being the header's + and its popover (Tyler, 2 Dec 2026).
    right = article ? (
      <MediumArticlePanel
        projectId={ownProject}
        article={article}
        accounts={view?.accounts ?? []}
        publications={view?.publications ?? []}
        onBack={back}
        onClose={() => openRecord(null)}
        onChanged={refreshAll}
      />
    ) : (
      <PromoteAccountsPanel
        network="medium"
        accounts={
          view
            ? promoteAccountLines(
                "medium",
                view.accounts,
                lastPostByAccount(list.articles.map((row) => ({ account: row.account, postedAt: row.publishedAt })))
              )
            : null
        }
      />
    )
  } else {
    middleBody = (
      <MediumPublicationsList
        projectId={ownProject}
        rows={list.publications}
        loading={listLoading}
        error={list.error}
        selectedId={open}
        onSelect={(id) => openRecord(id)}
        onRetry={() => void refreshList()}
        onChanged={refreshAll}
      />
    )
    const publication = list.publications.find((item) => item.id === open) ?? null
    right = <MediumPublicationPanel key={publication?.id ?? "none"} publication={publication} onBack={back} onClose={() => openRecord(null)} onChanged={refreshAll} />
  }
  if (isStoryTab(tab) || tab === "today") {
    right = (
      <MediumStoryPanel
        key={storyOpen ?? "none"}
        projectId={openProject ?? ""}
        find={detail.id === storyOpen ? detail.find : null}
        loading={storyOpen !== null && detail.id !== storyOpen}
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
    <p className="p-4 text-sm text-muted-foreground">Medium is worked by the project&apos;s owner. Open Reddit, Instagram or TikTok in the left column.</p>
  ) : side === "posts" ? (
    <HeaderActionsProvider value={headerActions}>
      {tabs}
      {viewError ? <p className="border-b px-3 py-2 text-sm text-destructive">{viewError}</p> : null}
      {view?.paused ? (
        <p className="flex shrink-0 items-start gap-2 border-b px-3 py-2 text-sm">
          <PauseIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          Medium is paused on this project. Nothing is sent or warmed up until it is resumed in the left column.
        </p>
      ) : null}
      <div className="flex min-h-0 flex-1 flex-col">{middleBody}</div>
    </HeaderActionsProvider>
  ) : (
    <>
      <MediumKeywords
        view={keywordsView}
        failed={Boolean(viewError)}
        projectId={projectId}
        projects={scope}
        filter={
          onProject ? (
            <CommentingFilter
              network="medium"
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
        search={isStoryTab(tab) ? { value: typed, onChange: setTyped } : null}
        tabs={tabList}
        onSelect={(next) => {
          onSearch({ keyword: next ?? undefined, open: undefined, ...(isStoryTab(tab) ? {} : { tab: undefined, list: undefined }) })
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
              title="Tag and publication ideas"
              description="Ideas are written from one project's description. Which project are they for?"
              projects={projects}
              onPick={(picked) => onProject?.(picked)}
              onClose={() => onSearch({ window: undefined })}
            />
            {search.window === "ideas" && projectId ? (
              <MediumIdeasDialog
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
