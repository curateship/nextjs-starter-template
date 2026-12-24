import * as React from "react"
import { ListHeader } from "@/components/content-app/list-header"
import { CircleDashedIcon, ExternalLinkIcon, GalleryHorizontalIcon, ImageIcon, Loader2Icon, MessagesSquareIcon, PlayIcon, TypeIcon, XIcon } from "lucide-react"

import { usePromoGuest } from "@/components/social/guest/guest-mode"
import { CrmTable, CrmTableRow, MainCell } from "@/components/crm/crm-table"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import type { TableHeaderColumn } from "@/components/shared/sortable-table-header"
import { TableCell } from "@/components/ui/table"
import {
  callOffAppPosts,
  getPhoneAppErrorMessage,
  skipInboxItems,
  type AppPostRow,
  type InboxRow,
} from "@/lib/api/social/phone-apps"
import { useRememberedTableSort } from "@/lib/content-app/remembered-sort"
import { useSelection } from "@/lib/hooks/use-selection"
import { accountNameWords, handleWords, NETWORK_NAMES, type PhoneAppNetwork } from "@/lib/social/networks"
import { countWords, INBOX_STATUS_WORDS, POST_STATUS_WORDS } from "@/lib/social/phone-apps"
import { postedDateText } from "@/lib/social/wording"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

import { Hint } from "../hint"
import { FailedReason } from "../titled-cell"

/**
 * Every list in Content is the same table, `CrmTable` (Tyler, 1 Dec 2026: "why not make all the tables share
 * the same styling?"), under the one `ListHeader`. Its own container, so the columns drop out by the list's
 * width.
 */
const LIST_BOX = "@container flex min-h-0 flex-1 flex-col"

/** Select, from the project's ⋮: tick boxes only while it is on, as every list in Content has them. */
function useMassSelect(clear: () => void) {
  const [on, setOn] = React.useState(false)
  return {
    on,
    toggle: () => {
      if (on) clear()
      setOn(!on)
    },
  }
}

type PostColumn = "post" | "account" | "status" | "views" | "likes" | "comments" | "posted"
const POST_SORTS: readonly PostColumn[] = ["post", "account", "status", "views", "likes", "comments", "posted"]

const POST_COLUMNS: TableHeaderColumn<PostColumn>[] = [
  { key: "post", label: "Post", column: "main", className: "min-w-40" },
  // By the middle column's width: narrower than 56rem the account and the
  // date fold into the line under the caption.
  { key: "account", label: "Account", column: "meta", className: "hidden @4xl:table-cell" },
  { key: "status", label: "Status", column: "meta" },
  // Not on a phone, where with it the list ran past the screen; Status says more there.
  { key: "views", label: "Views", column: "meta", className: "hidden text-right @sm:table-cell" },
  { key: "likes", label: "Likes", column: "meta", className: "hidden text-right @2xl:table-cell" },
  { key: "comments", label: "Comments", column: "meta", className: "hidden text-right @2xl:table-cell" },
  { key: "posted", label: "Posted", column: "meta", className: "hidden @4xl:table-cell" },
]

const time = (value: Date | string | null) => (value ? new Date(value).getTime() : 0)
const figure = (value: number | null) => value ?? -1

function comparePosts(a: AppPostRow, b: AppPostRow, column: PostColumn): number {
  switch (column) {
    case "account":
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
      return (a.caption || a.mediaName).localeCompare(b.caption || b.mediaName)
  }
}

/**
 * The posts this project made on the network, newest first, with the views,
 * likes and comments the daily health visit last read off each (part 39).
 * A post still waiting for its phone can be called off; once the phone has
 * started it cannot.
 */
export function AppPostsTable({
  network,
  tabs,
  controls,
  menu,
  rows,
  onRefresh,
}: {
  network: PhoneAppNetwork
  tabs: React.ReactNode
  controls: React.ReactNode
  /** The project's ⋮, last in the header. */
  menu?: React.ReactNode
  rows: AppPostRow[]
  onRefresh: () => Promise<void>
}) {
  const { sort, direction, toggleSort } = useRememberedTableSort<PostColumn>(`content-app-posts-${network}`, POST_SORTS, { sort: "posted", direction: "desc" })
  const selection = useSelection()
  const mass = useMassSelect(selection.clear)
  const [busy, setBusy] = React.useState(false)
  // Calling a post off is the owner's, like posting one.
  const guest = usePromoGuest()
  const sorted = React.useMemo(() => {
    const factor = direction === "asc" ? 1 : -1
    return [...rows].sort((a, b) => factor * comparePosts(a, b, sort))
  }, [direction, rows, sort])
  const visibleIds = sorted.map((row) => row.id)

  async function callOff(ids: string[]) {
    setBusy(true)
    try {
      const { skipped } = await callOffAppPosts(ids)
      if (ids.length === 1 && skipped.length) {
        showErrorToast("The phone has already started on that post, so it cannot be called off now.")
      }
      selection.clear()
      await onRefresh()
    } catch (failure) {
      showErrorToast(getPhoneAppErrorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <ListHeader
        tabs={tabs}
        selected={
          mass.on && selection.selected.size ? (
            <>
              <DashboardToolbarButton type="button" variant="ghost" onClick={selection.clear}>
                Clear {selection.selected.size} selected
              </DashboardToolbarButton>
              {!guest ? (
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
        massSelect={guest ? null : { on: mass.on, onToggle: mass.toggle }}
        end={menu}
      />
      <div className={LIST_BOX}>
      <CrmTable<PostColumn>
        columns={POST_COLUMNS}
        sort={sort}
        direction={direction}
        onSort={toggleSort}
        select={mass.on ? { noun: "posts", checked: selection.selectAllState(visibleIds), onToggle: () => selection.toggleVisible(visibleIds) } : null}
        empty={rows.length ? null : `Nothing posted on ${NETWORK_NAMES[network]} from this project yet. Click New post to post one.`}
      >
        {sorted.map((row) => {
          const name = accountNameWords(network, row.account.handle)
          const when = postedDateText(new Date(row.postedAt ?? row.createdAt))
          const title = row.caption.split("\n")[0] || row.mediaName || "A post with no caption"
          const numbersWhen = row.numbersReadAt ? `Numbers read ${postedDateText(new Date(row.numbersReadAt)).toLowerCase()}` : "Numbers not read yet"
          const open = () => {
            if (row.postUrl) window.open(row.postUrl, "_blank", "noreferrer")
          }
          const buttons = [
            ...(row.postUrl ? [{ label: `Open ${title} on ${NETWORK_NAMES[network]}`, icon: <ExternalLinkIcon className="size-4" />, onPress: open }] : []),
            ...(row.cancellable && !guest && !busy ? [{ label: `Call off ${title}: the phone has not started on it`, icon: <XIcon className="size-4" />, onPress: () => void callOff([row.id]) }] : []),
          ]
          return (
            <CrmTableRow
              key={row.id}
              open={false}
              label={title}
              cog={false}
              buttons={buttons}
              tick={{ shown: mass.on, ticked: selection.selected.has(row.id), onToggle: () => selection.toggle(row.id) }}
              // A press opens the post on the network once it is up; before that there is nothing to open.
              onOpen={open}
            >
              <MainCell
                name={title}
                lead={
                  row.placement === "story" ? (
                    <CircleDashedIcon className="size-3.5 shrink-0 text-muted-foreground" aria-label="Story" />
                  ) : row.mediaKind === "video" ? (
                    <PlayIcon className="size-3.5 shrink-0 text-muted-foreground" aria-label="Video" />
                  ) : row.mediaKind === "carousel" ? (
                    <GalleryHorizontalIcon className="size-3.5 shrink-0 text-muted-foreground" aria-label="Carousel" />
                  ) : row.mediaKind === "text" ? (
                    <TypeIcon className="size-3.5 shrink-0 text-muted-foreground" aria-label="Words only" />
                  ) : row.mediaKind === "thread" ? (
                    <MessagesSquareIcon className="size-3.5 shrink-0 text-muted-foreground" aria-label="Thread" />
                  ) : (
                    <ImageIcon className="size-3.5 shrink-0 text-muted-foreground" aria-label="Photo" />
                  )
                }
              />
              <TableCell column="meta" className="hidden max-w-32 @4xl:table-cell">
                <span className="block truncate">{name}</span>
              </TableCell>
              <TableCell column="meta">
                {row.status === "failed" ? (
                  <span className="block max-w-56 min-w-24">
                    <span className="text-destructive">{POST_STATUS_WORDS[row.status]}</span>
                    {row.lastError ? <FailedReason>{row.lastError}</FailedReason> : null}
                  </span>
                ) : (
                  <span className={cn(row.status === "waiting" ? "text-muted-foreground" : "")}>{POST_STATUS_WORDS[row.status]}</span>
                )}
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
    </>
  )
}

type CommentColumn = "comment" | "account" | "status" | "when"
const COMMENT_SORTS: readonly CommentColumn[] = ["comment", "account", "status", "when"]

const COMMENT_COLUMNS: TableHeaderColumn<CommentColumn>[] = [
  { key: "comment", label: "Comment", column: "main", className: "min-w-40" },
  { key: "account", label: "On a post by", column: "meta", className: "hidden @4xl:table-cell" },
  { key: "status", label: "Status", column: "meta" },
  { key: "when", label: "Read", column: "meta", className: "hidden @2xl:table-cell" },
]

function compareComments(a: InboxRow, b: InboxRow, column: CommentColumn): number {
  switch (column) {
    case "account":
      return (a.account.handle || "~").localeCompare(b.account.handle || "~")
    case "status":
      return a.status.localeCompare(b.status)
    case "when":
      return time(a.updatedAt) - time(b.updatedAt)
    default:
      return a.author.localeCompare(b.author)
  }
}

/**
 * Comments left under this project's posts on the network (part 37), read
 * when the app's notification said one arrived. Each opens beside the list
 * with a suggested answer; nothing is sent until Send is pressed.
 */
export function AppCommentsTable({
  network,
  tabs,
  controls,
  menu,
  rows,
  selectedId,
  onOpen,
  onRefresh,
  emptyText,
}: {
  /** YouTube's comments are listed here too, under its videos (YouTube task, part 9). */
  network: PhoneAppNetwork | "youtube"
  tabs: React.ReactNode
  controls: React.ReactNode
  /** The project's ⋮, last in the header. */
  menu?: React.ReactNode
  rows: InboxRow[]
  selectedId: string | null
  onOpen: (id: string) => void
  onRefresh: () => Promise<void>
  /** What the empty list says, when the network hears of comments another way. */
  emptyText?: string
}) {
  const { sort, direction, toggleSort } = useRememberedTableSort<CommentColumn>(`content-app-comments-${network}`, COMMENT_SORTS, { sort: "when", direction: "desc" })
  const selection = useSelection()
  const mass = useMassSelect(selection.clear)
  const [busy, setBusy] = React.useState(false)
  const sorted = React.useMemo(() => {
    const factor = direction === "asc" ? 1 : -1
    return [...rows].sort((a, b) => factor * compareComments(a, b, sort))
  }, [direction, rows, sort])
  const visibleIds = sorted.map((row) => row.id)

  async function skip(ids: string[]) {
    setBusy(true)
    try {
      await skipInboxItems(ids)
      selection.clear()
      await onRefresh()
    } catch (failure) {
      showErrorToast(getPhoneAppErrorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <ListHeader
        tabs={tabs}
        selected={
          mass.on && selection.selected.size ? (
            <>
              <DashboardToolbarButton type="button" variant="ghost" onClick={selection.clear}>
                Clear {selection.selected.size} selected
              </DashboardToolbarButton>
              <DashboardToolbarButton type="button" variant="outline" disabled={busy} onClick={() => void skip([...selection.selected])}>
                {busy ? <Loader2Icon className="size-4 animate-spin" /> : <XIcon className="size-4" />}
                Skip ({selection.selected.size})
              </DashboardToolbarButton>
            </>
          ) : null
        }
        primary={controls}
        menuLabel="More for these comments"
        search={null}
        massSelect={{ on: mass.on, onToggle: mass.toggle }}
        end={menu}
      />
      <div className={LIST_BOX}>
      <CrmTable<CommentColumn>
        columns={COMMENT_COLUMNS}
        sort={sort}
        direction={direction}
        onSort={toggleSort}
        select={mass.on ? { noun: "comments", checked: selection.selectAllState(visibleIds), onToggle: () => selection.toggleVisible(visibleIds) } : null}
        empty={
          rows.length
            ? null
            : (emptyText ?? `No comments yet. When ${NETWORK_NAMES[network]} tells a phone someone commented on one of its posts, the phone reads it and it shows here.`)
        }
      >
        {sorted.map((row) => {
          const line = row.lines[row.lines.length - 1]
          const name = handleWords(network, row.account.handle) || "your account"
          return (
            <CrmTableRow
              key={row.id}
              open={row.id === selectedId}
              label={`The comment by ${row.author}`}
              cog={false}
              buttons={
                row.status === "open" && !busy
                  ? [{ label: `Skip the comment by ${row.author}: put it away without answering`, icon: <XIcon className="size-4" />, onPress: () => void skip([row.id]) }]
                  : []
              }
              tick={{ shown: mass.on, ticked: selection.selected.has(row.id), onToggle: () => selection.toggle(row.id) }}
              onOpen={() => onOpen(row.id)}
            >
              <MainCell
                name={`${row.author}: ${line?.text ?? ""}`}
                line={row.thread ? `Under "${row.thread}"` : "Under one of its posts"}
                strong={row.status === "open"}
              />
              <TableCell column="meta" className="hidden max-w-32 @4xl:table-cell">
                <span className="block truncate">{name}</span>
              </TableCell>
              <TableCell column="meta">
                <span className={cn(row.status === "open" ? "font-medium" : "text-muted-foreground", row.lastError && "text-destructive")}>
                  {row.lastError ? "Answer failed" : INBOX_STATUS_WORDS[row.status]}
                </span>
              </TableCell>
              <TableCell column="mutedMeta" className="hidden @2xl:table-cell">
                {postedDateText(new Date(row.updatedAt))}
              </TableCell>
            </CrmTableRow>
          )
        })}
      </CrmTable>
      </div>
    </>
  )
}
