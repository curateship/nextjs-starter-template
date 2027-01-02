import { AlertTriangleIcon, CalendarIcon, MapPinIcon, MessageSquareTextIcon, RefreshCwIcon, TagIcon, UserIcon, XIcon } from "lucide-react"
import { useNavigate } from "@tanstack/react-router"

import { InView } from "@/components/content-app/empty-line"
import { useLocalList } from "@/components/content-app/local-list"
import { PageList } from "@/components/content-app/page-list"
import { When } from "@/components/content-app/when"
import { EmptyRecord, RecordFrame } from "@/components/crm/record-frame"
import { PanelCard } from "@/components/shared/panel-card"
import { PropertyDate, PropertyFact, PropertyLong, PropertyRows } from "@/components/shared/property-rows"
import { RecordDetails } from "@/components/shared/record-details"
import { type RecordAction, RecordFooter } from "@/components/shared/record-footer"
import { RecordNotice } from "@/components/shared/record-status"
import { STATUS_DOT, StatusLabel } from "@/components/shared/status-label"
import { NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import { useRecordWork } from "@/components/shared/three-panel/record-actions"
import { openOnRedditAction } from "@/components/social/reddit/finds-list"
import { dismissFailed, getCommentsErrorMessage, type FailureRow } from "@/lib/api/social/comments"
import { commentingAddress } from "@/lib/content-app/commenting-search"
import { useRememberedTableSort } from "@/lib/content-app/remembered-sort"
import { sortRows } from "@/lib/hooks/use-table-sort"
import { useListSearchNavigate } from "@/lib/nav/list-search"

import { Hint } from "../hint"
import { accountName } from "./comment-record"
import type { CommentsListProps } from "./sent-list"

const COLUMNS = ["what", "account", "why", "when"] as const
type SortColumn = (typeof COLUMNS)[number]
const directionFor = (column: SortColumn) => (column === "when" ? "desc" : "asc")
const NOUN = { one: "failure", many: "failures" }

const KIND_WORDS: Record<FailureRow["kind"], string> = { comment: "Comment", reply: "Answer to a reply", submit: "Post of your own" }

const nameOf = (row: FailureRow) => (row.kind === "submit" ? row.title || "A post with no title" : row.post?.title || "A post that is no longer saved")
const accountOf = (row: FailureRow) => (row.account ? accountName(row.account.handle) : "Account gone")
/** One whose browser stopped part-way may be on Reddit anyway, so it says so. */
const statusOf = (row: FailureRow) => (row.mayHaveLanded ? ({ label: "May be on Reddit", tone: "waiting" } as const) : ({ label: "Failed", tone: "wrong" } as const))

/**
 * The comments and answers that did not reach Reddit, newest first.
 *
 * A failure is never tried again by itself, because a second go could post
 * twice. One whose browser stopped part-way may be on Reddit anyway, so it
 * says so and offers the post to check by eye. Try again puts the words back
 * where they were written, and Post still needs a click. Dismiss takes a row
 * off this list once it has been dealt with; the record stays.
 */
export function FailedList({
  rows,
  loading,
  search,
  refresh,
  ...header
}: CommentsListProps & { rows: FailureRow[]; loading: boolean }) {
  const navigate = useNavigate()
  const setListSearch = useListSearchNavigate()
  const q = search.q ?? ""
  const needle = q.trim().toLowerCase()
  const { sort, direction, toggleSort, usualSort, resetSort } = useRememberedTableSort<SortColumn>("content-comments-failed", COLUMNS, { sort: "when", direction: "desc" }, directionFor)
  const found = sortRows(
    rows.filter((row) => !needle || `${nameOf(row)}\n${row.text}\n${row.reason}\n${row.subreddit}\n${row.account?.handle ?? ""}`.toLowerCase().includes(needle)),
    { sort, direction },
    {
      what: (row) => nameOf(row).toLowerCase(),
      account: (row) => row.account?.handle.toLowerCase() || "~",
      // The ones that may be on Reddit anyway first when sorting up.
      why: (row) => `${row.mayHaveLanded ? 0 : 1}${row.reason.toLowerCase()}`,
      when: (row) => new Date(row.failedAt).getTime(),
    }
  )
  const openRow = rows.find((row) => row.id === search.open) ?? null
  const work = useRecordWork({ describeError: getCommentsErrorMessage, refresh })
  const { list, shown, pager } = useLocalList({
    noun: NOUN,
    rows: found,
    nameOf,
    search,
    known: loading || openRow !== null,
    filterKey: q,
    sortKey: `${sort}|${direction}`,
    work,
    describeError: getCommentsErrorMessage,
  })

  const dismiss = (ids: readonly string[], leave: boolean): RecordAction => ({
    tick: "dismiss",
    label: "Dismiss",
    icon: XIcon,
    act: () =>
      void work.run(() =>
        list.changeMany(
          ids,
          async () => {
            const { completed, skipped } = await dismissFailed([...ids])
            return { done: completed, same: [], kept: skipped.map((id) => ({ id, reason: "it is gone" })) }
          },
          { leave, could: "could not be dismissed" }
        )
      ),
  })

  /**
   * Where the words go back to: a comment to its post on To look at, in its
   * project, with the box filled in, and an answer to its comment on Sent.
   * Neither sends anything.
   */
  const tryAgain = (row: FailureRow): (() => void) | null => {
    if (row.kind === "reply" && row.commentId) {
      const { commentId } = row
      return () => void navigate({ to: ".", search: (previous: Record<string, unknown>) => ({ ...previous, list: undefined, page: undefined, q: undefined, open: commentId }) })
    }
    const { projectId, post } = row
    if (row.kind !== "comment" || !projectId || !post) return null
    return () => void navigate({ to: "/admin/projects", search: commentingAddress("reddit", "new", { project: projectId, open: post.findId, retry: row.id }) })
  }

  const actionsOf = (row: FailureRow): RecordAction[] => {
    const again = tryAgain(row)
    return [
      ...(again ? [{ tick: "again", label: "Try again", icon: RefreshCwIcon, primary: true, act: again }] : []),
      ...(row.post ? [openOnRedditAction(row.post.url)] : []),
      dismiss([row.id], true),
    ]
  }

  return header.frame({
    ids: list.ids,
    showMiddleFor: list.listKey,
    showRightFor: list.showRightFor,
    windows: header.windows,
    middle: (
      <PageList<FailureRow, SortColumn>
        name="content-comments-failed"
        list={list}
        rows={shown}
        tabs={header.tabs}
        search={{ value: q, label: "Search failures by their words, post or reason" }}
        filter={header.filter}
        view={header.view}
        primary={header.primary}
        menuItems={header.menuItems}
        notice="These did not go out. Nothing is sent again until you click Post."
        main={{
          key: "what",
          label: "Failed",
          cell: (row) => ({
            name: nameOf(row),
            line: `${KIND_WORDS[row.kind]}${row.subreddit ? ` in r/${row.subreddit}` : ""} · ${row.text || "No words were saved."}`,
          }),
        }}
        columns={[
          { key: "account", label: "Account", className: "hidden md:hidden @4xl:table-cell", cellClassName: "max-w-32", cell: (row) => <span className="block truncate">{accountOf(row)}</span> },
          {
            key: "why",
            label: "Why",
            cellClassName: "max-w-72",
            cell: (row) => (
              <span className="flex min-w-0 items-center gap-2">
                <StatusLabel tone={statusOf(row).tone}>{statusOf(row).label}</StatusLabel>
                <Hint label={row.reason}>
                  <span className="hidden min-w-0 truncate text-muted-foreground @2xl:inline">{row.reason}</span>
                </Hint>
              </span>
            ),
          },
          { key: "when", label: "When", className: "hidden md:hidden @3xl:table-cell", cell: (row) => <When at={row.failedAt} /> },
        ]}
        sort={sort}
        direction={direction}
        onSort={toggleSort}
        usualSort={usualSort}
        onSortReset={resetSort}
        actions={actionsOf}
        rowIcons={["again"]}
        bulk={{ actions: [dismiss(list.ticked, true)] }}
        empty={
          loading ? null : needle ? (
            <NoMatches words={q} noun="failures" onClear={() => setListSearch({ q: undefined, page: undefined })} />
          ) : (
            <InView>Nothing failed. Everything you sent went out.</InView>
          )
        }
        pager={pager}
      />
    ),
    right: {
      label: "Failure",
      showLabel: "Show the failure",
      content: openRow ? (
        <FailureRecord key={openRow.id} row={openRow} actions={actionsOf(openRow)} />
      ) : loading ? null : (
        <EmptyRecord title="Failure" icon={<AlertTriangleIcon aria-hidden />} line={needle ? NO_MATCH_LINE : "What does not go out opens here, with its words and the reason."} hideLabel="Hide the failure" />
      ),
    },
  })
}

function FailureRecord({ row, actions }: { row: FailureRow; actions: RecordAction[] }) {
  const status = statusOf(row)
  return (
    <RecordFrame
      avatar={<AlertTriangleIcon aria-hidden />}
      title={nameOf(row)}
      status={{ label: status.label, dot: STATUS_DOT[status.tone] }}
      hideLabel="Hide the failure"
      body={
        <>
          {row.mayHaveLanded ? <RecordNotice>The browser stopped part-way, so it may have gone out. Open the post on Reddit and look before trying again.</RecordNotice> : null}
          <RecordDetails storageId="content-failed-comment-details">
            <PropertyRows>
              <PropertyFact icon={<TagIcon />} label="What" value={KIND_WORDS[row.kind]} />
              {row.subreddit ? <PropertyFact icon={<MapPinIcon />} label="Where" value={`r/${row.subreddit}`} /> : null}
              <PropertyFact icon={<UserIcon />} label="Account" value={accountOf(row)} />
              <PropertyFact icon={<CalendarIcon />} label="Failed" value={<PropertyDate value={row.failedAt} time />} />
              {/* The reason is a fact about the failure, so it is a line of Details, read whole. */}
              <PropertyLong icon={<AlertTriangleIcon />} label="Why">
                {row.reason}
              </PropertyLong>
            </PropertyRows>
          </RecordDetails>
          {row.text ? (
            <PanelCard icon={<MessageSquareTextIcon />} storageId="content-failed-comment-words" title="The words tried">
              <p className="text-sm whitespace-pre-wrap wrap-anywhere">{row.text}</p>
            </PanelCard>
          ) : null}
        </>
      }
      footer={<RecordFooter kind="content-failed-comment" defaults={["again", "dismiss"]} label="More for this failure" actions={actions} />}
    />
  )
}
