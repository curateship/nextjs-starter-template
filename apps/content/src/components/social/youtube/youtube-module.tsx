import * as React from "react"
import { BadgeDollarSignIcon, CaptionsIcon, LayoutTemplateIcon, PlayIcon, PlusIcon, SmartphoneIcon } from "lucide-react"

import { NetworkTabs } from "@/components/content-app/network-panes"
import type { ProjectMenuMore } from "@/components/content-app/project-top"
import { usePromoGuest } from "@/components/social/guest/guest-mode"
import { NetworkComments } from "@/components/social/network-comments"
import { type NetworkPost, NetworkPosts } from "@/components/social/network-posts"
import { NewPostPopover } from "@/components/social/new-post-popover"
import { ProjectFrame } from "@/components/social/projects/project-frame"
import { ProjectHeaderLead } from "@/components/social/projects/project-header-lead"
import { PromoteAccountsPanel } from "@/components/social/promote-accounts-panel"
import { JobsDropdown } from "@/components/social/reddit/jobs-window"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { getProjectErrorMessage, putAccountInProject, takeAccountOutOfProject } from "@/lib/api/social/projects"
import { callOffYoutubeUploads, getYoutubeErrorMessage, loadYoutubeModule, type YoutubeModuleView, type YoutubePostRow } from "@/lib/api/social/youtube"
import { useKeptState } from "@/lib/hooks/use-kept-state"
import { accountNameWords } from "@/lib/social/networks"
import { lastPostByAccount } from "@/lib/social/promote-accounts"
import { subtitlesWords } from "@/lib/social/youtube/subtitles"
import { showErrorToast } from "@/lib/toast/error-toast"

import { YoutubeChannelPicker } from "./youtube-channel-picker"
import { YoutubeComposer } from "./youtube-composer"
import { YoutubeTemplatesDropdown } from "./youtube-templates-window"

/** How often to ask what the queue is doing, while it is doing something. */
const POLL_MS = 2_000

const VIDEOS = { one: "video", many: "videos" }

/** Another tab's list starts afresh. */
const NO_LIST = { view: undefined, q: undefined, page: undefined, size: undefined, open: undefined, comment: undefined }

/** What the module keeps in the address: its tab, the list's search and open row, and Jobs or Templates. */
export type YoutubeSearch = {
  /** "comments" is the Comments tab, the comments under your videos; none is Posts. */
  view?: "comments"
  q?: string
  page?: number
  size?: number
  /** The open video, or the open comment. */
  open?: string
  /** What an older link calls the open comment. Only ever cleared. */
  comment?: undefined
  window?: "jobs" | "templates"
}

/** An upload as the shared posts list draws it, with what went up beside it and what could not be set. */
function videoOf(row: YoutubePostRow): NetworkPost {
  const subtitles = subtitlesWords(row.subtitleTracks)
  const posted = row.status === "posted"
  return {
    ...row,
    words: row.description,
    kind: row.isShort ? { label: "Short", icon: SmartphoneIcon } : { label: "Video", icon: PlayIcon },
    extras: [
      ...(subtitles ? [{ icon: <CaptionsIcon />, label: "Subtitles", value: subtitles.text }] : []),
      ...(row.paidPromotion && posted ? [{ icon: <BadgeDollarSignIcon />, label: "Paid promotion", value: "Yes" }] : []),
    ],
    troubles: [
      row.thumbnailNote && `Thumbnail not set: ${row.thumbnailNote}`,
      subtitles?.trouble && subtitles.detail,
      row.relatedVideoNote && `Related video not set: ${row.relatedVideoNote}`,
      row.endScreenNote && `End screen not set: ${row.endScreenNote}`,
    ].filter((trouble): trouble is string => Boolean(trouble)),
  }
}

/**
 * YouTube as a module on a project's dashboard (YouTube task), what fills the
 * middle and right columns when YouTube is picked in the project's left
 * column. It copies Instagram's module (`phone-apps/app-module.tsx`).
 *
 * The middle column is two tabs: Posts, every video and Short this project
 * uploaded with its numbers, and Comments, what people wrote under them. Its
 * header has New post, whose popover is the new upload with the channel it
 * goes up as, and the project's ⋮ has Jobs and the description templates. The
 * right column is the open video or comment, and the project's channels while
 * no video is open.
 *
 * YouTube has no commenting: finding other people's videos to comment on
 * was not picked (26 Nov 2026). Every upload and answer is a job a person
 * clicked for, run once in the channel's browser or on its phone.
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
  // A guest sent from Project looks at the module and answers comments; uploads and templates are the owner's.
  const guest = usePromoGuest()
  const tab = search.view === "comments" ? "comments" : "posts"
  // The comment a bell notice named, which a phone shows on arrival.
  const [linked] = React.useState(tab === "comments" ? search.open : undefined)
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
  const jobsWaiting = view ? view.jobs.queued + view.jobs.running : 0
  const videos = React.useMemo(() => (view?.posts ?? []).map(videoOf), [view?.posts])
  const lastPosts = React.useMemo(() => lastPostByAccount(view?.posts ?? []), [view?.posts])

  // The project's tabs, then the network's own list dropdown, which lands after Filter's place.
  const tabs = (
    <>
      <ProjectHeaderLead />
      <NetworkTabs
        tabs={{
          value: tab,
          onValueChange: (next) => onSearch({ ...NO_LIST, view: next === "comments" ? "comments" : undefined }),
          choices: [
            { value: "posts", label: "Posts", count: view ? view.posts.length : undefined },
            { value: "comments", label: "Comments", count: view ? view.comments.filter((row) => row.status === "open").length : undefined },
          ],
        }}
      />
    </>
  )

  // Description templates are a tab of the project's ⋮ (Tyler, 27 Nov 2026: "This should be in here"),
  // each opening the templates' dropdown, as does New template.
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
            onSearch(NO_LIST)
            await refresh()
          }}
        />
      )}
    </NewPostPopover>
  )

  const projectMenu: ProjectMenuMore = { actions: templateActions, jobs: guest ? null : { waiting: jobsWaiting, onOpen: () => onSearch({ window: "jobs" }) } }
  const reading = view ? null : error ? <ErrorRow message={error} onRetry={() => void refresh()} /> : <LoadingRow label="Reading this project's YouTube videos" />
  const shared = { network: "youtube" as const, search, reading, tabs, newPost: controls, projectMenu, refresh }

  return (
    <ProjectFrame
      section={tab}
      recordLabel={tab === "comments" ? "Show the comment" : "Show the accounts"}
      left={left}
      linked={linked}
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
          {view && !guest ? (
            <YoutubeTemplatesDropdown
              open={search.window === "templates"}
              projectId={projectId}
              templates={view.templates}
              onClose={() => onSearch({ window: undefined })}
              onChanged={refresh}
            />
          ) : null}
        </>
      }
    >
      {(frame) =>
        tab === "comments" ? (
          <NetworkComments
            {...shared}
            rows={view?.comments ?? []}
            linked={linked}
            emptyText="No comments yet. A channel on a phone reads them when YouTube's notification says one arrived; a channel in a browser reads them once a day with its numbers."
            frame={frame}
          />
        ) : (
          <NetworkPosts
            {...shared}
            name="content-youtube-posts"
            noun={VIDEOS}
            accountLabel="Channel"
            posts={videos}
            onNewPost={guest ? null : () => setComposing(true)}
            callOff={
              guest
                ? null
                : async (ids) => {
                    const { completed, skipped } = await callOffYoutubeUploads(ids)
                    return { done: completed, same: [], kept: skipped.map((id) => ({ id, reason: "the upload has already started" })) }
                  }
            }
            describeError={getYoutubeErrorMessage}
            accounts={
              <PromoteAccountsPanel
                network="youtube"
                accounts={
                  view
                    ? view.channels.map((row) => ({
                        id: row.id,
                        name: accountNameWords("youtube", row.handle),
                        where: row.profileName ?? row.phone?.name ?? null,
                        signedIn: Boolean(row.handle),
                        blockedReason: row.blockedReason,
                        lastPostAt: lastPosts.get(row.id) ?? null,
                      }))
                    : null
                }
              />
            }
            frame={frame}
          />
        )
      }
    </ProjectFrame>
  )
}
