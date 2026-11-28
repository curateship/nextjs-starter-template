import * as React from "react"
import { useNavigate, useRouter } from "@tanstack/react-router"

import { ProjectColumnsPick } from "@/components/social/projects/project-columns-pick"
import { RedditModule } from "@/components/social/reddit/reddit-module"
import { XModule } from "@/components/social/x/x-module"
import { MediumModule } from "@/components/social/medium/medium-module"
import { ModuleKeywordsList } from "@/components/content-app/module-keywords-list"
import { LINKEDIN_KEYWORDS, MEDIUM_KEYWORDS, X_KEYWORDS } from "@/components/content-app/commenting-keyword-networks"
import { LinkedinModule } from "@/components/social/linkedin/linkedin-module"
import { LINKEDIN_COMMENT_VIEWS, type LinkedinView } from "@/lib/social/linkedin/options"
import { MEDIUM_COMMENT_VIEWS, type MediumView } from "@/lib/social/medium/options"
import { CommentingFilter } from "@/components/content-app/commenting-filter"
import { CommentingTabsProvider, NetworkTabs } from "@/components/content-app/network-panes"
import { X_COMMENT_VIEWS, type XView } from "@/lib/social/x/options"
import { RightCoverProvider } from "@/components/shared/notes/page-cover"
import { CommentingPauseContext } from "@/components/social/commenting-pause"
import { getNetworkErrorMessage, pauseProjectCommenting } from "@/lib/api/social/projects"
import { NETWORK_NAMES } from "@/lib/social/networks"
import { showErrorToast } from "@/lib/toast/error-toast"
import { useLoad } from "@/lib/hooks/use-load"
import { getCommentsErrorMessage, loadFailedWords } from "@/lib/api/social/comments"
import type { ProjectRow } from "@/lib/api/social/projects"
import {
  COMMENTING_LIST_WORDS,
  COMMENTING_LISTS,
  commentingListOf,
  type CommentingSearch,
} from "@/lib/content-app/commenting-search"

/**
 * A commenting block's list on the Projects dashboard (`workspace/docs/commenting.md`):
 * the dashboard's left panel, the network's lists in the middle across every
 * project, and the post on the right. The block's row picked is in the
 * address (`commenting-search.ts`), so a reload, Back and every bell notice
 * land on the same list.
 */
export function CommentingPage({
  search,
  projects,
  left,
  coverUrl,
}: {
  search: CommentingSearch
  /** Every project, from the dashboard's own read. */
  projects: ProjectRow[]
  left: React.ReactNode
  coverUrl: string | null
}) {
  const network = search.commenting
  const navigate = useNavigate()
  const router = useRouter()
  const list = commentingListOf(search)
  const words: Record<string, string> = COMMENTING_LIST_WORDS[network]

  /** Changes the address, keeping the block and whatever the patch leaves out. Sent's own list is not written down. */
  const onSearch = React.useCallback(
    (patch: { [key in keyof CommentingSearch]?: string }) =>
      void navigate({
        to: "/admin/projects",
        search: (previous: Record<string, unknown>) => {
          const next: Record<string, unknown> = { ...previous, ...patch, commenting: network }
          for (const key of Object.keys(next)) if (next[key] === undefined) delete next[key]
          if (next.list === "sent") delete next.list
          return next
        },
      }),
    [navigate, network]
  )
  const onProjectsChanged = React.useCallback(() => router.invalidate(), [router])

  // Try again on Sent puts a failed comment's words back in the box for its post. Never sent.
  const retryRead = useLoad(() => (search.retry ? loadFailedWords(search.retry) : Promise.resolve(null)), getCommentsErrorMessage, {
    keys: [search.retry ?? ""],
  })
  const retry = retryRead.data ?? null
  // The box waits for the words, so they are never lost to a box that drew empty first.
  const waitingForRetry = Boolean(search.retry) && retryRead.data === null && !retryRead.error

  // Only the projects commenting on this network (Tyler, 28 Nov 2026: "only have the block appear on project that has it turned on").
  const using = projects.filter((project) => project.commenting.includes(network))
  const pick = React.useMemo(() => ({ key: `${network}:${list}`, label: words[list] ?? "List" }), [network, list, words])

  let body: React.ReactNode = null
  if (network === "reddit") {
    body =
      waitingForRetry ? null : (
        <RedditModule
          // Afresh for each project in Filter and each Try again, so no pick or open post carries across.
          key={`${search.project ?? ""}:${search.retry ?? ""}`}
          projects={using}
          onProjectsChanged={onProjectsChanged}
          left={left}
          search={{ ...search, view: search.view as React.ComponentProps<typeof RedditModule>["search"]["view"] }}
          onSearch={onSearch}
          retry={retry}
        />
      )
  }

  // The block's lists as the header's list dropdown, on a Keywords row drawn outside the network's module.
  const listTabs = (
    <NetworkTabs
      tabs={{
        value: list,
        onValueChange: (next) => onSearch({ view: next === COMMENTING_LISTS[network][0] ? undefined : next, open: undefined, list: undefined, keyword: undefined }),
        choices: COMMENTING_LISTS[network].map((each) => ({ value: each, label: words[each] })),
      }}
    />
  )
  const pausedFor = (projectId: string) => using.find((project) => project.id === projectId)?.pausedCommenting.includes(network) ?? false
  const setProject = (projectId: string | null) => onSearch({ project: projectId ?? undefined, keyword: undefined, open: undefined })

  if (network === "x" || network === "medium" || network === "linkedin") {
    const projectId = search.project && using.some((project) => project.id === search.project) ? search.project : null
    const firstList = COMMENTING_LISTS[network][0]
    // The module's own address: its `tab` is the block's list.
    // Afresh for each project in Filter, so no pick or open post carries across.
    const moduleKey = projectId ?? ""
    const moduleProps = {
      side: "commenting" as const,
      projectId,
      projects: using,
      onProject: setProject,
      onKeywords: () => onSearch({ view: "keywords", open: undefined, list: undefined, keyword: undefined }),
      left,
      dialogs: null,
      onSearch: (patch: { tab?: string; open?: string; list?: "failed"; window?: "jobs" | "ideas"; keyword?: string }) => {
        const { tab, ...rest } = patch
        onSearch({ ...rest, ...("tab" in patch ? { view: tab && tab !== firstList ? tab : undefined } : {}) })
      },
      onProjectChanged: onProjectsChanged,
    }
    const moduleSearch = {
      open: search.open,
      list: search.list,
      window: search.window === "jobs" || search.window === "ideas" ? search.window : undefined,
      keyword: search.keyword,
    }
    // Each network's own keywords, read and changed through its own endpoints.
    const keywordsProps = {
      projects: using,
      projectId,
      pausedFor,
      onProjectsChanged,
      left,
      header: {
        tabs: listTabs,
        filter: <CommentingFilter network={network} projects={using} project={projectId ?? undefined} keywords={null} keyword={undefined} onChange={(patch) => setProject(patch.project ?? null)} />,
      },
      openId: search.open ?? null,
      onOpen: (id: string | null) => onSearch({ open: id ?? undefined }),
      onShowPosts: (keywordId: string, project: string) => onSearch({ view: undefined, open: undefined, keyword: keywordId, project }),
      jobsOpen: search.window === "jobs",
      onCloseJobs: () => onSearch({ window: undefined }),
    }
    // One project's commenting pause, at the foot of the keywords dropdown, while Filter shows one project.
    const pause = projectId
      ? {
          networkName: NETWORK_NAMES[network],
          paused: pausedFor(projectId),
          onToggle: async (paused: boolean) => {
            try {
              await pauseProjectCommenting(projectId, network, paused)
              await onProjectsChanged()
            } catch (error) {
              showErrorToast(getNetworkErrorMessage(error))
            }
          },
        }
      : null
    body =
      list === "keywords" ? (
        network === "x" ? (
          <ModuleKeywordsList keywords={X_KEYWORDS} {...keywordsProps} />
        ) : network === "medium" ? (
          <ModuleKeywordsList keywords={MEDIUM_KEYWORDS} {...keywordsProps} />
        ) : (
          <ModuleKeywordsList keywords={LINKEDIN_KEYWORDS} {...keywordsProps} />
        )
      ) : (
        <CommentingPauseContext.Provider value={pause}>
          {network === "x" ? (
            <XModule key={moduleKey} {...moduleProps} search={{ ...moduleSearch, tab: (X_COMMENT_VIEWS as readonly string[]).includes(list) ? (list as XView) : undefined }} />
          ) : network === "medium" ? (
            <MediumModule key={moduleKey} {...moduleProps} search={{ ...moduleSearch, tab: (MEDIUM_COMMENT_VIEWS as readonly string[]).includes(list) ? (list as MediumView) : undefined }} />
          ) : (
            <LinkedinModule key={moduleKey} {...moduleProps} search={{ ...moduleSearch, tab: (LINKEDIN_COMMENT_VIEWS as readonly string[]).includes(list) ? (list as LinkedinView) : undefined }} />
          )}
        </CommentingPauseContext.Provider>
      )
  }

  return (
    <RightCoverProvider value={coverUrl}>
      <ProjectColumnsPick.Provider value={pick}>
        {/* The network's lists are tabs first in the middle header, with no dropdown (`network-panes.tsx`). */}
        <CommentingTabsProvider value={true}>{body}</CommentingTabsProvider>
      </ProjectColumnsPick.Provider>
    </RightCoverProvider>
  )
}
