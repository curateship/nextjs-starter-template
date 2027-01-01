import * as React from "react"
import { useNavigate, useRouter } from "@tanstack/react-router"

import { ProjectColumnsPick } from "@/components/social/projects/project-columns-pick"
import { type CommentingPatch, RedditModule } from "@/components/social/reddit/reddit-module"
import { CommentingModule } from "@/components/social/commenting/commenting-module"
import { LINKEDIN_COMMENTING } from "@/components/social/linkedin/linkedin-commenting"
import { MEDIUM_COMMENTING } from "@/components/social/medium/medium-commenting"
import { X_COMMENTING } from "@/components/social/x/x-commenting"
import { ModuleKeywordsList } from "@/components/content-app/module-keywords-list"
import { LINKEDIN_KEYWORDS, MEDIUM_KEYWORDS, X_KEYWORDS } from "@/components/content-app/commenting-keyword-networks"
import { CommentingFilter } from "@/components/content-app/commenting-filter"
import { ProjectFrame } from "@/components/social/projects/project-frame"
import { ProjectNamesProvider } from "@/components/social/project-names"
import { CommentingTabsProvider, NetworkTabs } from "@/components/content-app/network-panes"
import { RightCoverProvider } from "@/components/shared/notes/page-cover"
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

  /** Changes the address, keeping the block and whatever the patch leaves out. */
  const onSearch = React.useCallback(
    (patch: CommentingPatch) =>
      void navigate({
        to: "/admin/projects",
        search: (previous: Record<string, unknown>) => {
          const next: Record<string, unknown> = { ...previous, ...patch, commenting: network }
          for (const key of Object.keys(next)) if (next[key] === undefined) delete next[key]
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

  // The block's lists as the header's list dropdown, on a Keywords row drawn outside the network's module.
  const listTabs = (
    <NetworkTabs
      tabs={{
        value: list,
        onValueChange: (next) => onSearch({ view: next === COMMENTING_LISTS[network][0] ? undefined : next, open: undefined, page: undefined, q: undefined, list: undefined, keyword: undefined }),
        choices: COMMENTING_LISTS[network].map((each) => ({ value: each, label: words[each] })),
      }}
    />
  )
  const pausedFor = (projectId: string) => using.find((project) => project.id === projectId)?.pausedCommenting.includes(network) ?? false
  const setProject = (projectId: string | null) => onSearch({ project: projectId ?? undefined, keyword: undefined, open: undefined, page: undefined })
  const listSearch = { q: search.q, open: search.open, page: search.page, size: search.size }
  let body: React.ReactNode = null

  if (network === "reddit") {
    body = (
      <ProjectFrame section={`reddit:${list}`} recordLabel="Show the post and your comment" left={left} dialogs={null} linked={search.open}>
        {(frame) =>
          waitingForRetry ? null : (
            <RedditModule
              // Afresh for each project in Filter and each Try again, so no account picked or box filled in carries across.
              key={`${search.project ?? ""}:${search.retry ?? ""}`}
              projects={using}
              onProjectsChanged={onProjectsChanged}
              frame={frame}
              search={search}
              onSearch={onSearch}
              retry={retry}
            />
          )
        }
      </ProjectFrame>
    )
  }

  if (network === "x" || network === "medium" || network === "linkedin") {
    const projectId = search.project && using.some((project) => project.id === search.project) ? search.project : null
    // Afresh for each project in Filter, so no pick or open post carries across.
    const moduleKey = projectId ?? ""
    const shared = { list, projects: using, projectId, search, onSearch, onProjectsChanged }
    // Each network's own keywords, read and changed through its own endpoints.
    const keywordsProps = {
      projects: using,
      projectId,
      pausedFor,
      onProjectsChanged,
      tabs: listTabs,
      filter: <CommentingFilter network={network} projects={using} project={projectId ?? undefined} keywords={null} keyword={undefined} onChange={(patch) => setProject(patch.project ?? null)} />,
      search: listSearch,
      onShowPosts: (keywordId: string, project: string) => onSearch({ view: undefined, open: undefined, page: undefined, q: undefined, keyword: keywordId, project }),
      jobsOpen: search.window === "jobs",
      onCloseJobs: () => onSearch({ window: undefined }),
    }
    body =
      list === "keywords" ? (
        <ProjectNamesProvider value={!projectId}>
          <ProjectFrame section={`${network}:keywords`} recordLabel="Show the keyword" left={left} dialogs={null} linked={search.open}>
            {(frame) =>
              network === "x" ? (
                <ModuleKeywordsList keywords={X_KEYWORDS} {...keywordsProps} frame={frame} />
              ) : network === "medium" ? (
                <ModuleKeywordsList keywords={MEDIUM_KEYWORDS} {...keywordsProps} frame={frame} />
              ) : (
                <ModuleKeywordsList keywords={LINKEDIN_KEYWORDS} {...keywordsProps} frame={frame} />
              )
            }
          </ProjectFrame>
        </ProjectNamesProvider>
      ) : (
        <ProjectFrame section={`${network}:${list}`} recordLabel="Show the open record" left={left} dialogs={null} linked={search.open}>
          {(frame) =>
            network === "x" ? (
              <CommentingModule key={moduleKey} def={X_COMMENTING} {...shared} frame={frame} />
            ) : network === "medium" ? (
              <CommentingModule key={moduleKey} def={MEDIUM_COMMENTING} {...shared} frame={frame} />
            ) : (
              <CommentingModule key={moduleKey} def={LINKEDIN_COMMENTING} {...shared} frame={frame} />
            )
          }
        </ProjectFrame>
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
