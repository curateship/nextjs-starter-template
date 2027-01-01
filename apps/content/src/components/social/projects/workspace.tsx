import * as React from "react"
import { useNavigate } from "@tanstack/react-router"

import { MediumPostsModule } from "@/components/social/medium/medium-module"
import type { OwnPostsPatch } from "@/components/social/own-posts/own-posts-frame"
import { AppModule } from "@/components/social/phone-apps/app-module"
import { RedditPostsModule } from "@/components/social/reddit/reddit-posts-module"
import { LinkedinPostsModule } from "@/components/social/linkedin/linkedin-module"
import { XPostsModule } from "@/components/social/x/x-module"
import { YoutubeModule } from "@/components/social/youtube/youtube-module"
import { DashboardCardHeader } from "@/components/shared/dashboard-card-header"
import type { ProjectView } from "@/lib/api/social/projects"
import { MEDIUM_POST_VIEWS } from "@/lib/social/medium/options"
import { NETWORK_ICONS } from "@/lib/social/network-icons"
import { isPhoneAppNetwork, NETWORK_NAMES, type Network } from "@/lib/social/networks"
import { COMMENT_TABS, projectTabOf, type ProjectRouteSearch, type ProjectSearch } from "@/lib/social/project-address"
import { commentingAddress } from "@/lib/content-app/commenting-search"
import { X_POST_VIEWS } from "@/lib/social/x/options"

import { ArchiveItemsPanel } from "@/components/archive/archive-items-panel"
import { projectDescriptionText } from "@/lib/social/project-description"
import { usePromoGuest } from "@/components/social/guest/guest-mode"

import { ProjectColumns } from "./project-columns"
import { ProjectFrame } from "./project-frame"
import { RightCoverProvider } from "@/components/shared/notes/page-cover"
import { ProjectHeaderLead } from "./project-header-lead"
import { ProjectColumnsPick } from "./project-columns-pick"
import { ProjectMenuButton, ProjectTopProvider, type ProjectSubChoice } from "@/components/content-app/project-top"
import { useProjectTop } from "@/components/content-app/project-top-state"
import { useProjectsLeft } from "@/components/content-app/projects-left"
import { rememberPickedProject, useSignedInUserId } from "@/lib/social/last-picked-project"
import { Button } from "@/components/ui/button"
import { ProjectPaneColumns } from "@/components/content-app/network-panes"

export type { ProjectSearch }

/** The address's tab when it is one of this side's, else none. */
function tabOf<T extends string>(tab: string | undefined, views: readonly T[]): T | undefined {
  return tab && (views as readonly string[]).includes(tab) ? (tab as T) : undefined
}

/**
 * What Voices, Accounts or Assets keeps in the address, cleared when another
 * tab's list comes back: `open` and `q` are a voice's, an account's or an
 * asset's there.
 */
const LEAVE_PANE: ProjectRouteSearch = {
  pane: undefined,
  run: undefined,
  step: undefined,
  platform: undefined,
  asset: undefined,
  open: undefined,
  q: undefined,
  show: undefined,
  status: undefined,
  importance: undefined,
  tag: undefined,
  reason: undefined,
  missing: undefined,
  page: undefined,
  size: undefined,
}

/** The middle's name on a phone for each of the project's own tabs. */
const PANE_LABELS = { accounts: "Accounts", assets: "Assets", flow: "Flow" } as const

/** Everything one network's side keeps in the address, cleared when another row is picked. */
const LEAVE_SIDE: ProjectRouteSearch = {
  ...LEAVE_PANE,
  side: undefined,
  view: undefined,
  comment: undefined,
  replies: undefined,
  window: undefined,
  list: undefined,
  tab: undefined,
  open: undefined,
  keyword: undefined,
  post: undefined,
  retry: undefined,
  newPost: undefined,
}

type WorkspaceProps = {
  initialView: ProjectView
  search: ProjectRouteSearch
  /** A failed post of your own, or a Viral draft, whose words New post opens with. */
  newPostRetryId: string | null
}

/**
 * A project's page (`workspace/docs/content-app.md`, "A project's own page"):
 * the Projects dashboard's left panel, unchanged, and the project in the
 * middle and right (Tyler, 27 Nov 2026: "When clicking on a project. I dont
 * want the left panel to change ... click project > middle and right panel
 * change > middle panel first load will be it's content archive. The middle
 * panel header would have these tabs [Content] [Research] [Promote]").
 *
 * A guest sent from Project gets no left panel, since it lists every
 * project, and the page is drawn the same way otherwise.
 */
export function ProjectsWorkspace(props: WorkspaceProps) {
  const guest = usePromoGuest()
  if (guest) return <ProjectPage {...props} left={null} rightCover={props.initialView.project.imageUrl || null} />
  return <OwnerProjectPage {...props} />
}

/** The owner's page, with the Projects dashboard's left panel and Projects picked in it. */
function OwnerProjectPage(props: WorkspaceProps) {
  // A commenting block's row pressed here opens on this project (Part 25).
  const project = props.initialView.project
  const { left, coverUrl } = useProjectsLeft({ section: "projects", project: { id: project.id, commenting: project.commentingNetworks } })
  // The Projects table shows this project on the right when you go back to it (`last-picked-project.ts`).
  const userId = useSignedInUserId()
  React.useEffect(() => rememberPickedProject(userId, project.id), [project.id, userId])
  return <ProjectPage {...props} left={left} rightCover={coverUrl} />
}

/**
 * The project in the middle and right, under its tab row (`project-top.tsx`):
 *
 * - **Content**, the plain address: All content, the project's Archive, and
 *   its videos still in the editor, with Status to show one status alone.
 * - **Research**, `/admin/projects/<id>/research`, a route of its own.
 * - **Promote**, `?network=`: a tab per network under the row, and on the
 *   network's own header the Posts / Commenting switch ("A Posts /
 *   Commenting switch"). Tyler, 14 Oct 2026: "Project first" meaning that
 *   social networks are modules ... If I click on reddit then the middle and
 *   right panel will show reddit panels." Each network shows its own posts;
 *   its commenting is the Commenting block on the Projects dashboard (`commenting.md`).
 *
 * The tab and the network are in the address (`projectTabOf`), so a reload,
 * Back and every bell notice keep them.
 */
function ProjectPage({
  initialView,
  search,
  newPostRetryId,
  left,
  rightCover,
}: WorkspaceProps & {
  /** The Projects dashboard's left panel; null on a guest's page. */
  left: React.ReactNode | null
  /** The picture the right panel carries on: the left page's cover, or a guest's project's. */
  rightCover: string | null
}) {
  const navigate = useNavigate()
  const projectId = initialView.project.id
  const [view, setView] = React.useState(initialView)

  const networks = view.project.networks
  const guest = usePromoGuest()
  const tab = projectTabOf({ ...search, newPost: newPostRetryId ?? undefined }, Boolean(guest))
  // Promote shows the networks not hidden from it; the picked one shows while hidden, and a hidden one
  // is first only when every one is.
  const shownNetworks = networks.filter((each) => !view.project.hiddenNetworks.includes(each))
  const firstShown = shownNetworks[0] ?? networks[0] ?? null
  const network = tab === "promote" ? (search.network && networks.includes(search.network) ? search.network : firstShown) : null
  // Promote shows each network's own posts alone: commenting is the Commenting block on the Projects dashboard
  // (`workspace/docs/commenting.md`), where the route sends every old commenting address, and a guest
  // has none (Tyler, 27 Nov 2026: "No commenting").
  // The middle's name on a phone, and what moving to another shows the middle again for.
  const pick = React.useMemo(
    () =>
      tab === "content"
        ? { key: "content", label: "Content" }
        : tab === "accounts" || tab === "assets" || tab === "flow"
          ? { key: tab, label: PANE_LABELS[tab] }
          : network
          ? { key: network, label: NETWORK_NAMES[network] }
          : { key: "promote", label: "Promote" },
    [tab, network]
  )

  const setSearch = React.useCallback(
    (patch: ProjectRouteSearch, options: { replace?: boolean } = {}) =>
      void navigate({
        to: ".",
        replace: options.replace,
        search: (previous: Record<string, unknown>) => {
          // Anything but a pane's own pick leaves Voices or Accounts, as a network's own tab does.
          const leaving = previous.pane && !("pane" in patch) ? LEAVE_PANE : {}
          const next: Record<string, unknown> = { ...previous, ...leaving, ...patch }
          for (const key of Object.keys(next)) if (next[key] === undefined) delete next[key]
          return next
        },
      }),
    [navigate]
  )

  // X's, Medium's and LinkedIn's own posts always name their tab: an address with an `open` and no tab is an
  // old link to somebody else's post, which the route sends to Commenting (`sideOf`).
  const ownTab = network === "x" || network === "linkedin" ? "posts" : network === "medium" ? "articles" : null
  const unnamed = Boolean(search.network && ownTab && !search.tab)
  React.useEffect(() => {
    if (unnamed && ownTab) setSearch({ tab: ownTab }, { replace: true })
  }, [ownTab, setSearch, unnamed])

  // The tab's own choice, a dropdown after the project's tabs: on Promote the network, named alone,
  // "Reddit" (Part 22; `networkChoices`). Content has none: its one dropdown, All content to Drafts,
  // is in its lists' own headers (`ContentKindMenu`).
  const sub: ProjectSubChoice | null =
    tab === "content"
      ? null
      : network
        ? {
            label: "Which network",
            value: network,
            choices: networkChoices(view, network),
            // Each network comes back on the list and post it was left on (coming-back.md).
            onChange: (next: string) => {
              const kept = placeFor(`promote:${next}`)
              if (kept) void navigate({ to: ".", search: kept })
              else setSearch({ ...LEAVE_SIDE, network: next as Network })
            },
          }
        : null
  const { top, dialogs, refreshView, openNetworks, placeFor } = useProjectTop({ view, onView: setView, tab, sub, network })


  const framed = (node: React.ReactNode) => (
    <ProjectTopProvider value={top}>
      {/* The right panels carry on the left panel's cover, as on every three-panel dashboard. */}
      <RightCoverProvider value={rightCover}>
        <ProjectColumnsPick.Provider value={pick}>
          {node}
        </ProjectColumnsPick.Provider>
      </RightCoverProvider>
    </ProjectTopProvider>
  )

  // Accounts, Assets and Flow, tabs of their own beside Promote (Tyler, 28 Nov 2026: "voice and accounts moved
  // here as tabs", then "put the assets tab here", then "merge flow to projects"; Voices is a choice of Assets'
  // dropdown since 30 Nov); `projectTabOf` gives a guest none of them.
  if (tab === "accounts" || tab === "assets" || tab === "flow") {
    return framed(
      <ProjectPaneColumns
        key={tab}
        pane={tab}
        projectId={projectId}
        networks={networks}
        search={{
          q: search.q,
          open: search.open,
          show: search.show,
          status: search.status,
          importance: search.importance,
          tag: search.tag,
          reason: search.reason,
          missing: search.missing,
          page: search.page,
          size: search.size,
          platform: search.platform,
          asset: search.asset,
          run: search.run,
          step: search.step,
        }}
        onPlatform={(platform) => setSearch({ pane: "accounts", platform, open: undefined, page: undefined })}
        onAsset={(asset) => setSearch({ pane: "assets", asset, open: undefined, q: undefined, page: undefined })}
        lead={<ProjectHeaderLead />}
        left={left}
        dialogs={dialogs}
      />
    )
  }

  if (tab === "content") {
    return framed(
      <ProjectFrame section="content" recordLabel="Show the item" left={left} dialogs={dialogs} linked={search.open}>
        {(frame) => (
          <ArchiveItemsPanel
            key={projectId}
            projectId={projectId}
            projectName={view.project.name}
            // A guest from Project sees and posts its items, with nothing to manage (part 33).
            canManage={!guest}
            showDrafts={!guest}
            description={projectDescriptionText(view.project.descriptionPage)}
            search={search}
            frame={frame}
          />
        )}
      </ProjectFrame>
    )
  }

  // What a network's own lists keep: the search, the page and the open row, where an older link says `comment`.
  const listKeys = { q: search.q, page: search.page, size: search.size, open: search.open ?? search.comment }
  // Only YouTube has a Templates window; every other module knows the Jobs window alone.
  const jobsWindow = search.window === "jobs" ? "jobs" : undefined

  if (network && isPhoneAppNetwork(network)) {
    return framed(
      <AppModule
        // Keyed by the network, so moving between Instagram and TikTok starts
        // afresh rather than showing one's posts under the other.
        key={network}
        network={network}
        projectId={projectId}
        left={left}
        dialogs={dialogs}
        search={{ view: search.view === "comments" ? "comments" : undefined, ...listKeys, window: jobsWindow }}
        onSearch={setSearch}
      />
    )
  }

  if (network === "youtube") {
    return framed(
      <YoutubeModule
        projectId={projectId}
        newPostItemId={newPostRetryId}
        left={left}
        dialogs={dialogs}
        search={{ view: search.view === "comments" ? "comments" : undefined, ...listKeys, window: search.window }}
        onSearch={setSearch}
      />
    )
  }

  /**
   * A module's address change on its Posts. A commenting list it links to,
   * as a quote post's reply does from X's Posts, is the network's lists from the Commenting block on
   * the Projects dashboard, with this project in Filter.
   */
  function moduleSearch(on: "medium" | "x" | "linkedin") {
    return (patch: OwnPostsPatch) => {
      if (patch.tab && COMMENT_TABS[on].includes(patch.tab)) {
        void navigate({
          to: "/admin/projects",
          search: commentingAddress(on, patch.tab, { project: projectId, ...(patch.open ? { open: patch.open } : {}), ...(patch.list ? { list: patch.list } : {}) }),
        })
        return
      }
      setSearch(patch)
    }
  }

  let module: React.ReactNode = null
  if (network === "medium" || network === "x" || network === "linkedin") {
    const shared = {
      projectId,
      projectName: view.project.name,
      left,
      dialogs,
      search: { q: search.q, page: search.page, size: search.size, open: search.open, window: jobsWindow } as const,
      onSearch: moduleSearch(network),
      onProjectChanged: refreshView,
    }
    module =
      network === "medium" ? (
        <MediumPostsModule {...shared} tab={tabOf(search.tab, MEDIUM_POST_VIEWS)} />
      ) : network === "x" ? (
        <XPostsModule {...shared} tab={tabOf(search.tab, X_POST_VIEWS)} />
      ) : (
        <LinkedinPostsModule {...shared} />
      )
  } else if (network === "reddit") {
    // Reddit's commenting is Reddit's lists from the Commenting block on the Projects dashboard (`commenting.md`).
    module = (
        <RedditPostsModule
          view={view}
          left={left}
          dialogs={dialogs}
          search={{ list: search.list === "failed" ? "failed" : undefined, q: search.q, page: search.page, size: search.size, open: search.open }}
          onSearch={(patch) => setSearch({ ...patch, view: undefined })}
          newPostRetryId={newPostRetryId}
          onProjectChanged={refreshView}
        />
    )
  }

  if (module) return framed(module)

  // No network yet: the middle says where to add one.
  return framed(
    <ProjectColumns
      left={left}
      middle={
        <>
          <DashboardCardHeader className="gap-2">
            <ProjectHeaderLead />
            <span className="flex-1" />
            <ProjectMenuButton />
          </DashboardCardHeader>
          <div className="grid justify-items-start gap-3 p-4 text-sm text-muted-foreground">
            {guest ? (
              <p>This project uses no network yet.</p>
            ) : (
              <>
                <p>This project uses no network yet. Add one, and its posts and comments open here.</p>
                <Button type="button" variant="outline" onClick={openNetworks}>
                  Add a network
                </Button>
              </>
            )}
          </div>
        </>
      }
      right={null}
      rightOpen={false}
      rightLabel=""
    >
      {dialogs}
    </ProjectColumns>
  )
}

/**
 * Promote's dropdown: each network Promote shows, named alone (Part 22,
 * "Reddit"), with how many of its posts need you, as its row did. Commenting
 * is the Commenting block on the Projects dashboard since 28 Nov 2026
 * (`commenting.md`); until then a network had "Reddit · Posts" and "Reddit ·
 * Commenting" here. A paused network says so. A hidden one is left out
 * unless it is the one showing.
 */
function networkChoices(view: ProjectView, showing: Network) {
  const { networks, hiddenNetworks, pausedNetworks } = view.project
  return networks
    .filter((each) => each === showing || !hiddenNetworks.includes(each))
    .map((each) => ({
      value: each,
      label: `${NETWORK_NAMES[each]}${pausedNetworks.includes(each) ? " (paused)" : ""}`,
      icon: NETWORK_ICONS[each],
      count: view.postCounts?.[each] || undefined,
    }))
}
