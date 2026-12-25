import * as React from "react"
import { InView } from "@/components/content-app/empty-line"
import { ListHeader } from "@/components/content-app/list-header"
import { ExternalLinkIcon, Loader2Icon, PlayIcon, SmartphoneIcon, XIcon } from "lucide-react"

import { CrmTable, CrmTableRow, MainCell } from "@/components/crm/crm-table"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import type { TableHeaderColumn } from "@/components/shared/sortable-table-header"
import { TableCell } from "@/components/ui/table"
import { callOffYoutubeUploads, getYoutubeErrorMessage, type YoutubePostRow } from "@/lib/api/social/youtube"
import { useRememberedTableSort } from "@/lib/content-app/remembered-sort"
import { useSelection } from "@/lib/hooks/use-selection"
import { countWords } from "@/lib/social/phone-apps"
import { postedDateText } from "@/lib/social/wording"
import { YOUTUBE_POST_STATUS_WORDS } from "@/lib/social/youtube/options"
import { subtitlesWords } from "@/lib/social/youtube/subtitles"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

import { Hint } from "../hint"
import { FailedReason, TitledCell } from "../titled-cell"
import { channelName } from "@/lib/social/youtube/options"

type PostColumn = "post" | "channel" | "status" | "views" | "likes" | "comments" | "posted"
const POST_SORTS: readonly PostColumn[] = ["post", "channel", "status", "views", "likes", "comments", "posted"]

const POST_COLUMNS: TableHeaderColumn<PostColumn>[] = [
  { key: "post", label: "Video", column: "main", className: "min-w-40" },
  // By the middle column's width: narrower than 56rem the channel and the date fold into the line under the title.
  { key: "channel", label: "Channel", column: "meta", className: "hidden @4xl:table-cell" },
  { key: "status", label: "Status", column: "meta" },
  // Not on a phone, where with it the list ran past the screen; Status says more there.
  { key: "views", label: "Views", column: "meta", className: "hidden text-right @sm:table-cell" },
  { key: "likes", label: "Likes", column: "meta", className: "hidden text-right @2xl:table-cell" },
  { key: "comments", label: "Comments", column: "meta", className: "hidden text-right @2xl:table-cell" },
  { key: "posted", label: "Uploaded", column: "meta", className: "hidden @4xl:table-cell" },
]

const time = (value: Date | string | null) => (value ? new Date(value).getTime() : 0)
const figure = (value: number | null) => value ?? -1

function comparePosts(a: YoutubePostRow, b: YoutubePostRow, column: PostColumn): number {
  switch (column) {
    case "channel":
      return (a.account.handle || "~").localeCompare(b.account.handle || "~")
    case "status":
      return a.status.localeCompare(b.status)
    case "views":
      return figure(a.views) - figure(b.views)
    case "likes":
      return figure(a.likes) - figure(b.likes)
    case "comments":
      return figure(a.comments) - figure(b.comments)
    case "posted":
      return time(a.postedAt ?? a.createdAt) - time(b.postedAt ?? b.createdAt)
    default:
      return a.title.localeCompare(b.title)
  }
}

/**
 * The videos and Shorts this project uploaded, newest first, with the views,
 * likes and comments the daily reading last read off each (YouTube task,
 * parts 3 and 8). An upload that has not started can be called off; once
 * the browser or phone has started it cannot.
 */
export function YoutubePostsTable({
  tabs,
  controls,
  menu,
  rows,
  reading,
  canManage,
  onRefresh,
}: {
  tabs: React.ReactNode
  controls: React.ReactNode
  /** The project's ⋮, last in the header. */
  menu?: React.ReactNode
  rows: YoutubePostRow[]
  /**
   * While the list is read, what shows under the header in place of the
   * table (reading, or why it failed). The header is this table's either
   * way, so it is drawn once and not again when the posts arrive, which
   * restarted the project tabs' slide (Tyler, 27 Nov 2026: "CLicking on
   * promote tab has a bug that flashes the tab").
   */
  reading?: React.ReactNode
  /** False for a guest sent from Project, who only looks. */
  canManage: boolean
  onRefresh: () => Promise<void>
}) {
  const { sort, direction, toggleSort } = useRememberedTableSort<PostColumn>("content-youtube-posts", POST_SORTS, { sort: "posted", direction: "desc" })
  const selection = useSelection()
  // Tick boxes only while Select is on, from the project's ⋮, as every list in Content has them.
  const [massSelect, setMassSelect] = React.useState(false)
  const [busy, setBusy] = React.useState(false)
  const sorted = React.useMemo(() => {
    const factor = direction === "asc" ? 1 : -1
    return [...rows].sort((a, b) => factor * comparePosts(a, b, sort))
  }, [direction, rows, sort])
  const visibleIds = sorted.map((row) => row.id)

  async function callOff(ids: string[]) {
    setBusy(true)
    try {
      const { skipped } = await callOffYoutubeUploads(ids)
      if (ids.length === 1 && skipped.length) showErrorToast("That upload has already started, so it cannot be called off now.")
      else if (skipped.length) showErrorToast(`${skipped.length} of ${ids.length} had already started, so they were not called off.`)
      selection.clear()
      await onRefresh()
    } catch (failure) {
      showErrorToast(getYoutubeErrorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <ListHeader
        tabs={tabs}
        selected={
          massSelect && selection.selected.size ? (
            <>
              <DashboardToolbarButton type="button" variant="ghost" onClick={selection.clear}>
                Clear {selection.selected.size} selected
              </DashboardToolbarButton>
              {canManage ? (
                <DashboardToolbarButton type="button" variant="outline" disabled={busy} onClick={() => void callOff([...selection.selected])}>
                  {busy ? <Loader2Icon className="size-4 animate-spin" /> : <XIcon className="size-4" />}
                  Call off ({selection.selected.size})
                </DashboardToolbarButton>
              ) : null}
            </>
          ) : null
        }
        primary={controls}
        menuLabel="More for these posts"
        search={null}
        massSelect={
          canManage
            ? {
                on: massSelect,
                onToggle: () => {
                  if (massSelect) selection.clear()
                  setMassSelect(!massSelect)
                },
              }
            : null
        }
        end={menu}
      />
      {/* Every list in Content is the same table, `CrmTable` (Tyler, 1 Dec 2026: "why not make all the tables
          share the same styling?"). Its own container, so the columns drop out by this list's width. */}
      {reading ?? (
      <div className="@container flex min-h-0 flex-1 flex-col">
      <CrmTable<PostColumn>
        columns={POST_COLUMNS}
        sort={sort}
        direction={direction}
        onSort={toggleSort}
        select={massSelect ? { noun: "videos", checked: selection.selectAllState(visibleIds), onToggle: () => selection.toggleVisible(visibleIds) } : null}
        empty={rows.length ? null : <InView>Nothing uploaded to YouTube from this project yet. Click New post to upload one.</InView>}
      >
        {sorted.map((row) => {
          const name = channelName(row.account.handle)
          const when = postedDateText(new Date(row.postedAt ?? row.createdAt))
          const numbersWhen = row.numbersReadAt ? `Numbers read ${postedDateText(new Date(row.numbersReadAt)).toLowerCase()}` : "Numbers not read yet"
          const buttons = [
            ...(row.postUrl ? [{ label: `Open ${row.title} on YouTube`, icon: <ExternalLinkIcon className="size-4" />, onPress: () => window.open(row.postUrl ?? "", "_blank", "noreferrer") }] : []),
            ...(row.cancellable && canManage && !busy ? [{ label: `Call off ${row.title}: the upload has not started`, icon: <XIcon className="size-4" />, onPress: () => void callOff([row.id]) }] : []),
          ]
          const lead = row.isShort ? (
            <SmartphoneIcon className="size-3.5 shrink-0 text-muted-foreground" aria-label="Short" />
          ) : (
            <PlayIcon className="size-3.5 shrink-0 text-muted-foreground" aria-label="Video" />
          )
          return (
            <CrmTableRow
              key={row.id}
              open={false}
              label={row.title}
              cog={false}
              buttons={buttons}
              tick={{ shown: massSelect, ticked: selection.selected.has(row.id), onToggle: () => selection.toggle(row.id) }}
              // A press opens the video on YouTube once it is up; before that there is nothing to open.
              onOpen={() => {
                if (row.postUrl) window.open(row.postUrl, "_blank", "noreferrer")
              }}
            >
              {row.status === "failed" && row.lastError ? (
                <TitledCell name={row.title} lead={lead}>
                  <FailedReason>{row.lastError}</FailedReason>
                </TitledCell>
              ) : (
              <MainCell name={row.title} lead={lead}>
                {row.thumbnailNote ? (
                  <Hint label={`Thumbnail not set: ${row.thumbnailNote}`}>
                    <span className="hidden shrink-0 text-xs text-amber-600 @2xl:inline dark:text-amber-400">Thumbnail not set</span>
                  </Hint>
                ) : null}
                {row.paidPromotion && row.status === "posted" ? (
                  <span className="hidden shrink-0 text-xs text-muted-foreground @2xl:inline">Paid promotion</span>
                ) : null}
                <SubtitlesNote tracks={row.subtitleTracks} />
                {/* What the browser could not set after the upload (Features/08 Parts 4 and 7). */}
                {row.relatedVideoNote ? <NotSetNote what="Related video" note={row.relatedVideoNote} /> : null}
                {row.endScreenNote ? <NotSetNote what="End screen" note={row.endScreenNote} /> : null}
              </MainCell>
              )}
              <TableCell column="meta" className="hidden max-w-32 @4xl:table-cell">
                <span className="block truncate">{name}</span>
              </TableCell>
              <TableCell column="meta">
                <span className={cn(row.status === "waiting" && "text-muted-foreground", row.status === "failed" && "text-destructive")}>{YOUTUBE_POST_STATUS_WORDS[row.status]}</span>
              </TableCell>
              <TableCell column="mutedMeta" className="hidden text-right tabular-nums @sm:table-cell">
                <Hint label={numbersWhen}>
                  <span>{countWords(row.views)}</span>
                </Hint>
              </TableCell>
              <TableCell column="mutedMeta" className="hidden text-right tabular-nums @2xl:table-cell">
                {countWords(row.likes)}
              </TableCell>
              <TableCell column="mutedMeta" className="hidden text-right tabular-nums @2xl:table-cell">
                {countWords(row.comments)}
              </TableCell>
              <TableCell column="mutedMeta" className="hidden @4xl:table-cell">
                {when}
              </TableCell>
            </CrmTableRow>
          )
        })}
      </CrmTable>
      </div>
      )}
    </>
  )
}

/** Which caption tracks went up with the upload, and why any did not (youtube/subtitles.md). */
/** "End screen not set", with why on hover, as the thumbnail's note shows. */
function NotSetNote({ what, note }: { what: string; note: string }) {
  return (
    <Hint label={`${what} not set: ${note}`}>
      <span className="hidden shrink-0 text-xs text-amber-600 @2xl:inline dark:text-amber-400">{what} not set</span>
    </Hint>
  )
}

function SubtitlesNote({ tracks }: { tracks: YoutubePostRow["subtitleTracks"] }) {
  const words = subtitlesWords(tracks)
  if (!words) return null
  return (
    <Hint label={words.detail}>
      <span className={cn("hidden shrink-0 text-xs @2xl:inline", words.trouble ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground")}>{words.text}</span>
    </Hint>
  )
}
