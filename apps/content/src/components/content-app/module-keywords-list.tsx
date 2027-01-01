import * as React from "react"

import { CommentingKeywordsList, type CommentingKeyword, type CommentingKeywordChanges } from "@/components/content-app/commenting-keywords"
import { type KeywordForm, NewModuleKeyword, type NewKeywordOpen } from "@/components/content-app/new-keyword"
import type { CrmFrame } from "@/components/crm/crm-frame"
import { JobsDropdown } from "@/components/social/reddit/jobs-window"
import { pauseProjectCommenting } from "@/lib/api/social/projects"
import type { ScopeProject } from "@/lib/content-app/every-project"
import { useOpenRecord } from "@/lib/nav/list-search"
import type { CommentingNetwork } from "@/lib/social/sides"
import { showErrorToast } from "@/lib/toast/error-toast"

/**
 * The Keywords tab of X's, Medium's and LinkedIn's lists (Part 24): each
 * project's keywords read with its module (`loadXModule` and the like), side
 * by side, through the list every commenting block shares
 * (`commenting-keywords.tsx`). Each network hands in how to read, word and
 * change its keywords, and what its New keyword asks
 * (`commenting-keyword-networks.ts`).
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
  change: Omit<CommentingKeywordChanges, "pause">
  message: (error: unknown) => string
  form: KeywordForm
  /** Saves a new one. `refused`: why it is saved but not searched yet. */
  save: (input: { projectId: string; kind: string; value: string; mark: string }) => Promise<{ id: string; refused: string | null }>
}

/** New keyword for one network, on its Keywords and on its To look at. */
export function NewKeywordOf({
  keywords: network,
  projects,
  projectId,
  onAdded,
  ...dropdown
}: NewKeywordOpen & {
  keywords: Pick<ModuleKeywords<{ id: string }>, "form" | "save" | "message">
  projects: readonly { id: string; name: string }[]
  /** Filter's project, which the keyword goes in; null asks for one. */
  projectId: string | null
  onAdded: (id: string) => Promise<unknown>
}) {
  return (
    <NewModuleKeyword
      {...dropdown}
      form={network.form}
      projects={projectId ? null : projects}
      onAdd={async ({ projectId: picked, ...input }) => {
        const into = projectId ?? picked
        if (!into) return false
        try {
          const saved = await network.save({ projectId: into, ...input })
          await onAdded(saved.id)
          if (saved.refused) showErrorToast(`Saved, but not searched yet. ${saved.refused}`)
          return true
        } catch (error) {
          showErrorToast(network.message(error))
          return false
        }
      }}
    />
  )
}

export function ModuleKeywordsList<Keyword extends { id: string }>({
  keywords: network,
  projects,
  projectId,
  pausedFor,
  onProjectsChanged,
  frame,
  tabs,
  filter,
  search,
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
  frame: CrmFrame
  tabs: React.ReactNode
  filter: React.ReactNode
  search: { q?: string; open?: string; page?: number; size?: number }
  onShowPosts: (keywordId: string, projectId: string) => void
  jobsOpen: boolean
  onCloseJobs: () => void
}) {
  const scope = React.useMemo(() => (projectId ? projects.filter((project) => project.id === projectId) : projects), [projectId, projects])
  const scopeKey = scope.map((project) => project.id).join(",")
  const [read, setRead] = React.useState<{ key: string; rows: CommentingKeyword[]; programRunning: boolean } | null>(null)
  const open = useOpenRecord()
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

  const current = read?.key === scopeKey ? read : null
  return (
    <CommentingKeywordsList
      network={network.name}
      frame={frame}
      tabs={tabs}
      filter={filter}
      search={search}
      keywords={current?.rows ?? []}
      loading={!current}
      stalled={current ? !current.programRunning : false}
      newKeyword={(dropdown) => (
        <NewKeywordOf
          {...dropdown}
          keywords={network}
          projects={projects}
          projectId={projectId}
          onAdded={async (id) => {
            await refresh()
            open(id)
          }}
        />
      )}
      onShowPosts={(keyword) => onShowPosts(keyword.id, keyword.projectId)}
      pausedFor={pausedFor}
      changes={{
        ...network.change,
        pause: async (id, paused) => {
          await pauseProjectCommenting(id, network.network, paused)
          await onProjectsChanged()
        },
      }}
      refresh={refresh}
      describeError={message}
      windows={
        <JobsDropdown
          open={jobsOpen}
          onClose={() => {
            onCloseJobs()
            void refresh()
          }}
        />
      }
    />
  )
}
