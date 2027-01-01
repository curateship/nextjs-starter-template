import type * as React from "react"
import { PauseIcon } from "lucide-react"

import { NetworkTabs } from "@/components/content-app/network-panes"
import { ProjectMenuButton, ProjectSubChoice, type ProjectMenuMore } from "@/components/content-app/project-top"
import type { CrmFrame } from "@/components/crm/crm-frame"
import { DashboardCardHeader } from "@/components/shared/dashboard-card-header"
import { ProjectFrame } from "@/components/social/projects/project-frame"
import { ProjectHeaderLead } from "@/components/social/projects/project-header-lead"
import { JobsDropdown } from "@/components/social/reddit/jobs-window"
import { ErrorRow } from "@/components/ui/error-row"
import type { ProjectSearch } from "@/lib/social/project-address"

/** What a network's own posts keep in the address of a project's page. */
export type OwnPostsSearch = { q?: string; open?: string; page?: number; size?: number; window?: "jobs" }
export type OwnPostsPatch = { tab?: ProjectSearch["tab"]; open?: string; list?: "failed"; window?: "jobs"; q?: string; page?: number }

/**
 * X's, LinkedIn's and Medium's own posts on a project's page: the project's
 * left panel, the network's lists in the header, and Jobs in the project's ⋮,
 * the same on all three. A guest sent from Project works none of them.
 */
export function OwnPostsFrame<Tab extends NonNullable<ProjectSearch["tab"]>>({
  name,
  tab,
  choices,
  guest,
  left,
  dialogs,
  search,
  onSearch,
  jobs,
  paused,
  viewError,
  refresh,
  children,
}: {
  /** "X", "LinkedIn". */
  name: string
  tab: Tab
  choices: { value: Tab; label: string; count?: number }[]
  guest: boolean
  left: React.ReactNode
  dialogs: React.ReactNode
  search: OwnPostsSearch
  onSearch: (patch: OwnPostsPatch) => void
  jobs: { queued: number; running: number } | null
  paused: boolean
  viewError: string | null
  refresh: () => Promise<void>
  children: (frame: CrmFrame, header: { tabs: React.ReactNode; jobs: NonNullable<ProjectMenuMore["jobs"]>; notice: React.ReactNode }) => React.ReactNode
}) {
  const header = {
    tabs: (
      <>
        <ProjectHeaderLead />
        <NetworkTabs tabs={{ value: tab, onValueChange: (next) => onSearch({ tab: next as Tab, open: undefined, q: undefined, page: undefined }), choices }} />
      </>
    ),
    jobs: { waiting: jobs ? jobs.queued + jobs.running : 0, onOpen: () => onSearch({ window: "jobs" }) },
    notice: viewError ? (
      <ErrorRow message={`${name} could not be read. ${viewError}`} onRetry={() => void refresh()} />
    ) : paused ? (
      <span className="flex items-start gap-2">
        <PauseIcon className="mt-px size-3.5 shrink-0" aria-hidden="true" />
        {name} is paused on this project. Nothing is sent or warmed up until it is resumed in the project&apos;s ⋮, under Networks.
      </span>
    ) : undefined,
  }
  return (
    <ProjectFrame
      section={tab}
      recordLabel="Show the accounts"
      left={left}
      linked={search.open}
      dialogs={
        <>
          {dialogs}
          <JobsDropdown
            open={search.window === "jobs" && !guest}
            onClose={() => {
              onSearch({ window: undefined })
              void refresh()
            }}
          />
        </>
      }
    >
      {(frame) =>
        guest
          ? frame({
              ids: [],
              showMiddleFor: tab,
              showRightFor: undefined,
              right: null,
              middle: (
                <div className="flex min-h-0 flex-1 flex-col">
                  <DashboardCardHeader className="gap-2">
                    <ProjectHeaderLead />
                    <span className="flex-1" />
                    <ProjectSubChoice />
                    <ProjectMenuButton />
                  </DashboardCardHeader>
                  <p className="p-4 text-sm text-muted-foreground">{name} is worked by the project&apos;s owner. Pick another network at the top.</p>
                </div>
              ),
            })
          : children(frame, header)
      }
    </ProjectFrame>
  )
}
