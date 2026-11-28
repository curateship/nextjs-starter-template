import * as React from "react"

import { CommentingKeywordsList, type CommentingKeyword } from "@/components/content-app/commenting-keywords"
import { JobsWindow } from "@/components/social/reddit/jobs-window"
import { getNetworkErrorMessage, pauseProjectCommenting } from "@/lib/api/social/projects"
import type { ScopeProject } from "@/lib/content-app/every-project"
import type { CommentingNetwork } from "@/lib/social/sides"
import { showErrorToast } from "@/lib/toast/error-toast"

/**
 * The Keywords row of X's, Medium's and LinkedIn's blocks (Part 24): each
 * project's keywords read with its module (`loadXModule` and the like), side
 * by side, through the list every commenting block shares
 * (`commenting-keywords.tsx`). Each network hands in how to read, word and
 * change its keywords, and its own add form.
 */

/** What one network's keywords need, read and changed through its own endpoints. */
export type ModuleKeywords<Keyword extends { id: string }> = {
  network: CommentingNetwork
  /** "X", "Medium". */
  name: string
  /** One project's keywords, and whether the browser program is up. */
  read: (projectId: string) => Promise<{ keywords: Keyword[]; programRunning: boolean }>
  /** A keyword as the shared list shows it, without its project, which the list adds. */
  row: (keyword: Keyword) => Omit<CommentingKeyword, "projectId" | "projectName">
  change: {
    run: (id: string) => Promise<unknown>
    switch: (id: string, enabled: boolean) => Promise<unknown>
    mark: (id: string, mark: string) => Promise<unknown>
    bell: (id: string, on: boolean) => Promise<unknown>
    remove: (id: string) => Promise<unknown>
  }
  message: (error: unknown) => string
  /** The network's add form: asks the project first while `projects` is given; saved, it calls `added` with the keyword's id. */
  addForm: (projects: ScopeProject[] | null, projectId: string | null, added: (id: string) => Promise<void>, close: () => void) => React.ReactNode
}

export function ModuleKeywordsList<Keyword extends { id: string }>({
  keywords: network,
  projects,
  projectId,
  pausedFor,
  onProjectsChanged,
  left,
  header,
  openId,
  onOpen,
  onShowPosts,
  jobsOpen,
  onCloseJobs,
}: {
  keywords: ModuleKeywords<Keyword>
  /** Every project using the network. */
  projects: ScopeProject[]
  /** Filter's project, or null for every project's keywords. */
  projectId: string | null
  pausedFor: (projectId: string) => boolean
  onProjectsChanged: () => Promise<void>
  left: React.ReactNode
  header: { tabs: React.ReactNode; filter: React.ReactNode }
  openId: string | null
  onOpen: (id: string | null) => void
  onShowPosts: (keywordId: string, projectId: string) => void
  jobsOpen: boolean
  onCloseJobs: () => void
}) {
  const scope = React.useMemo(() => (projectId ? projects.filter((project) => project.id === projectId) : projects), [projectId, projects])
  const scopeKey = scope.map((project) => project.id).join(",")
  const [read, setRead] = React.useState<{ key: string; rows: CommentingKeyword[]; programRunning: boolean } | null>(null)
  const { read: readOne, row, message } = network
  const refresh = React.useCallback(
    (): Promise<void> =>
      Promise.all(scope.map(async (project) => ({ project, answer: await readOne(project.id) }))).then(
        (lists) =>
          setRead({
            key: scopeKey,
            rows: lists.flatMap(({ project, answer }) =>
              answer.keywords.map((keyword) => ({ ...row(keyword), projectId: project.id, projectName: project.name }))
            ),
            programRunning: lists.every(({ answer }) => answer.programRunning),
          }),
        (error: unknown) => showErrorToast(message(error))
      ),
    [message, readOne, row, scope, scopeKey]
  )
  React.useEffect(() => {
    void refresh()
  }, [refresh])

  const act = async (run: () => Promise<unknown>) => {
    try {
      await run()
      await refresh()
    } catch (error) {
      showErrorToast(message(error))
    }
  }
  const current = read?.key === scopeKey ? read : null
  return (
    <CommentingKeywordsList
      network={network.name}
      left={left}
      header={header}
      keywords={current?.rows ?? []}
      loading={!current}
      stalled={current ? !current.programRunning : false}
      addForm={(close) =>
        network.addForm(projectId ? null : projects, projectId, async (id) => {
          close()
          await refresh()
          onOpen(id)
        }, close)
      }
      openId={openId}
      onOpen={onOpen}
      actions={{
        onShowPosts: (keyword) => onShowPosts(keyword.id, keyword.projectId),
        onRun: (id) => act(() => network.change.run(id)),
        onSwitch: (id, enabled) => act(() => network.change.switch(id, enabled)),
        onMark: (id, mark) => act(() => network.change.mark(id, mark)),
        onBell: (id, on) => act(() => network.change.bell(id, on)),
        onDelete: async (id) => {
          await act(() => network.change.remove(id))
          if (openId === id) onOpen(null)
        },
        pausedFor,
        onPauseProject: async (id, paused) => {
          try {
            await pauseProjectCommenting(id, network.network, paused)
            await onProjectsChanged()
          } catch (error) {
            showErrorToast(getNetworkErrorMessage(error))
          }
        },
      }}
    >
      <JobsWindow
        open={jobsOpen}
        onClose={() => {
          onCloseJobs()
          void refresh()
        }}
      />
    </CommentingKeywordsList>
  )
}
