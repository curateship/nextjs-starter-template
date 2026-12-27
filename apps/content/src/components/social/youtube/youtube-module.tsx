import * as React from "react"
import { ListHeader } from "@/components/content-app/list-header"
import { ProjectMenuButton } from "@/components/content-app/project-top"
import { ArrowLeftIcon, LayoutTemplateIcon, MessageSquareIcon, PlusIcon } from "lucide-react"

import { usePromoGuest } from "@/components/social/guest/guest-mode"
import { AppCommentsTable } from "@/components/social/phone-apps/app-tables"
import { InboxAnswer } from "@/components/social/phone-apps/inbox-answer"
import { ProjectColumns } from "@/components/social/projects/project-columns"
import { JobsWindow } from "@/components/social/reddit/jobs-window"
import { CoveredPanel } from "@/components/content-app/covered-panel"
import { useCoveredHeaderClass } from "@/components/content-app/use-covered-header"
import { DashboardCardHeader, DashboardCardHeaderIcon, dashboardCardHeadingClassName } from "@/components/shared/dashboard-card-header"
import { PanelReopenButton } from "@/components/shared/three-panels"
import { NetworkTabs } from "@/components/content-app/network-panes"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { ScrollArea } from "@/components/ui/scroll-area"
import { ProjectHeaderLead } from "@/components/social/projects/project-header-lead"
import { useKeptState } from "@/lib/hooks/use-kept-state"
import { getProjectErrorMessage, putAccountInProject, takeAccountOutOfProject } from "@/lib/api/social/projects"
import { getYoutubeErrorMessage, loadYoutubeModule, type YoutubeModuleView } from "@/lib/api/social/youtube"
import { useWideScreen } from "@/lib/layout/wide-screen"
import { showErrorToast } from "@/lib/toast/error-toast"

import { channelName } from "@/lib/social/youtube/options"
import { cn } from "@/lib/utils"

import { YoutubeChannelPicker } from "./youtube-channel-picker"
import { YoutubeComposer } from "./youtube-composer"
import { NewPostPopover } from "@/components/social/new-post-popover"
import { PromoteAccountsPanel } from "@/components/social/promote-accounts-panel"
import { lastPostByAccount } from "@/lib/social/promote-accounts"
import { accountNameWords } from "@/lib/social/networks"
import { YoutubePostsTable } from "./youtube-posts-table"
import { YoutubeTemplatesWindow } from "./youtube-templates-window"

/** How often to ask what the queue is doing, while it is doing something. */
const POLL_MS = 2_000

/** What the module keeps in the address: its tab, an open comment, and the Jobs or Templates window. */
export type YoutubeSearch = {
  /** "comments" is the Comments tab, the comments under your videos; none is Posts. */
  view?: "comments"
  comment?: string
  window?: "jobs" | "templates"
}

/**
 * YouTube as a module on a project's dashboard (YouTube task), what fills the
 * middle and right columns when YouTube is picked in the project's left
 * column. It copies Instagram's module (`phone-apps/app-module.tsx`).
 *
 * The middle column is two tabs: Posts, every video and Short this project
 * uploaded with its numbers, and Comments, what people wrote under them. Its
 * header holds Templates (the project's description templates), Jobs and New
 * post, whose popover is the new upload with the channel it goes up as. The
 * right column is the project's channels, or, with a comment open, that
 * comment and the answer to it.
 *
 * YouTube has no commenting: finding other people's videos to comment on
 * was not picked (26 Nov 2026). Every upload and answer is a job a person
 * pressed for, run once in the channel's browser or on its phone.
 */
export function YoutubeModule({
  projectId,
  left,
  dialogs,
  search,
  onSearch,
  newPostItemId = null,
}: {
  projectId: string
  /** An Archive item New post opens with, from Post to YouTube on a video's Exports card (Features/08 Part 6). */
  newPostItemId?: string | null
  /** The project's own column, drawn on the left. */
  left: React.ReactNode
  /** The page's own windows: New project and Delete. */
  dialogs: React.ReactNode
  search: YoutubeSearch
  onSearch: (patch: YoutubeSearch) => void
}) {
  const desktop = useWideScreen()
  // A guest sent from Project looks at the module and answers comments; uploads and templates are the owner's.
  const guest = usePromoGuest()
  const tab = search.view === "comments" ? "comments" : "posts"
  const openComment = tab === "comments" ? (search.comment ?? null) : null
  // Kept for this tab, so coming back to Promote draws the last list at once and reads again behind it.
  const [view, setView] = useKeptState<YoutubeModuleView | null>(`promote-youtube:${projectId}`, null)
  const [error, setError] = React.useState<string | null>(null)
  /** The channel picked above Post. Nothing is picked to begin with. */
  const [accountId, setAccountId] = React.useState<string | null>(null)
  /** New post's popover under the header's + (Tyler, 2 Dec 2026). */
  // Post to YouTube lands here with the export's Archive item, and New post starts open with it picked;
  // nothing is sent. The page is keyed by that item, so a new one starts the module afresh.
  const [composing, setComposing] = React.useState(() => Boolean(newPostItemId) && !guest)
  /** The form stays mounted while the popover is shut, so a post sent starts it afresh. */
  const [formKey, setFormKey] = React.useState(0)

  const refresh = React.useCallback(
    (): Promise<void> =>
      loadYoutubeModule(projectId).then(
        (next) => {
          setView(next)
          setError(null)
        },
        (failure: unknown) => setError(getYoutubeErrorMessage(failure))
      ),
    [projectId]
  )

  React.useEffect(() => {
    void refresh()
  }, [refresh])

  // An upload takes minutes and finishes without telling anybody, so the
  // module asks while the queue has something in it, and stops when it empties.
  const working = view ? view.jobs.queued + view.jobs.running > 0 : false
  React.useEffect(() => {
    if (!working) return
    const timer = setInterval(() => void refresh(), POLL_MS)
    return () => clearInterval(timer)
  }, [refresh, working])

  const channel = view?.channels.find((row) => row.id === accountId) ?? null
  const comment = view?.comments.find((row) => row.id === openComment) ?? null
  const jobsWaiting = view ? view.jobs.queued + view.jobs.running : 0
  const lastPosts = React.useMemo(() => lastPostByAccount(view?.posts ?? []), [view?.posts])

  const listTabs = { value: tab, onValueChange: (next: string) => onSearch({ view: next === "comments" ? "comments" : undefined, comment: undefined }), choices: [
      { value: "posts", label: "Posts", count: view ? view.posts.length : undefined },
      { value: "comments", label: "Comments", count: view ? view.comments.filter((row) => row.status === "open").length : undefined },
    ] }
  // The left of the one header (`ListHeader`, which every list here draws, the tables too): the
  // project's controls, and the network's own list dropdown, which lands after the search icon.
  const tabs = (
    <span className="flex min-w-0 items-center gap-1">
      <PanelReopenButton side="left" label="Show the Projects page" />
      <ProjectHeaderLead />
      <NetworkTabs tabs={listTabs} />
    </span>
  )

  // Description templates are a tab of the project's ⋮ (Tyler, 27 Nov 2026: "This should be in here"),
  // each opening the Templates window, as does New template.
  const templateActions = guest
    ? undefined
    : {
        title: "Templates",
        items: [
          ...(view?.templates ?? []).map((template) => ({
            label: `${template.name} · ${template.sections.length} ${template.sections.length === 1 ? "section" : "sections"}`,
            icon: <LayoutTemplateIcon className="size-4" />,
            onClick: () => onSearch({ window: "templates" }),
          })),
          { label: "New template", icon: <PlusIcon className="size-4" />, onClick: () => onSearch({ window: "templates" }) },
        ],
      }
  const channelPicker = view ? (
    <YoutubeChannelPicker
      channels={view.channels}
      freeAccounts={view.freeAccounts}
      selectedId={channel?.id ?? null}
      onSelect={setAccountId}
      onAdd={async (added) => {
        try {
          await putAccountInProject(projectId, added)
          await refresh()
        } catch (failure) {
          showErrorToast(getProjectErrorMessage(failure))
        }
      }}
      onRemove={async (removed) => {
        try {
          await takeAccountOutOfProject(removed)
          if (removed === accountId) setAccountId(null)
          await refresh()
        } catch (failure) {
          showErrorToast(getProjectErrorMessage(failure))
        }
      }}
    />
  ) : null

  const controls = guest ? null : (
    <NewPostPopover open={composing} onOpenChange={setComposing}>
      {!view ? (
        <LoadingRow label="Reading the channels" />
      ) : (
        <YoutubeComposer
          key={formKey}
          projectId={projectId}
          posts={view.posts}
          // Only the first form: once it is posted, the next New post starts empty.
          startItemId={formKey === 0 ? newPostItemId : null}
          channel={channel}
          templates={view.templates}
          channelPicker={channelPicker}
          onPosted={async () => {
            setComposing(false)
            setFormKey((count) => count + 1)
            onSearch({ view: undefined, comment: undefined })
            await refresh()
          }}
        />
      )}
    </NewPostPopover>
  )

  // The project's ⋮, last in the one header (`content-app/project-top.tsx`).
  const menu = <ProjectMenuButton actions={templateActions} jobs={guest ? null : { waiting: jobsWaiting, onOpen: () => onSearch({ window: "jobs" }) }} />

  const reading = error ? <ErrorRow message={error} onRetry={() => void refresh()} /> : <LoadingRow label="Reading this project's YouTube videos" />
  const middle = !view && tab !== "comments" ? (
    // Posts draw their own header while read too, so it is drawn once (`reading`).
    <YoutubePostsTable tabs={tabs} controls={controls} menu={menu} rows={[]} reading={reading} canManage={!guest} onRefresh={refresh} />
  ) : !view ? (
    // The one header stays while the list is read, so moving here from another tab never blanks it
    // (Tyler, 27 Nov 2026: "why does cliucking on promote flashes the page").
    <>
      <ListHeader tabs={tabs} primary={controls} end={menu} menuLabel="More for this list" search={null} massSelect={null} />
      {reading}
    </>
  ) : tab === "comments" ? (
    <AppCommentsTable
      network="youtube"
      tabs={tabs}
      controls={controls}
      menu={menu}
      rows={view.comments}
      selectedId={openComment}
      onOpen={(id) => onSearch({ comment: id })}
      onRefresh={refresh}
      emptyText="No comments yet. A channel on a phone reads them when YouTube's notification says one arrived; a channel in a browser reads them once a day with its numbers."
    />
  ) : (
    <YoutubePostsTable tabs={tabs} controls={controls} menu={menu} rows={view.posts} canManage={!guest} onRefresh={refresh} />
  )

  const back = desktop ? null : (
    <Button
      type="button"
      size="icon"
      variant="ghost"
      aria-label="Back to the list"
      onClick={() => onSearch({ comment: undefined })}
    >
      <ArrowLeftIcon />
    </Button>
  )

  const coveredHeader = useCoveredHeaderClass()
  const right = comment ? (
    <CoveredPanel>
      <DashboardCardHeader className={coveredHeader}>
        {back ?? (
          <DashboardCardHeaderIcon>
            <MessageSquareIcon className="size-4" />
          </DashboardCardHeaderIcon>
        )}
        <span className={cn("min-w-0 flex-1 truncate", dashboardCardHeadingClassName)}>
          {comment.author} under a video by {channelName(comment.account.handle)}
        </span>
      </DashboardCardHeader>
      <ScrollArea className="min-h-0 flex-1">
        <div className="p-4">
          <InboxAnswer
            key={comment.id}
            item={comment}
            onChanged={async (gone) => {
              if (gone) onSearch({ comment: undefined })
              await refresh()
            }}
          />
        </div>
      </ScrollArea>
    </CoveredPanel>
  ) : (
    <PromoteAccountsPanel
      network="youtube"
      accounts={view ? view.channels.map((row) => ({
        id: row.id,
        name: accountNameWords("youtube", row.handle),
        where: row.profileName ?? row.phone?.name ?? null,
        signedIn: Boolean(row.handle),
        blockedReason: row.blockedReason,
        lastPostAt: lastPosts.get(row.id) ?? null,
      })) : null}
    />
  )

  return (
    <ProjectColumns
      left={left}
      middle={middle}
      right={right}
      rightOpen={Boolean(comment)}
      rightId={openComment}
      onCloseRight={() => onSearch({ comment: undefined })}
      rightLabel={comment ? "Show the comment and your answer" : "Show the YouTube accounts"}
    >
      {dialogs}
      <JobsWindow
        open={search.window === "jobs" && !guest}
        onClose={() => {
          onSearch({ window: undefined })
          void refresh()
        }}
      />
      {view && !guest ? (
        <YoutubeTemplatesWindow
          open={search.window === "templates"}
          projectId={projectId}
          templates={view.templates}
          onClose={() => onSearch({ window: undefined })}
          onChanged={refresh}
        />
      ) : null}
    </ProjectColumns>
  )
}
