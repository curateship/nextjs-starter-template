import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import { LayersIcon, PlayIcon } from "lucide-react"

import type { CrmFrame } from "@/components/crm/crm-frame"
import { AccountsSection } from "@/components/social/projects-dashboard/accounts-section"
import { VoicesSection } from "@/components/social/projects-dashboard/voices-section"
import type { ProjectAssetKind } from "@/lib/social/project-address"
import { AssetsSection } from "@/components/video-assets/assets-section"
import { FlowProjectPane } from "@/components/video-flow/flow-section"
import { RunFlowPopover } from "@/components/video-flow/run-flow-popover"
import { ProjectColumns } from "@/components/social/projects/project-columns"
import { IconChoiceMenu } from "@/components/content-app/content-kind-menu"
import { HeaderChoice, ListHeader } from "@/components/content-app/list-header"
import { ProjectTabs } from "@/components/content-app/project-tabs"
import { ProjectMenuButton, SHRINKING_MENU } from "@/components/content-app/project-top"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { ViewMenu } from "@/components/shared/view-menu"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { loadProjectRows } from "@/lib/api/social/projects"
import { getRedditAccountsErrorMessage, loadRedditAccounts } from "@/lib/api/social/reddit-accounts"
import { getVoiceErrorMessage, loadVoices } from "@/lib/api/social/voices"
import { useLoad } from "@/lib/hooks/use-load"
import { NETWORK_ICONS } from "@/lib/social/network-icons"
import { NETWORK_NAMES, type Network } from "@/lib/social/networks"
import type { AccountsFilter } from "@/lib/social/projects-dashboard-search"
import { ASSET_KINDS, assetKindLabel, type AssetKind } from "@/lib/video/assets"
import { flowSearchOfProject } from "@/lib/video/flow/flow-place"
import { cn } from "@/lib/utils"

/** Set by the Commenting block's lists (`commenting-page.tsx`), where a network's lists are tabs. */
const CommentingTabsContext = React.createContext(false)
export const CommentingTabsProvider = CommentingTabsContext.Provider

/**
 * A network's own tabs on a project's page, with Voices and Accounts after
 * them, as the shell's dropdown of which list shows. The one header a
 * project's middle has starts with the project's controls, so a row of tabs
 * after them had no room (Tyler, 27 Nov 2026: "Lets put them all in the top
 * header so we have just one header. The tabs can now be either dropdowns or
 * filter").
 */
export function NetworkTabs({
  tabs,
}: {
  tabs: { value: string; onValueChange: (next: string) => void; choices: Array<{ value: string; label: string; count?: number }> }
}) {
  // A network's lists opened from the Commenting block: tabs first in the header, with no dropdown
  // (Tyler, 28 Nov 2026: "all the existing links now will be tabs here", "We dont need this dropdown
  // when we have the tabs"). In a header under 768px wide, as on a phone, six tabs cannot fit beside
  // the buttons, so the same lists are the dropdown there, in the tabs' place.
  const asTabs = React.useContext(CommentingTabsContext)
  if (asTabs) {
    return (
      <>
        {/* The header's full 56px, so the tab line sits on its divider; the row keeps its own margins out. */}
        <span className="-my-3 hidden h-14 min-w-0 shrink-[10] overflow-x-auto overflow-y-hidden [scrollbar-width:none] @3xl:flex [&>*]:my-0">
          <ProjectTabs value={tabs.value} onValueChange={tabs.onValueChange} choices={tabs.choices} />
        </span>
        <span className={cn(SHRINKING_MENU, "@3xl:hidden")}>
          <ViewMenu label="Which list" value={tabs.value} onValueChange={tabs.onValueChange} choices={tabs.choices} />
        </span>
      </>
    )
  }
  // Gives way when the header is full, cutting its words short, so the buttons at the end keep their place.
  // Drawn after the search icon of the header it sits in (`HeaderChoice`), wherever the module puts it.
  return (
    <HeaderChoice>
      <span className={SHRINKING_MENU}>
        <ViewMenu label="Which list" value={tabs.value} onValueChange={tabs.onValueChange} choices={tabs.choices} />
      </span>
    </HeaderChoice>
  )
}

/**
 * Accounts, Assets and Flow, tabs of a project's page beside Content and
 * Promote (Tyler, 28 Nov 2026: "voice and accounts moved here as tabs").
 * Until then each was a choice at the end of every network's list dropdown
 * on Promote.
 *
 * - **Accounts:** this project's accounts, every network's, with a network
 *   dropdown after the search icon to show one network's; New account puts
 *   the account in this project.
 * - **Assets:** the actors and their extras, every one, shared by every
 *   project (Tyler, 28 Nov 2026: "Merge actor to project. Change "Actor" to
 *   "Assets" ... put the assets tab here"), with a dropdown of the five
 *   kinds after the search icon, and Voices last in it (Tyler, 30 Nov 2026:
 *   "for projects. move voice into assets"): every voice, the list and the
 *   voice on the right, as its own tab showed them.
 * - **Flow:** the runs started from this project or saved into it, with Run
 *   a flow in the header and a run's steps in place of the table (Tyler,
 *   28 Nov 2026: "merge flow to projects", "This project's runs").
 * - **The address** holds `pane=accounts|assets|flow`, with Accounts'
 *   filters and `platform` for its network, `asset` for Assets' kind or
 *   `voices`, and
 *   `run` and `step` for Flow's open run.
 *
 * A guest has none of them: voices, accounts, assets and runs are the owner's.
 */
type ProjectPane = "accounts" | "assets" | "flow"

export function ProjectPaneColumns({
  pane,
  projectId,
  networks,
  search,
  onPlatform,
  onAsset,
  lead,
  left,
  dialogs,
}: {
  pane: ProjectPane
  projectId: string
  /** The project's networks, which Accounts' network dropdown offers. */
  networks: Network[]
  /** What the pane's list keeps in the address. */
  search: AccountsFilter & { q?: string; open?: string; platform?: Network; asset?: ProjectAssetKind; run?: string; step?: string }
  onPlatform: (platform: Network | undefined) => void
  /** Assets: another kind, or Voices, picked in its dropdown. */
  onAsset: (asset: ProjectAssetKind | undefined) => void
  /** What the one header starts with: the reopen button and the project's controls. */
  lead: React.ReactNode
  left: React.ReactNode
  dialogs: React.ReactNode
}) {
  const frame: CrmFrame = (panels) => (
    <ProjectColumns
      left={left}
      middle={panels.middle}
      right={panels.right?.content ?? null}
      rightOpen={Boolean(panels.showRightFor)}
      rightId={panels.showRightFor}
      rightLabel={panels.right?.showLabel ?? ""}
      reopenInHeader
    >
      {dialogs}
      {panels.windows}
    </ProjectColumns>
  )
  if (pane === "flow") return <FlowPane projectId={projectId} search={search} lead={lead} frame={frame} />
  if (pane === "assets") {
    // The kind dropdown after the search icon, as Accounts' network dropdown sits.
    const kind: AssetKind | "voices" = search.asset ?? "actors"
    const tabs = (
      <>
        {lead}
        <HeaderChoice>
          <span className={SHRINKING_MENU}>
            <ViewMenu
              label="Which assets"
              value={kind}
              onValueChange={(next) => onAsset(next === "actors" ? undefined : (next as ProjectAssetKind))}
              choices={[...ASSET_KINDS.map((each) => ({ value: each, label: assetKindLabel(each) })), { value: "voices", label: "Voices" }]}
            />
          </span>
        </HeaderChoice>
      </>
    )
    if (kind === "voices") return <VoicesPane search={search} tabs={tabs} frame={frame} />
    return <AssetsSection kind={kind} search={search} tabs={tabs} frame={frame} />
  }
  // The network dropdown after the search icon, as every list's own dropdown sits (`HeaderChoice`).
  // Each network with its logo, so on a phone the dropdown is the logo alone, as Promote's network dropdown is;
  // its words read "All …" there (Polish/07 Part 23).
  const choices = [
    { value: ALL_NETWORKS, label: "All networks", icon: LayersIcon },
    ...networks.map((network) => ({ value: network, label: NETWORK_NAMES[network], icon: NETWORK_ICONS[network] })),
  ]
  const tabs = (
    <>
      {lead}
      <HeaderChoice>
        <IconChoiceMenu
          label="Which network"
          value={search.platform ?? ALL_NETWORKS}
          onPick={(next) => onPlatform(next === ALL_NETWORKS ? undefined : (next as Network))}
          choices={choices}
        />
      </HeaderChoice>
    </>
  )
  return <AccountsPane projectId={projectId} search={search} tabs={tabs} frame={frame} />
}

/** The project's Flow tab, with Run a flow as its header's button. */
function FlowPane({
  projectId,
  search,
  lead,
  frame,
}: {
  projectId: string
  search: { q?: string; open?: string; run?: string; step?: string }
  lead: React.ReactNode
  frame: CrmFrame
}) {
  const navigate = useNavigate()
  const [open, setOpen] = React.useState(false)
  const runFlow = (
    <RunFlowPopover
      projectId={projectId}
      open={open}
      onOpenChange={setOpen}
      onStarted={(runId) => navigate({ to: "/admin/projects/$projectId", params: { projectId }, search: { pane: "flow", run: runId } })}
    >
      <DashboardToolbarButton type="button" aria-label="Run a flow" aria-expanded={open} onClick={() => setOpen((was) => !was)}>
        <PlayIcon className="size-4" />
        <span className="@max-3xl:sr-only">Run a flow</span>
      </DashboardToolbarButton>
    </RunFlowPopover>
  )
  return (
    <FlowProjectPane
      projectId={projectId}
      search={flowSearchOfProject(search)}
      lead={lead}
      end={<ProjectMenuButton />}
      runFlow={runFlow}
      frame={frame}
    />
  )
}

/** Accounts' network dropdown's first choice, every network. */
const ALL_NETWORKS = "all"

/** The middle while the pane's rows are read, or what went wrong, under the network's tabs. */
function Waiting({ tabs, label, error, onRetry }: { tabs: React.ReactNode; label: string; error: string | null; onRetry: () => void }) {
  return (
    <div className="@container flex h-full min-h-0 flex-col overflow-hidden bg-card">
      <ListHeader tabs={tabs} search={null} massSelect={null} menuLabel="More" />
      {error ? <ErrorRow message={error} onRetry={onRetry} className="p-4" /> : <LoadingRow label={label} />}
    </div>
  )
}

function VoicesPane({ search, tabs, frame }: { search: { q?: string; open?: string }; tabs: React.ReactNode; frame: CrmFrame }) {
  const read = useLoad(loadVoices, getVoiceErrorMessage, { remember: "content-network-voices" })
  const { setData } = read
  const reread = React.useCallback(async () => setData(await loadVoices()), [setData])
  if (!read.data) {
    return frame({
      ids: [],
      middle: <Waiting tabs={tabs} label="Reading your voices" error={read.error} onRetry={read.retry} />,
      right: { label: "Voice", showLabel: "Show the voice", content: <LoadingRow label="Reading your voices" /> },
    })
  }
  return <VoicesSection voices={read.data} search={search} frame={frame} tabs={tabs} onChanged={reread} />
}

function AccountsPane({
  projectId,
  search,
  tabs,
  frame,
}: {
  projectId: string
  search: AccountsFilter & { q?: string; open?: string; platform?: Network }
  tabs: React.ReactNode
  frame: CrmFrame
}) {
  const read = useLoad(
    async () => {
      const [page, projects] = await Promise.all([loadRedditAccounts(false), loadProjectRows()])
      return { page, projects: projects.map((project) => ({ id: project.id, name: project.name })) }
    },
    getRedditAccountsErrorMessage,
    { remember: "content-network-accounts" }
  )
  if (!read.data) {
    return frame({
      ids: [],
      middle: <Waiting tabs={tabs} label="Reading this project's accounts" error={read.error} onRetry={read.retry} />,
      right: { label: "Account", showLabel: "Show the account", content: <LoadingRow label="Reading this project's accounts" /> },
    })
  }
  return (
    <AccountsSection
      initial={read.data.page}
      projects={read.data.projects}
      search={search}
      projectId={projectId}
      frame={frame}
      tabs={tabs}
    />
  )
}
