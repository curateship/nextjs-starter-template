import * as React from "react"
import { MessageCircleReplyIcon, RefreshCwIcon } from "lucide-react"

import { InView } from "@/components/content-app/empty-line"
import { useLocalList } from "@/components/content-app/local-list"
import { PageList } from "@/components/content-app/page-list"
import { When } from "@/components/content-app/when"
import type { CrmFrame } from "@/components/crm/crm-frame"
import { EmptyRecord } from "@/components/crm/record-frame"
import type { RecordAction } from "@/components/shared/record-footer"
import { NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import { type RecordWork, useRecordWork } from "@/components/shared/three-panel/record-actions"
import { ViewMenu } from "@/components/shared/view-menu"
import { accountName, CommentRecordById, commentTitle } from "@/components/social/comments/comment-record"
import { NetworkIcon } from "@/components/social/network-icon"
import { useEveryProject } from "@/components/social/project-names"
import { type SkipFinds, skipFindsAction } from "@/components/social/post-record"
import { ErrorRow } from "@/components/ui/error-row"
import { checkComments, getCommentsErrorMessage } from "@/lib/api/social/comments"
import { getRedditErrorMessage } from "@/lib/api/social/reddit/keywords"
import { getTodayErrorMessage, loadToday, type TodayView } from "@/lib/api/social/today"
import { useRememberedTableSort } from "@/lib/content-app/remembered-sort"
import { plural } from "@/lib/format/plural"
import { sortRows } from "@/lib/hooks/use-table-sort"
import { useListSearchNavigate } from "@/lib/nav/list-search"
import { MAX_CHECKS_PER_PRESS } from "@/lib/social/options"

export type TodayPost = TodayView["posts"][number]
type Reply = TodayView["replies"][number] & { id: string }

const POST_COLUMNS = ["post", "project", "subreddit", "posted", "replies"] as const
type PostColumn = (typeof POST_COLUMNS)[number]
const postDirection = (column: PostColumn) => (column === "project" || column === "subreddit" ? "asc" : "desc")

const REPLY_COLUMNS = ["post", "project", "account", "toAnswer"] as const
type ReplyColumn = (typeof REPLY_COLUMNS)[number]
const replyDirection = (column: ReplyColumn) => (column === "toAnswer" ? "desc" : "asc")

type TodayProps = {
  frame: CrmFrame
  tabs: React.ReactNode
  filter: React.ReactNode
  /** What else the header holds after Filter. */
  view: React.ReactNode
  primary: React.ReactNode
  search: { q?: string; open?: string; page?: number; size?: number }
  windows: React.ReactNode
}

/**
 * Today: the Strong fit posts and the replies waiting for an answer, best
 * first, so the morning round is one list. Tyler, 14 Oct 2026: "Today and
 * comments can be part of the views tabs". Posts or Replies is a dropdown
 * after Filter, kept in the address. A post opens with the same comment box as
 * on To look at, and a reply opens the comment it answers, with a box under
 * each reply. Nothing here sends anything.
 */
export function TodayList({
  projectId,
  replies,
  onReplies,
  known,
  onSkip,
  record,
  ...props
}: TodayProps & {
  /** The project whose Today is listed; null lists every project's, each row naming its project. */
  projectId: string | null
  replies: boolean
  onReplies: (replies: boolean) => void
  /** False once the open post turned out to be gone. */
  known: boolean
  onSkip: SkipFinds
  /** The open post, handed what can be done to it. */
  record: (actions: RecordAction[], row: TodayPost | null) => React.ReactNode
}) {
  const [view, setView] = React.useState<TodayView | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const refresh = React.useCallback(
    (): Promise<void> =>
      loadToday(projectId).then(
        (next) => {
          setView(next)
          setError(null)
        },
        (failure: unknown) => setError(getTodayErrorMessage(failure))
      ),
    [projectId]
  )
  React.useEffect(() => {
    void refresh()
  }, [refresh])

  const shared = {
    ...props,
    loading: !view && !error,
    instead: error && !view ? <ErrorRow message={error} onRetry={() => void refresh()} className="p-4" /> : undefined,
    refresh,
    view: (
      <>
        <ViewMenu
          label="What waits for an answer"
          value={replies ? "replies" : "posts"}
          onValueChange={(next) => onReplies(next === "replies")}
          choices={[
            { value: "posts", label: "Posts", count: view?.posts.length },
            { value: "replies", label: "Replies", count: view?.replies.length },
          ]}
        />
        {props.view}
      </>
    ),
  }
  return replies ? (
    <TodayReplies {...shared} rows={view?.replies ?? []} />
  ) : (
    <TodayPosts {...shared} rows={view?.posts ?? []} known={known} onSkip={onSkip} record={record} />
  )
}

type PartProps = TodayProps & { loading: boolean; instead: React.ReactNode; refresh: () => Promise<void> }

const POST_NOUN = { one: "post", many: "posts" }
const postName = (row: TodayPost) => commentTitle(row.title)

function TodayPosts({
  rows,
  known,
  loading,
  refresh,
  search,
  onSkip,
  record,
  frame,
  windows,
  ...header
}: PartProps & {
  rows: TodayPost[]
  known: boolean
  onSkip: SkipFinds
  record: (actions: RecordAction[], row: TodayPost | null) => React.ReactNode
}) {
  const everyProject = useEveryProject()
  const setListSearch = useListSearchNavigate()
  const { sort, direction, toggleSort, pickSort, usualSort, resetSort } = useRememberedTableSort<PostColumn>("content-today-posts", POST_COLUMNS, { sort: "post", direction: "desc" }, postDirection)
  const q = search.q ?? ""
  const needle = q.trim().toLowerCase()
  const order = new Map(rows.map((row, index) => [row.id, rows.length - index]))
  const found = sortRows(
    rows.filter((row) => !needle || `${row.title}\n${row.subreddit}`.toLowerCase().includes(needle)),
    { sort, direction },
    {
      // The list's own order is the ranking, so "post" sorts by it rather than by title.
      post: (row) => order.get(row.id) ?? 0,
      project: (row) => row.project.name.toLowerCase(),
      subreddit: (row) => row.subreddit.toLowerCase(),
      posted: (row) => (row.postedAt ? new Date(row.postedAt).getTime() : 0),
      replies: (row) => row.commentCount,
    }
  )
  const work = useRecordWork({ describeError: getRedditErrorMessage, refresh })
  const { list, shown, pager } = useLocalList({
    noun: POST_NOUN,
    rows: found,
    nameOf: postName,
    search,
    known: loading || known,
    filterKey: `posts|${q}`,
    sortKey: `${sort}|${direction}`,
    work,
    describeError: getRedditErrorMessage,
  })
  const actionsOf = (row: TodayPost) => [skipFindsAction({ ids: [row.id], leave: true, list, work, skip: onSkip })]
  const openRow = rows.find((row) => row.id === search.open) ?? null

  return frame({
    ids: list.ids,
    showMiddleFor: list.listKey,
    showRightFor: list.showRightFor,
    windows,
    middle: (
      <PageList<TodayPost, PostColumn>
        {...header}
        name="content-today-posts"
        list={list}
        rows={shown}
        search={{ value: q, label: "Search today's posts by title or subreddit" }}
        main={{
          key: "post",
          label: "Post",
          cell: (row) => ({
            name: postName(row),
            line: (
              <>
                <span className="@lg:hidden">{[everyProject ? row.project.name : null, `r/${row.subreddit}`, `${row.commentCount.toLocaleString()} ${plural(row.commentCount, "reply", "replies")}`].filter(Boolean).join(" · ")}</span>
                <span className="hidden @lg:inline">{row.reason}</span>
              </>
            ),
          }),
        }}
        columns={[
          ...(everyProject
            ? [{ key: "project" as const, label: "Project", className: "hidden md:hidden @3xl:table-cell", cellClassName: "max-w-32", cell: (row: TodayPost) => <span className="block truncate">{row.project.name}</span> }]
            : []),
          { key: "subreddit", label: "Where", className: "hidden md:hidden @lg:table-cell", cellClassName: "max-w-36", cell: (row) => <span className="block truncate">r/{row.subreddit}</span> },
          { key: "posted", label: "Posted", className: "hidden md:hidden @2xl:table-cell", cell: (row) => <When at={row.postedAt} never="Unknown" /> },
          { key: "replies", label: "Replies", className: "hidden md:hidden @lg:table-cell", cellClassName: "tabular-nums", cell: (row) => row.commentCount.toLocaleString() },
        ]}
        sort={sort}
        direction={direction}
        // Best first has no other way round, as on To look at.
        onSort={(column) => (column === "post" ? pickSort("post", "desc") : toggleSort(column))}
        usualSort={usualSort}
        onSortReset={resetSort}
        actions={actionsOf}
        bulk={{ actions: [skipFindsAction({ ids: list.ticked, leave: true, list, work, skip: onSkip })] }}
        empty={
          loading ? null : needle ? (
            <NoMatches words={q} noun="posts" onClear={() => setListSearch({ q: undefined, page: undefined })} />
          ) : (
            <InView>{everyProject ? "No Strong fit posts are waiting in any project." : "No Strong fit posts are waiting in this project."}</InView>
          )
        }
        pager={pager}
      />
    ),
    right: {
      label: "Post",
      showLabel: "Show the post",
      content: list.openId ? (
        record(openRow ? actionsOf(openRow) : [], openRow)
      ) : loading ? null : (
        <EmptyRecord
          title="Post"
          icon={<NetworkIcon network="reddit" />}
          line={needle ? NO_MATCH_LINE : "A post opens here, with what people replied and the comment you would send."}
          hideLabel="Hide the post"
        />
      ),
    },
  })
}

const REPLY_NOUN = { one: "comment", many: "comments" }
const replyName = (row: Reply) => commentTitle(row.postTitle)

/** Check again reads the comments on Reddit, a click's worth at a time; the rest stay ticked. */
function checkAgain(ids: readonly string[], work: RecordWork, changeMany: ReturnType<typeof useLocalList>["list"]["changeMany"]): RecordAction {
  return {
    tick: "check",
    label: "Check again",
    short: "Check",
    icon: RefreshCwIcon,
    act: () =>
      void work.run(() =>
        changeMany(
          ids,
          async () => {
            const { completed, skipped } = await checkComments(ids.slice(0, MAX_CHECKS_PER_PRESS))
            return {
              done: completed,
              same: [],
              kept: [
                ...skipped.map((id) => ({ id, reason: "it is being read already" })),
                ...ids.slice(MAX_CHECKS_PER_PRESS).map((id) => ({ id, reason: `${MAX_CHECKS_PER_PRESS} go at a time` })),
              ],
            }
          },
          { could: "could not be checked" }
        )
      ),
  }
}

function TodayReplies({ rows: read, loading, refresh, search, frame, windows, ...header }: PartProps & { rows: TodayView["replies"] }) {
  const everyProject = useEveryProject()
  const setListSearch = useListSearchNavigate()
  const { sort, direction, toggleSort, usualSort, resetSort } = useRememberedTableSort<ReplyColumn>("content-today-replies", REPLY_COLUMNS, { sort: "toAnswer", direction: "desc" }, replyDirection)
  const q = search.q ?? ""
  const needle = q.trim().toLowerCase()
  const rows: Reply[] = read.map((row) => ({ ...row, id: row.commentId }))
  const found = sortRows(
    rows.filter((row) => !needle || `${row.postTitle}\n${row.subreddit}\n${row.latest.text}\n${row.latest.author}\n${row.account.handle}`.toLowerCase().includes(needle)),
    { sort, direction },
    {
      post: (row) => row.postTitle.toLowerCase(),
      project: (row) => row.project.name.toLowerCase(),
      account: (row) => row.account.handle.toLowerCase() || "~",
      toAnswer: (row) => row.toAnswer,
    }
  )
  const openRow = rows.find((row) => row.id === search.open) ?? null
  const work = useRecordWork({ describeError: getCommentsErrorMessage, refresh })
  const { list, shown, pager } = useLocalList({
    noun: REPLY_NOUN,
    rows: found,
    nameOf: replyName,
    search,
    known: loading || openRow !== null,
    filterKey: `replies|${q}`,
    sortKey: `${sort}|${direction}`,
    work,
    describeError: getCommentsErrorMessage,
  })

  return frame({
    ids: list.ids,
    showMiddleFor: list.listKey,
    showRightFor: list.showRightFor,
    windows,
    middle: (
      <PageList<Reply, ReplyColumn>
        {...header}
        name="content-today-replies"
        list={list}
        rows={shown}
        search={{ value: q, label: "Search today's replies by their words, post or account" }}
        main={{
          key: "post",
          label: "Your comment on",
          cell: (row) => ({ name: replyName(row), line: `${row.latest.author ? `u/${row.latest.author}: ` : ""}${row.latest.text}` }),
        }}
        columns={[
          ...(everyProject
            ? [{ key: "project" as const, label: "Project", className: "hidden md:hidden @3xl:table-cell", cellClassName: "max-w-32", cell: (row: Reply) => <span className="block truncate">{row.project.name}</span> }]
            : []),
          { key: "account", label: "Account", className: "hidden md:hidden @2xl:table-cell", cellClassName: "max-w-32", cell: (row) => <span className="block truncate">{accountName(row.account.handle)}</span> },
          { key: "toAnswer", label: "To answer", cellClassName: "tabular-nums", cell: (row) => row.toAnswer.toLocaleString() },
        ]}
        sort={sort}
        direction={direction}
        onSort={toggleSort}
        usualSort={usualSort}
        onSortReset={resetSort}
        actions={(row) => [checkAgain([row.id], work, list.changeMany)]}
        bulk={{ actions: [checkAgain(list.ticked, work, list.changeMany)] }}
        empty={
          loading ? null : needle ? (
            <NoMatches words={q} noun="replies" onClear={() => setListSearch({ q: undefined, page: undefined })} />
          ) : (
            <InView>No replies are waiting for an answer.</InView>
          )
        }
        pager={pager}
      />
    ),
    right: {
      label: "Comment",
      showLabel: "Show the comment",
      content: openRow ? (
        <CommentRecordById key={openRow.id} commentId={openRow.id} projectId={openRow.project.id} work={work} />
      ) : loading ? null : (
        <EmptyRecord
          title="Comment"
          icon={<MessageCircleReplyIcon aria-hidden />}
          line={needle ? NO_MATCH_LINE : "A comment of yours opens here, with the replies to answer."}
          hideLabel="Hide the comment"
        />
      ),
    },
  })
}
