import * as React from "react"
import { AlertTriangleIcon, EyeOffIcon, PauseIcon, ReceiptTextIcon, RefreshCwIcon, SendIcon, SparklesIcon } from "lucide-react"
import { useNavigate } from "@tanstack/react-router"

import { CommentingFilter } from "@/components/content-app/commenting-filter"
import { NewKeywordOf } from "@/components/content-app/module-keywords-list"
import { NetworkTabs } from "@/components/content-app/network-panes"
import { PickProject } from "@/components/content-app/pick-project"
import type { CrmFrame } from "@/components/crm/crm-frame"
import { FormDropdown, WIDE_DROPDOWN } from "@/components/shared/clicked-dropdown"
import { useRecordWork } from "@/components/shared/three-panel/record-actions"
import { ViewMenu } from "@/components/shared/view-menu"
import { AnswersList } from "@/components/social/commenting/answers-list"
import type { CommentingDef, CommentingTab, FoundPost, ModuleView, PostsTab, SentRow, Speaker, WaitingAnswer } from "@/components/social/commenting/commenting-types"
import { HiddenDropdown, SpendDropdown } from "@/components/social/commenting/commenting-windows"
import { PostsList } from "@/components/social/commenting/posts-list"
import { SentRepliesList } from "@/components/social/commenting/sent-replies-list"
import { useModuleReads } from "@/components/social/commenting/use-module-reads"
import { ProjectNamesProvider } from "@/components/social/project-names"
import { JobsDropdown } from "@/components/social/reddit/jobs-window"
import type { CommentingPatch } from "@/components/social/reddit/reddit-module"
import { StalledJobs } from "@/components/social/stalled-jobs"
import { ErrorRow } from "@/components/ui/error-row"
import { COMMENTING_LIST_WORDS, type CommentingSearch } from "@/lib/content-app/commenting-search"
import type { ScopeProject } from "@/lib/content-app/every-project"
import { forgetKept, keptKey, useKeptOwner } from "@/lib/content-app/kept-in-browser"
import { showErrorToast } from "@/lib/toast/error-toast"

type Lists<Box> = { posts: FoundPost[]; answers: WaitingAnswer<Box>[]; sent: SentRow<Box>[] }
const EMPTY: Lists<never> = { posts: [], answers: [], sent: [] }

const isPostsTab = (tab: string): tab is PostsTab => tab === "new" || tab === "replied" || tab === "skipped"

/**
 * Commenting on X, LinkedIn and Medium: the same lists, header and records on
 * all three, and the same as Reddit's (Polish/22 Part D12). What a network
 * reads, says and does is its `def`.
 *
 * Every project using the network is listed together until Filter names one.
 * A post's box works with the accounts, voice and spend of that post's own
 * project.
 */
export function CommentingModule<View extends ModuleView, Detail, Box extends object>({
  def,
  list: shownList,
  projects,
  projectId,
  frame,
  search,
  onSearch,
  onProjectsChanged,
}: {
  def: CommentingDef<View, Detail, Box>
  /** The network's own name for the list showing, as the address keeps it. */
  list: string
  /** Every project commenting on the network. */
  projects: ScopeProject[]
  /** The project Filter names, or null for every project's. */
  projectId: string | null
  frame: CrmFrame
  search: CommentingSearch
  onSearch: (patch: CommentingPatch) => void
  onProjectsChanged: () => Promise<void>
}) {
  const navigate = useNavigate()
  const owner = useKeptOwner()
  const tab = (Object.keys(def.tabs) as CommentingTab[]).find((each) => def.tabs[each] === shownList) ?? "new"
  const more = def.more && shownList === def.more.view ? def.more : null
  const scope = React.useMemo(() => (projectId ? projects.filter((project) => project.id === projectId) : projects), [projectId, projects])
  const q = search.q?.trim() ?? ""
  const keywordId = search.keyword ?? null
  const failed = tab === "sent" && search.list === "failed"
  const answers = tab === "today" && search.list === "replies"
  const [speaker, setSpeaker] = React.useState<Speaker | null>(null)
  const [adding, setAdding] = React.useState(false)
  const [windowOpen, setWindowOpen] = React.useState<string | null>(null)
  const [pickedProject, setPickedProject] = React.useState<string | null>(null)

  const readList = React.useCallback(async (): Promise<Lists<Box>> => {
    if (more) return EMPTY
    if (isPostsTab(tab)) {
      const posts = await Promise.all(scope.map((project) => def.readPosts(project, { keywordId, tab, words: q })))
      return { ...EMPTY, posts: posts.flat().sort((a, b) => b.rank - a.rank) }
    }
    if (tab === "today") {
      const days = await Promise.all(scope.map((project) => def.readToday(project)))
      return { ...EMPTY, posts: days.flatMap((day) => day.posts).sort((a, b) => b.rank - a.rank), answers: days.flatMap((day) => day.answers) }
    }
    const sent = await Promise.all(scope.map((project) => def.readSent(project, failed ? "failed" : "sent")))
    return { ...EMPTY, sent: sent.flat() }
  }, [def, failed, keywordId, more, q, scope, tab])

  const showsPosts = !more && (isPostsTab(tab) || (tab === "today" && !answers))
  const readPost = React.useCallback((id: string) => def.readPost(id, speaker), [def, speaker])
  const reads = useModuleReads<View, Lists<Box>, Detail>({
    network: def.network,
    scope,
    // What is typed narrows Today and Sent in the browser; only the lists of posts are asked again.
    listKey: [shownList, keywordId ?? "", isPostsTab(tab) ? q : "", failed ? "failed" : "sent"].join("|"),
    empty: EMPTY,
    readView: def.readView,
    readList,
    openPost: showsPosts ? (search.open ?? null) : null,
    readPost,
    describeError: def.describeError,
    onChanged: onProjectsChanged,
  })
  const { anyView, scopeViews, views, refresh } = reads
  const work = useRecordWork({ describeError: def.describeError, refresh })

  // Rows of another list are never drawn as this one's; of another keyword or search they stay until the new ones come.
  const rowsAreThese = reads.readKey.split("|")[0] === shownList && (!failed || reads.readKey.endsWith("|failed"))
  const lists: Lists<Box> = rowsAreThese ? reads.list : EMPTY
  const todayPosts = q ? lists.posts.filter((post) => `${post.title}\n${post.by}`.toLowerCase().includes(q.toLowerCase())) : lists.posts
  const posts = tab === "today" ? todayPosts : lists.posts
  const openPost = search.open && showsPosts ? (lists.posts.find((post) => post.id === search.open) ?? null) : null
  const keywords = scope.flatMap((project) => (views[project.id]?.keywords ?? []).map((keyword) => ({ id: keyword.id, label: keyword.label, projectId: project.id, projectName: project.name })))
  const total = (pick: (view: View) => number) => scopeViews.reduce((sum, view) => sum + pick(view), 0)
  const canSearch = anyView ? def.canSearch(anyView) : true

  const words: Record<string, string> = COMMENTING_LIST_WORDS[def.network]
  const failedCount = total((view) => view.counts.failed)
  const counts: Record<string, number> = {
    [def.tabs.new]: total((view) => view.counts.toLook),
    [def.tabs.replied]: total(def.replied),
    [def.tabs.skipped]: total((view) => view.counts.skipped),
    [def.tabs.sent]: failedCount || total((view) => view.counts.toAnswer),
    ...(def.more ? { [def.more.view]: total(def.more.count) } : {}),
  }
  const names = [def.tabs.new, def.tabs.replied, def.tabs.skipped, def.tabs.today, def.tabs.sent, ...(def.more ? [def.more.view] : []), "keywords"]
  const tabs = (
    <NetworkTabs
      tabs={{
        value: shownList,
        onValueChange: (next) =>
          onSearch({
            view: next === def.tabs.new ? undefined : next,
            open: undefined,
            page: undefined,
            list: undefined,
            // What was typed for the lists of posts stays between them.
            ...(isPostsTab(tab) && [def.tabs.new, def.tabs.replied, def.tabs.skipped].includes(next) ? {} : { q: undefined }),
          }),
        choices: names.map((name) => ({ value: name, label: words[name] ?? def.more?.label ?? name, count: counts[name] || undefined })),
      }}
    />
  )

  const filter = (
    <CommentingFilter
      network={def.network}
      projects={projects}
      project={projectId ?? undefined}
      keywords={isPostsTab(tab) && !more ? keywords : null}
      keyword={search.keyword}
      onChange={({ account: _account, ...patch }) => onSearch({ ...patch, open: undefined, page: undefined })}
    />
  )

  const stalled = anyView && !anyView.jobs.programRunning && anyView.jobs.queued > 0 ? <StalledJobs queued={anyView.jobs.queued} onOpen={() => onSearch({ window: "jobs" })} /> : null
  const view =
    tab === "today" && !more ? (
      <>
        <ViewMenu
          label="What waits for an answer"
          value={answers ? "replies" : "posts"}
          onValueChange={(next) => onSearch({ list: next === "replies" ? "replies" : undefined, open: undefined, page: undefined, q: undefined })}
          choices={[
            { value: "posts", label: "Posts", count: lists.posts.length || undefined },
            { value: "replies", label: "Replies", count: lists.answers.length || undefined },
          ]}
        />
        {stalled}
      </>
    ) : (
      stalled
    )

  const openWindow = (key: string) => () => {
    setPickedProject(projectId)
    setWindowOpen(key)
  }
  const closeWindow = () => {
    setWindowOpen(null)
    if (search.window && search.window !== "jobs") onSearch({ window: undefined })
  }
  const searchAll = () =>
    void work.run(async () => {
      if (!keywords.length) throw new Error("Make a keyword first, then it can be searched.")
      const answers = await Promise.all(scope.filter((project) => views[project.id]?.keywords.length).map((project) => def.searchAll(project.id)))
      if (!answers.some((answer) => answer.queued)) throw new Error("Every switched-on keyword is already being searched.")
      await refresh()
    })
  const menuItems: React.ComponentProps<typeof PostsList>["menuItems"] = [
    ...(tab === "sent"
      ? failed
        ? [{ label: "Sent", icon: <SendIcon className="size-4" />, onClick: () => onSearch({ list: undefined, open: undefined, page: undefined, q: undefined }) }]
        : [{ label: failedCount ? `Failed · ${failedCount}` : "Failed", icon: <AlertTriangleIcon className="size-4" />, onClick: () => onSearch({ list: "failed", open: undefined, page: undefined, q: undefined }) }]
      : []),
    ...(isPostsTab(tab)
      ? [
          { label: "Search every keyword now", icon: <RefreshCwIcon className="size-4" />, onClick: searchAll },
          { label: def.ideas.title, icon: <SparklesIcon className="size-4" />, onClick: openWindow("ideas") },
          ...(def.windows ?? []).map((own) => ({ label: own.label, icon: <own.icon className="size-4" />, onClick: openWindow(own.key) })),
          { label: "AI spend", icon: <ReceiptTextIcon className="size-4" />, onClick: openWindow("spend") },
          { label: def.hiddenWords.title, icon: <EyeOffIcon className="size-4" />, onClick: openWindow("hidden") },
        ]
      : []),
  ]

  /** Every project's figures added up, and its days lined up. */
  const spendParts = Object.entries(
    scopeViews.flatMap(def.spendParts).reduce<Record<string, number>>((sums, part) => ({ ...sums, [part.label]: (sums[part.label] ?? 0) + part.cents }), {})
  ).map(([label, cents]) => ({ label, cents }))
  const spendDays = Object.entries(
    scopeViews.flatMap((each) => each.spend.days ?? []).reduce<Record<string, number>>((sums, day) => ({ ...sums, [day.day]: (sums[day.day] ?? 0) + day.cents }), {})
  )
    .map(([day, cents]) => ({ day, cents }))
    .sort((a, b) => b.day.localeCompare(a.day))

  // Ideas can be asked for from the left menu too, in the address.
  const shownWindow = search.window === "ideas" ? "ideas" : windowOpen
  const windowProject = projectId ?? pickedProject
  const own = def.windows?.find((each) => each.key === shownWindow) ?? null
  const needsProject = shownWindow === "ideas" || own !== null
  const windowView = windowProject ? (views[windowProject] ?? null) : null
  const windows = (
    <>
      <PickProject
        open={needsProject && !windowProject}
        title={own?.label ?? def.ideas.title}
        description={own?.question ?? "Ideas are written from one project's description. Which project are they for?"}
        projects={projects}
        onPick={setPickedProject}
        onClose={closeWindow}
      />
      <FormDropdown open={shownWindow === "ideas" && Boolean(windowProject)} title={def.ideas.title} tip={def.ideas.tip} width={WIDE_DROPDOWN} onClose={closeWindow}>
        {windowProject ? <def.ideas.Draw key={windowProject} projectId={windowProject} keywords={windowView?.keywords.map((keyword) => keyword.label) ?? []} onChanged={refresh} /> : null}
      </FormDropdown>
      {own && windowProject ? <own.Draw key={`${own.key}-${windowProject}`} projectId={windowProject} view={windowView} onClose={closeWindow} onChanged={refresh} /> : null}
      {shownWindow === "spend" ? <SpendDropdown name={def.name} parts={spendParts} total={total((each) => each.spend.totalCents)} days={spendDays} onClose={closeWindow} /> : null}
      {shownWindow === "hidden" ? (
        <HiddenDropdown
          title={def.hiddenWords.title}
          none={def.hiddenWords.none}
          // Hiding reaches every project, so any project's list is the whole one.
          rows={anyView ? def.hidden(anyView) : []}
          onShow={async (id) => {
            await def.show(id)
            await refresh()
          }}
          describeError={def.describeError}
          onClose={closeWindow}
        />
      ) : null}
      <JobsDropdown
        open={search.window === "jobs"}
        onClose={() => {
          onSearch({ window: undefined })
          void refresh()
        }}
      />
    </>
  )

  const paused = scope.filter((project) => views[project.id]?.paused)
  const lines: React.ReactNode[] = [
    ...(paused.length
      ? [
          <span key="paused" className="flex items-start gap-2">
            <PauseIcon className="mt-px size-3.5 shrink-0" aria-hidden="true" />
            {paused.length === 1
              ? `${def.name} is paused on ${paused[0].name}. Nothing is sent or warmed up there until it is resumed in its ⋮, under Networks.`
              : `${def.name} is paused on ${paused.length} projects: ${paused.map((project) => project.name).join(", ")}. Nothing is sent or warmed up there until it is resumed in each one's ⋮.`}
          </span>,
        ]
      : []),
    ...def.warnings(scopeViews),
    ...(anyView && isPostsTab(tab) ? [def.notice(anyView)].filter(Boolean) : []),
  ]
  const notice = reads.viewError ? (
    <ErrorRow message={`${def.name} could not be read. ${reads.viewError}`} onRetry={() => void refresh()} />
  ) : lines.length ? (
    <span className="grid gap-1.5">
      {lines.map((line, index) => (
        <span key={index}>{line}</span>
      ))}
    </span>
  ) : undefined

  const primary = (
    <NewKeywordOf
      open={adding}
      onOpenChange={setAdding}
      keywords={def.keywords}
      projects={projects}
      projectId={projectId}
      onAdded={async () => {
        await refresh()
      }}
    />
  )
  const listSearch = { q: search.q, open: search.open, page: search.page, size: search.size }
  const header = { tabs, filter, view, primary, menuItems, notice }

  let body: React.ReactNode
  if (more) {
    body = <more.Draw frame={frame} tabs={tabs} filter={filter} view={view} windows={windows} search={listSearch} scope={scope} onChanged={refresh} />
  } else if (showsPosts) {
    body = (
      <PostsList
        def={def}
        tab={isPostsTab(tab) ? tab : "new"}
        today={tab === "today"}
        frame={frame}
        {...header}
        windows={windows}
        search={listSearch}
        rows={posts}
        loading={reads.loading}
        known={openPost !== null || reads.postLoading || reads.post !== null}
        error={reads.listError}
        onRetry={() => void reads.refreshList()}
        hasKeywords={keywords.length > 0 || !anyView}
        canSearch={canSearch}
        onNewKeyword={() => setAdding(true)}
        work={work}
        onSkip={async (ids) => {
          const answer = await def.skip(ids)
          // What was half-typed for a skipped post goes with it.
          for (const id of answer.completed) for (const name of def.keptNames) forgetKept(keptKey(name, owner, id))
          return answer
        }}
        onHide={def.hide}
        record={(openId, row, actions) => {
          const itsProject = row?.projectId ?? projectId ?? scope[0]?.id ?? ""
          return (
            <def.PostPanel
              projectId={itsProject}
              view={views[itsProject] ?? null}
              openId={openId}
              row={row}
              post={reads.post}
              loading={reads.postLoading}
              projectName={projectId ? null : (row?.projectName ?? null)}
              speaker={speaker}
              onSpeaker={setSpeaker}
              actions={actions}
              onChanged={refresh}
              onAccounts={reads.refreshView}
              onRetry={() => void reads.refreshPost()}
            />
          )
        }}
      />
    )
  } else if (tab === "today") {
    body = (
      <AnswersList
        name={`content-${def.network}-today-replies`}
        network={def.network}
        networkName={def.name}
        noun={{ one: "reply", many: "replies" }}
        emptyLine="Nobody is waiting for an answer."
        rows={lists.answers}
        loading={reads.loading}
        error={reads.listError}
        onRetry={() => void reads.refreshList()}
        search={listSearch}
        frame={frame}
        windows={windows}
        header={header}
        work={work}
        describeError={def.describeError}
        AnswerBox={def.AnswerBox}
        onChanged={refresh}
        onOpen={(to, its) =>
          "sent" in to
            ? onSearch({ view: def.tabs.sent, open: to.sent, list: undefined, page: undefined, q: undefined })
            : void navigate({ to: "/admin/projects/$projectId", params: { projectId: its }, search: { network: def.network, tab: to.tab, open: to.own } as never }).catch((error: unknown) => showErrorToast(def.describeError(error)))
        }
      />
    )
  } else {
    body = (
      <SentRepliesList<Box>
        def={def}
        failed={failed}
        rows={lists.sent}
        loading={reads.loading}
        error={reads.listError}
        onRetry={() => void reads.refreshList()}
        search={listSearch}
        frame={frame}
        windows={windows}
        header={header}
        work={work}
        onChanged={refresh}
      />
    )
  }
  return <ProjectNamesProvider value={!projectId}>{body}</ProjectNamesProvider>
}
