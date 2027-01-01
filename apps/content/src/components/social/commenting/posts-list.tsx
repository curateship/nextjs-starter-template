import * as React from "react"
import { Link } from "@tanstack/react-router"
import { ExternalLinkIcon, EyeOffIcon } from "lucide-react"

import { textLinkClassName } from "@/components/content-app/text-link"
import { EmptyLine, EmptyLineButton, InView } from "@/components/content-app/empty-line"
import { useLocalList } from "@/components/content-app/local-list"
import { PageList } from "@/components/content-app/page-list"
import { When } from "@/components/content-app/when"
import type { CrmFrame } from "@/components/crm/crm-frame"
import { EmptyRecord } from "@/components/crm/record-frame"
import type { RecordAction } from "@/components/shared/record-footer"
import { NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import type { RecordWork } from "@/components/shared/three-panel/record-actions"
import type { CommentingDef, FoundPost, PostsTab } from "@/components/social/commenting/commenting-types"
import { PostChips } from "@/components/social/commenting/post-chips"
import { Hint } from "@/components/social/hint"
import { NetworkIcon } from "@/components/social/network-icon"
import { type SkipFinds, skipFindsAction } from "@/components/social/post-record"
import { useEveryProject } from "@/components/social/project-names"
import { ErrorRow } from "@/components/ui/error-row"
import { useRememberedTableSort } from "@/lib/content-app/remembered-sort"
import { sortRows } from "@/lib/hooks/use-table-sort"
import { useListSearchNavigate } from "@/lib/nav/list-search"
import { shortCount } from "@/lib/social/x/wording"

const BANDS = [
  { key: "strong", label: "Strong fit" },
  { key: "possible", label: "Possible" },
  { key: "low", label: "Low fit" },
] as const

const nameOf = (post: FoundPost) => post.title
// A name sorts A to Z first, a figure or a day biggest first. Post is the best-fit order, best first.
const directionFor = (column: string) => (column === "project" || column === "by" ? "asc" : "desc")

/** A figure's column and the key it is sorted and hidden by. */
export const figureKey = (label: string) => label.toLowerCase()

/** What a figure shows: nothing is ever a 0 that was not read. */
export const figureWords = (value: number | null | undefined) => (value === null || value === undefined ? <span className="text-muted-foreground">Not read yet</span> : shortCount(value))

/**
 * X's, LinkedIn's and Medium's posts, best to answer first, grouped under the
 * three named bands Reddit's have (Polish/22 Part D12). The score is never
 * shown; hovering a row's words says why it is where it is. It is Today's list
 * of the strongest too, where every row is a Strong fit.
 */
export function PostsList({
  def,
  tab,
  today = false,
  frame,
  tabs,
  filter,
  view,
  primary,
  menuItems,
  notice,
  windows,
  search,
  rows,
  loading,
  known,
  error,
  onRetry,
  hasKeywords,
  canSearch,
  onNewKeyword,
  work,
  onSkip,
  onHide,
  record,
}: {
  def: Pick<CommentingDef<never, never, never>, "network" | "name" | "post" | "reply" | "figures" | "describeError" | "emptyLine" | "searchLine">
  tab: PostsTab
  today?: boolean
  frame: CrmFrame
  tabs: React.ReactNode
  filter: React.ReactNode
  view: React.ReactNode
  primary: React.ReactNode
  menuItems: React.ComponentProps<typeof PageList>["menuItems"]
  notice: React.ReactNode
  windows: React.ReactNode
  search: { q?: string; open?: string; page?: number; size?: number }
  rows: FoundPost[]
  loading: boolean
  /** False once the open post turned out to be gone. */
  known: boolean
  error: string | null
  onRetry: () => void
  hasKeywords: boolean
  /** False with no search account, or no reader on Medium. */
  canSearch: boolean
  onNewKeyword: () => void
  work: RecordWork
  onSkip: SkipFinds
  onHide: (postId: string, kind: string) => Promise<unknown>
  /** The open post, handed what can be done to it. */
  record: (openId: string, row: FoundPost | null, actions: RecordAction[]) => React.ReactNode
}) {
  const everyProject = useEveryProject()
  const setListSearch = useListSearchNavigate()
  const key = `content-${def.network}-${today ? "today-posts" : "finds"}`
  const columns = React.useMemo(() => ["post", "project", "by", "posted", ...def.figures.map((figure) => figureKey(figure.label))], [def])
  const { sort, direction, toggleSort, pickSort } = useRememberedTableSort<string>(key, columns, { sort: "post", direction: "desc" }, directionFor)
  const q = search.q ?? ""
  const figureAt = (label: string) => def.figures.findIndex((figure) => figureKey(figure.label) === label)
  const sorted = sortRows(
    rows,
    { sort, direction },
    {
      post: (post: FoundPost) => post.rank,
      project: (post: FoundPost) => post.projectName.toLowerCase(),
      by: (post: FoundPost) => post.by.toLowerCase(),
      posted: (post: FoundPost) => (post.postedAt ? new Date(post.postedAt).getTime() : 0),
      ...Object.fromEntries(def.figures.map((figure) => [figureKey(figure.label), (post: FoundPost) => post.figures[figureAt(figureKey(figure.label))] ?? -1])),
    }
  )
  const { list, shown, pager } = useLocalList({
    noun: def.post,
    rows: sorted,
    nameOf,
    search,
    known: loading || known,
    filterKey: `${today ? "today" : tab}|${q}`,
    sortKey: `${sort}|${direction}`,
    work,
    describeError: def.describeError,
  })
  const actionsOf = (post: FoundPost): RecordAction[] => [
    ...(post.status === "new" || post.status === "shortlisted" ? [skipFindsAction({ ids: [post.id], leave: tab === "new", list, work, skip: onSkip })] : []),
    { tick: "open", label: `Open on ${def.name}`, short: "Open", icon: ExternalLinkIcon, act: () => void window.open(post.url, "_blank", "noopener,noreferrer") },
    // A post already answered is never hidden, and hiding reaches every project.
    ...(post.status === "commented"
      ? []
      : post.hides.map((hide) => ({ tick: `hide-${hide.kind}`, label: hide.label, short: "Hide", icon: EyeOffIcon, destructive: true, act: () => work.act(post.id, () => onHide(post.id, hide.kind)) }))),
  ]
  const openRow = rows.find((post) => post.id === list.openId) ?? null
  const searched = Boolean(q.trim())
  const emptyLine = (() => {
    if (today) return everyProject ? `No Strong fit ${def.post.many} are waiting in any project.` : `No Strong fit ${def.post.many} are waiting in this project.`
    if (tab === "replied") return `Nothing replied to yet. A ${def.post.one} you answer moves here.`
    if (tab === "skipped") return "Nothing skipped."
    if (!hasKeywords) return `Click New keyword, and the ${def.post.many} it finds show here.`
    return def.emptyLine
  })()

  return frame({
    ids: list.ids,
    showMiddleFor: list.listKey,
    showRightFor: list.showRightFor,
    windows,
    middle: (
      <PageList<FoundPost, string>
        name={key}
        list={list}
        rows={shown}
        tabs={tabs}
        search={{ value: q, label: `Search these ${def.post.many} by their words or writer` }}
        filter={filter}
        view={view}
        primary={primary}
        menuItems={menuItems}
        notice={notice}
        groups={sort === "post" && !today ? BANDS.map((band) => ({ ...band, has: (post: FoundPost) => post.band === band.key })) : undefined}
        main={{
          key: "post",
          label: def.post.one[0].toUpperCase() + def.post.one.slice(1),
          cell: (post) => ({
            name: post.title,
            line: (
              <>
                {/* A phone has no other column, so the row says who wrote it and how busy it is (Part 52). */}
                <span className="@lg:hidden">
                  {[everyProject ? post.projectName : null, post.by, ...def.figures.map((figure, index) => (post.figures[index] === null || post.figures[index] === undefined ? null : `${shortCount(post.figures[index])} ${figureKey(figure.label)}`))].filter(Boolean).join(" · ")}
                </span>
                <span className="hidden @lg:inline">
                  <Hint label={post.reason}>
                    <span>{today ? post.reason : post.keywords.length ? `Found by ${post.keywords.join(", ")}` : post.reason}</span>
                  </Hint>
                </span>
              </>
            ),
            children: post.chips.length ? <PostChips chips={post.chips} /> : null,
          }),
        }}
        columns={[
          ...(everyProject
            ? [{ key: "project", label: "Project", className: "hidden md:hidden @3xl:table-cell", cellClassName: "max-w-32", cell: (post: FoundPost) => <span className="block truncate">{post.projectName}</span> }]
            : []),
          { key: "by", label: "By", className: "hidden md:hidden @5xl:table-cell", cellClassName: "max-w-36", cell: (post) => <span className="block truncate">{post.by}</span> },
          { key: "posted", label: "Posted", className: "hidden md:hidden @2xl:table-cell", cell: (post) => <When at={post.postedAt} never="Unknown" /> },
          ...def.figures.map((figure, index) => ({
            key: figureKey(figure.label),
            label: figure.label,
            className: index ? "hidden md:hidden @5xl:table-cell" : "hidden md:hidden @2xl:table-cell",
            cellClassName: "tabular-nums",
            cell: (post: FoundPost) => figureWords(post.figures[index]),
          })),
        ]}
        sort={sort}
        direction={direction}
        // Post is the best-fit order, which has no other way round.
        onSort={(column) => (column === "post" ? pickSort("post", "desc") : toggleSort(column))}
        onSortReset={() => pickSort("post", "desc")}
        actions={actionsOf}
        // Only posts still to look at can be ticked: a skipped one is skipped already, and one answered never is.
        bulk={tab === "new" ? { actions: [skipFindsAction({ ids: list.ticked, leave: true, list, work, skip: onSkip })] } : null}
        instead={error ? <ErrorRow message={`The ${def.post.many} could not be read. ${error}`} onRetry={onRetry} className="p-4" /> : undefined}
        empty={
          loading ? null : searched ? (
            <NoMatches words={q} noun={def.post.many} onClear={() => setListSearch({ q: undefined, page: undefined })} />
          ) : (
            <InView>
              {tab === "new" && !today ? <EmptyLine line={emptyLine} action={canSearch || !hasKeywords ? <EmptyLineButton label="New keyword" onClick={onNewKeyword} /> : undefined} /> : emptyLine}
            </InView>
          )
        }
        pager={pager}
      />
    ),
    right: {
      label: def.post.one[0].toUpperCase() + def.post.one.slice(1),
      showLabel: `Show the ${def.post.one} and your ${def.reply.one}`,
      content: list.openId ? (
        record(list.openId, openRow, openRow ? actionsOf(openRow) : [])
      ) : loading ? null : (
        <EmptyRecord
          title={def.post.one[0].toUpperCase() + def.post.one.slice(1)}
          icon={<NetworkIcon network={def.network} />}
          line={searched ? [NO_MATCH_LINE, def.searchLine].filter(Boolean).join(" ") : `A ${def.post.one} opens here, with what people answered and the ${def.reply.one} you would send.`}
          hideLabel={`Hide the ${def.post.one}`}
        />
      ),
    },
  })
}

/** "Settings → Behaviour", the page where a search account or Medium's reader is picked (Part 26). */
export function BehaviourLink() {
  return (
    <Link to="/admin/settings/$tab" params={{ tab: "behaviour" }} className={textLinkClassName}>
      Settings → Behaviour
    </Link>
  )
}
