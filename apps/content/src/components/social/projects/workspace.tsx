import * as React from "react"
import { useNavigate } from "@tanstack/react-router"

import { MediumModule } from "@/components/social/medium/medium-module"
import { AppModule } from "@/components/social/phone-apps/app-module"
import { RedditPostsModule } from "@/components/social/reddit/reddit-posts-module"
import { LinkedinModule } from "@/components/social/linkedin/linkedin-module"
import { XModule } from "@/components/social/x/x-module"
import { YoutubeModule } from "@/components/social/youtube/youtube-module"
import { DashboardCardHeader } from "@/components/shared/dashboard-card-header"
import { VIDEO_STATUSES } from "@/lib/video/project-videos"
import type { ProjectView } from "@/lib/api/social/projects"
import { MEDIUM_POST_VIEWS } from "@/lib/social/medium/options"
import { NETWORK_ICONS } from "@/lib/social/network-icons"
import { isPhoneAppNetwork, NETWORK_NAMES, type Network } from "@/lib/social/networks"
import { LINKEDIN_POST_VIEWS } from "@/lib/social/linkedin/options"
import { COMMENT_TABS, projectTabOf, type ProjectRouteSearch, type ProjectSearch } from "@/lib/social/project-address"
import { commentingAddress } from "@/lib/content-app/commenting-search"
import { X_POST_VIEWS } from "@/lib/social/x/options"

import { ArchiveItemPanel } from "@/components/archive/archive-item-panel"
import { ArchiveItemsPanel, type PanelDraft } from "@/components/archive/archive-items-panel"
import { projectDescriptionText } from "@/lib/social/project-description"
import { DraftPanel, FinishedDraftActions, FinishedDraftCards } from "@/components/content-app/draft-panel"
import { useArchiveVideo } from "@/components/content-app/use-archive-video"
import { PostingCopyPanel } from "@/components/archive/posting-copy-panel"
import { usePromoGuest } from "@/components/social/guest/guest-mode"

import { ProjectColumns } from "./project-columns"
import { RightCoverProvider } from "@/components/shared/notes/page-cover"
import { ProjectHeaderLead } from "./project-header-lead"
import { ProjectColumnsPick } from "./project-columns-pick"
import { ProjectMenuButton, ProjectTopProvider, type ProjectSubChoice } from "@/components/content-app/project-top"
import { useProjectTop } from "@/components/content-app/project-top-state"
import { useProjectsLeft } from "@/components/content-app/projects-left"
import { rememberPickedProject, useSignedInUserId } from "@/lib/social/last-picked-project"
import { CONTENT_KINDS, type ContentKind } from "@/lib/archive/items"
import { useRememberedChoice } from "@/lib/remembered-choice"
import { Button } from "@/components/ui/button"
import { ProjectPaneColumns } from "@/components/content-app/network-panes"
import { PanelReopenButton } from "@/components/shared/three-panels"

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
 *   its videos still in the editor, with Status to show Draft, Exported or Posted.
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
          platform: search.platform,
          asset: search.asset,
          run: search.run,
          step: search.step,
        }}
        onPlatform={(platform) => setSearch({ pane: "accounts", platform, open: undefined })}
        onAsset={(asset) => setSearch({ pane: "assets", asset, open: undefined, q: undefined })}
        lead={
          <>
            <PanelReopenButton side="left" label="Show the Projects page" />
            <ProjectHeaderLead />
          </>
        }
        left={left}
        dialogs={dialogs}
      />
    )
  }

  if (tab === "content") {
    return framed(
      <ProjectArchive
        projectId={projectId}
        projectName={view.project.name}
        description={projectDescriptionText(view.project.descriptionPage)}
        canManage={!guest}
        left={left}
        search={search}
        onSearch={setSearch}
        showDrafts={!guest}
      >
        {dialogs}
      </ProjectArchive>
    )
  }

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
        search={{ view: search.view === "comments" ? "comments" : undefined, comment: search.comment, window: jobsWindow }}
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
        search={{ view: search.view === "comments" ? "comments" : undefined, comment: search.comment, window: search.window }}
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
    return ({ window, ...patch }: { tab?: ProjectSearch["tab"]; open?: string; list?: "failed"; window?: "jobs" | "ideas"; keyword?: string }) => {
      if (patch.tab && COMMENT_TABS[on].includes(patch.tab)) {
        void navigate({
          to: "/admin/projects",
          search: commentingAddress(on, patch.tab, { project: projectId, ...(patch.open ? { open: patch.open } : {}), ...(patch.list ? { list: patch.list } : {}) }),
        })
        return
      }
      // A project's page has the Jobs window alone.
      setSearch({ ...patch, window: window === "jobs" ? "jobs" : undefined })
    }
  }

  let module: React.ReactNode = null
  if (network === "medium" || network === "x" || network === "linkedin") {
    const shared = {
      side: "posts" as const,
      projectId,
      projects: [{ id: projectId, name: view.project.name }],
      left,
      dialogs,
      onSearch: moduleSearch(network),
      onProjectChanged: refreshView,
    }
    const own = { open: search.open } as const
    module =
      network === "medium" ? (
        <MediumModule {...shared} search={{ ...own, tab: tabOf(search.tab, MEDIUM_POST_VIEWS) }} />
      ) : network === "x" ? (
        <XModule {...shared} search={{ ...own, tab: tabOf(search.tab, X_POST_VIEWS) }} />
      ) : (
        <LinkedinModule {...shared} search={{ ...own, tab: tabOf(search.tab, LINKEDIN_POST_VIEWS) }} />
      )
  } else if (network === "reddit") {
    // Reddit's commenting is Reddit's lists from the Commenting block on the Projects dashboard (`commenting.md`).
    module = (
        <RedditPostsModule
          view={view}
          left={left}
          dialogs={dialogs}
          search={{ list: search.list === "failed" ? "failed" : undefined }}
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

const KIND_CHOICES = ["all", ...CONTENT_KINDS] as const
const STAGE_CHOICES = ["all", ...VIDEO_STATUSES] as const

/**
 * Content's All content: the project's own Archive in its middle and right
 * columns (part 21), the same panels as the Archive dashboard had, for this
 * project only. A guest from Project sees and posts its items, with nothing
 * to manage (part 33). The first item opens on arrival, as on every
 * three-column dashboard.
 *
 * The Archive's filters are read from the address only beside `?archive=1`
 * (`readProjectArchiveSearch`), so a filter or a search writes it too.
 */
function ProjectArchive({
  projectId,
  projectName,
  canManage,
  description,
  left,
  search,
  onSearch,
  showDrafts,
  children,
}: {
  projectId: string
  projectName: string
  /** The description's plain words, which Write it with AI's topic starts as. */
  description: string
  canManage: boolean
  left: React.ReactNode | null
  search: ProjectSearch
  onSearch: (patch: ProjectSearch, options?: { replace?: boolean }) => void
  /** The project's videos still in the editor, with Status to pick them; not for a guest. */
  showDrafts: boolean
  children: React.ReactNode
}) {
  const [listKey, setListKey] = React.useState(0)
  // What kind and Status hold what was last picked, on every project, until another is picked (Tyler, 5 Dec
  // 2026: "make app remember its last filter"), kept in this browser. One in the address, as a pasted link
  // or the editor's way back to Status Draft has, wins. A guest has no Status, so only What kind is kept for one.
  const [lastKind, setLastKind] = useRememberedChoice<(typeof KIND_CHOICES)[number]>("content-what-kind", "all", KIND_CHOICES)
  const [lastStage, setLastStage] = useRememberedChoice<(typeof STAGE_CHOICES)[number]>("content-status", "all", STAGE_CHOICES)
  const kind: ContentKind | undefined = search.kind ?? (lastKind === "all" ? undefined : lastKind)
  const stage = search.stage ?? (showDrafts && lastStage !== "all" ? lastStage : undefined)
  const shownSearch = { ...search, kind, stage }
  // Another kind or status shows other cards, so a draft picked from these gives way.
  const filtered = (patch: ProjectSearch) => {
    if ("kind" in patch) setLastKind(patch.kind ?? "all")
    if ("stage" in patch) setLastStage(patch.stage ?? "all")
    onSearch({ archive: "1", ...("kind" in patch || "stage" in patch ? { draft: undefined } : {}), ...patch })
  }
  const openId = search.open
  /** The item that opened by itself on arrival, which a phone leaves behind its name. */
  const [quietId, setQuietId] = React.useState<string | null>(null)
  const draftId = search.draft
  /** An item pressed, which a phone shows even when it is the one already open. A picked draft gives way to it. */
  const pickItem = (itemId: string | undefined) => {
    setQuietId(null)
    onSearch({ open: itemId, draft: undefined })
  }
  /**
   * A draft pressed once shows on the right; a double click opens its editor
   * (Tyler, 28 Nov 2026: "clicking on content once opens up the right panel
   * and double click goes to the editor").
   */
  const pickDraft = (id: string) => {
    setQuietId(null)
    onSearch({ draft: id, open: undefined })
  }
  /** The draft on the right: the one picked, else the first while no Archive item is open (the right panel is never empty). */
  const [panelDraft, setPanelDraft] = React.useState<PanelDraft | null>(null)
  const onShown = React.useCallback(
    (ids: string[]) => {
      // Opened by itself, so it replaces the address: Back still leaves the page. Never over a picked draft.
      if (!openId && !draftId && ids[0]) {
        setQuietId(ids[0])
        onSearch({ open: ids[0] }, { replace: true })
      }
    },
    [onSearch, openId, draftId]
  )
  // The window a finished video's ⋮ opens, drawn here since that menu goes as it opens (archived-videos.md).
  const archive = useArchiveVideo({ onChanged: () => setListKey((count) => count + 1) })
  const showDraft = panelDraft && (panelDraft.picked || !openId) ? panelDraft : null
  return (
    <ProjectColumns
      left={left}
      middle={
        <ArchiveItemsPanel
          key={`${projectId}:${listKey}`}
          projectId={projectId}
          projectName={projectName}
          description={description}
          search={shownSearch}
          onSearch={filtered}
          openId={openId}
          onOpen={pickItem}
          onShown={onShown}
          pickedDraftId={draftId}
          onPickDraft={pickDraft}
          onPanelDraft={setPanelDraft}
          canManage={canManage}
          showDrafts={showDrafts}
        />
      }
      right={
        // A finished video's or carousel's card shows its posting copy, played and posted from here (Tyler,
        // 16 Dec 2026: "Right panel, like an Archive item"); a Draft's, the draft panel, and an Archived video's
        // its own, which the draft panel draws.
        showDraft && showDraft.draft.kind !== "thumbnail" && (showDraft.draft.status === "exported" || showDraft.draft.status === "posted") ? (
          showDraft.postingItemId ? (
            <ArchiveItemPanel
              key={showDraft.postingItemId}
              itemId={showDraft.postingItemId}
              canManage={canManage}
              onChanged={() => setListKey((count) => count + 1)}
              onOpen={pickItem}
              onOpenEditor={showDraft.open}
              cards={canManage ? (copy) => <FinishedDraftCards projectId={projectId} draft={showDraft.draft} postedCopyId={showDraft.postingItemId ?? copy.id} copy={copy} onShowDraft={pickDraft} /> : undefined}
              menuActions={(close) => <FinishedDraftActions projectId={projectId} draft={showDraft.draft} close={close} onArchive={() => archive.ask([showDraft.draft.id], { onAsked: close })} />}
            />
          ) : (
            <PostingCopyPanel key={`${showDraft.draft.kind}:${showDraft.draft.id}`} shown={showDraft} />
          )
        ) : showDraft ? (
          <DraftPanel
            projectId={projectId}
            draft={showDraft.draft}
            onOpen={showDraft.open}
            onShowDraft={pickDraft}
            onChanged={() => setListKey((count) => count + 1)}
            onDeleted={() => {
              onSearch({ draft: undefined }, { replace: true })
              setListKey((count) => count + 1)
            }}
          />
        ) : (
          <ArchiveItemPanel
            key={openId ?? "none"}
            itemId={openId}
            canManage={canManage}
            onChanged={() => setListKey((count) => count + 1)}
            onOpen={pickItem}
          />
        )
      }
      rightOpen={Boolean(draftId) || (Boolean(openId) && openId !== quietId)}
      onCloseRight={() => {
        setQuietId(openId ?? null)
        // A picked draft lets go as its panel is left on a phone, so pressing it again shows it again.
        if (draftId) onSearch({ draft: undefined }, { replace: true })
      }}
      rightLabel="Show the item"
    >
      {children}
      {archive.dialog}
    </ProjectColumns>
  )
}
