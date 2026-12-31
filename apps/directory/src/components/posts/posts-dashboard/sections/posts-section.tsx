import * as React from "react"
import {
  CopyIcon,
  FileTextIcon,
  ShapesIcon,
  SparklesIcon,
  TagIcon,
  Trash2Icon,
} from "lucide-react"

import { FilterRow } from "@/components/admin-dashboard/list-parts"
import { CrmListHeader, CrmRowMenu } from "@/components/crm/crm-row"
import { CrmTable, CrmTableRow, OpenBar } from "@/components/crm/crm-table"
import { EmptyRecord } from "@/components/crm/record-frame"
import { ListingTypeChip } from "@/components/directory/listing-type-chip"
import { PropertyChip } from "@/components/directory/property-rows"
import {
  ListPager,
  makeRecordCache,
  NO_MATCH_LINE,
  NoMatches,
  prefetchHandlers,
  PrefetchMark,
  useOpenFirstRow,
} from "@/components/directory/listings-dashboard/section-parts"
import { RowThumbnail } from "@/components/events/events-dashboard/row-thumbnail"
import type { PostsLoaded, PostsSectionProps } from "@/components/posts/posts-dashboard/load-section"
import { NewPostDropdown } from "@/components/posts/posts-dashboard/new-post-dropdown"
import { PostRecord, type SaveOpenPost } from "@/components/posts/posts-dashboard/post/post-record"
import { NewsletterMenuRow, useNewsletterPicks } from "@/components/newsletters/newsletter-picks"
import { useBulkChangeAsk } from "@/components/shared/bulk-change-menu"
import { DashboardTabs } from "@/components/shared/dashboard-tabs"
import { FilterPopover } from "@/components/shared/filter-popover"
import { SelectedMenu, SelectedMenuRow, SelectedMenuSeparator } from "@/components/shared/mass-select"
import { PanelReopenButton } from "@/components/shared/three-panels"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { TableCell } from "@/components/ui/table"
import {
  changePosts,
  copyPost,
  getPostErrorMessage,
  loadPostForEdit,
  removePosts,
  type PostBulkChange,
  type PostListRow,
} from "@/lib/api/posts/posts"
import type { BulkRecordChange } from "@/lib/bulk-change"
import { LISTING_VIEW_RANGE_LABELS, LISTING_VIEW_RANGES, readListingViewRange } from "@/lib/directory/listing-sort"
import { LISTING_TYPE_COLOR_CHIPS } from "@/lib/directory/listing-types"
import { formatDate } from "@/lib/format/format-time"
import { plural } from "@/lib/format/plural"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useBulkChange } from "@/lib/hooks/use-bulk-change"
import { useClearSelectionOnListChange } from "@/lib/hooks/use-clear-selection"
import { useLastValue } from "@/lib/hooks/use-last-value"
import { useSelection } from "@/lib/hooks/use-selection"
import { readOneOf, useListSearchNavigate, useListSort, useOpenRecord } from "@/lib/nav/list-search"
import { featuredText } from "@/lib/posts/post-featured"
import { POST_SORT_COLUMNS, postDefaultSort, postSortDirection, type PostSortColumn } from "@/lib/posts/post-sort"
import { POST_STAGES, POST_TAB_LABELS, POST_TABS, type PostTab } from "@/lib/posts/post-stages"
import { POST_SHOW_LABELS, POST_SHOWS, whyPostNeedsYou } from "@/lib/posts/post-upkeep"
import type { PostsSearch } from "@/lib/posts/posts-dashboard-search"
import { showErrorToast } from "@/lib/toast/error-toast"

type Data = Extract<PostsLoaded, { section: "posts" }>

/** One read per post, shared by a hover and the open, and dropped when the row is left. */
const postCache = makeRecordCache((id: string) => loadPostForEdit(id))

/** What Clear empties: the filters, and never the tab or the sort. */
const NO_FILTERS = {
  kind: undefined,
  category: undefined,
  series: undefined,
  show: undefined,
  days: undefined,
  page: undefined,
} satisfies PostsSearch

/** A change waiting for a yes. */
type Ask =
  | { kind: "delete"; ids: string[]; title: string | null }
  | { kind: "postKind"; kindId: string | null; name: string }

/**
 * The Posts row (task posts/01, Parts 1 and 3): the site's posts, searched,
 * sorted and paged on the server, as a list behind its tabs.
 *
 * - **Header:** the tabs, "N selected" (Set a category, Set a kind, Publish,
 *   Unpublish, Feature, Stop featuring, Delete), search, Select, Filter and
 *   New post.
 * - **Rows:** Duplicate, the cog and the bin; right-click holds Mass select,
 *   Duplicate and Delete.
 * - **Right:** the open post, which saves itself (`post-record.tsx`).
 *
 * Whatever changes a post from here first saves what was typed in the open one
 * (`saveOpenRef`), so its record can be read again without losing a word.
 */
export function PostsSection({ data, search, frame, onChanged }: PostsSectionProps<Data>) {
  const setListSearch = useListSearchNavigate()
  const setOpen = useOpenRecord()
  const q = search.q ?? ""
  const tab: PostTab = search.tab ?? "published"
  const viewDays = search.days ?? "all"
  // Needs you and Show bring their own order, the ones most worth a look first, until a heading is clicked.
  const sort =
    readOneOf(search.sort, POST_SORT_COLUMNS) ?? (tab === "needs-you" || search.show ? "none" : postDefaultSort(tab))
  const directionOf = (column: PostSortColumn | "none") => (column === "none" ? "desc" : postSortDirection(column))
  const direction = search.direction ?? directionOf(sort)
  const toggleSort = useListSort<PostSortColumn | "none">({ sort, direction }, directionOf)

  const [massSelect, setMassSelect] = React.useState(false)
  const selection = useSelection()
  const [rightClick, setRightClick] = React.useState<{ id: string; x: number; y: number } | null>(null)
  const newsletters = useNewsletterPicks("posts")
  const [ask, setAsk] = React.useState<Ask | null>(null)
  // Held through the window's closing fade, so its words stay.
  const lastAsk = useLastValue(ask)
  const [run, busy] = useAsyncAction(getPostErrorMessage)
  const [pressedId, setPressedId] = React.useState<string>()
  /** Bumped when something outside the open post changed it, so its record is read again. */
  const [recordRead, setRecordRead] = React.useState(0)
  const saveOpenRef: SaveOpenPost = React.useRef(null)

  const { posts: rows, counts, today } = data.page
  const filterKey = `${q}|${search.category ?? ""}|${search.kind ?? ""}|${search.series ?? ""}|${search.show ?? ""}`
  const listKey = `${filterKey}|${tab}|${sort}|${direction}|${viewDays}|${data.page.page}|${data.page.pageSize}`
  useClearSelectionOnListChange(selection.setSelected, listKey)

  const ids = rows.map((post) => post.id)
  const openId = search.open
  useOpenFirstRow(ids, openId, listKey)
  const openRow = rows.find((post) => post.id === openId) ?? null
  React.useEffect(() => () => postCache.forget(), [])

  const refresh = async () => {
    postCache.forget()
    await onChanged()
  }
  const readOpenAgain = (changed: string[]) => {
    if (openId && changed.includes(openId)) setRecordRead((count) => count + 1)
  }

  const bulk = useBulkChange<PostBulkChange | BulkRecordChange>({
    one: "post",
    rows,
    send: async (list, change) => {
      const result = await changePosts(list, change)
      const kept = "keptAddress" in result && Array.isArray(result.keptAddress) ? result.keptAddress : []
      if (kept.length) {
        showErrorToast(
          `${kept.length} ${plural(kept.length, "post", "posts")} kept the address readers knew, because another post took the new one.`
        )
      }
      return result
    },
    describeError: getPostErrorMessage,
    onChanged: refresh,
    setSelected: selection.setSelected,
  })
  const ticked = [...selection.selected]
  const runBulk = async (next: PostBulkChange | BulkRecordChange) => {
    if (!(await saveOpenRef.current?.() ?? true)) return false
    const went = await bulk.run(ticked, next)
    readOpenAgain(ticked)
    return went
  }
  const change = useBulkChangeAsk({
    count: ticked.length,
    one: "post",
    many: "posts",
    busy: bulk.busy,
    categories: data.categories,
    canFeature: true,
    featuredOn: "the Posts page",
    onRun: runBulk,
  })

  const duplicate = (id: string) =>
    void run(async () => {
      if (openId === id && !(await saveOpenRef.current?.() ?? true)) return
      const made = await copyPost(id)
      await refresh()
      setListSearch({ tab: "writing", open: made.id, page: undefined })
    })

  const remove = (list: string[]) =>
    void run(async () => {
      const { done, kept } = await removePosts(list)
      // The list is read again first: moving to another record at the same
      // moment would call that reading off and leave the row there.
      await refresh()
      // The open post gone, the first row opens in its place.
      if (openId && done.includes(openId)) setOpen(undefined)
      selection.setSelected(new Set(kept))
      if (done.length === 0) {
        throw new Error("No posts were deleted. They may already be gone, and the list has been read again.")
      }
      setAsk(null)
    })

  const answer = () => {
    if (!ask) return
    if (ask.kind === "delete") remove(ask.ids)
    else {
      void runBulk({ kind: "postKind", kindId: ask.kindId }).then((went) => {
        if (went) setAsk(null)
      })
    }
  }

  const toggleMassSelect = (tickId?: string) => {
    if (massSelect) {
      selection.clear()
      setMassSelect(false)
      return
    }
    setMassSelect(true)
    if (tickId) selection.setSelected(new Set([tickId]))
  }

  const filterCount = [search.kind, search.category, search.series, search.show, search.days].filter(Boolean).length
  const narrowed = Boolean(q.trim() || filterCount)
  const clearAll = () => setListSearch({ q: undefined, ...NO_FILTERS })
  const rightClicked = rightClick ? rows.find((post) => post.id === rightClick.id) : undefined
  const anyPosts = POST_STAGES.some((stage) => counts[stage] > 0)
  const open = (id: string) => {
    setPressedId(id)
    setOpen(id)
  }
  const askToDelete = (list: string[], title: string | null) => setAsk({ kind: "delete", ids: list, title })
  const step = (then: () => void) => (menu: { close: () => void }) => () => {
    menu.close()
    then()
  }

  const middle = (
    <div
      className="@container flex h-full min-h-0 flex-col overflow-hidden bg-card"
      {...prefetchHandlers((id) => postCache.prefetch(id))}
    >
      <CrmListHeader
        tabs={
          <>
            <PanelReopenButton side="left" label="Show the page" />
            <DashboardTabs
              value={tab}
              onValueChange={(value) => setListSearch({ tab: value === "published" ? undefined : value, page: undefined })}
              tabs={POST_TABS.map((each) => ({ value: each, label: POST_TAB_LABELS[each], count: counts[each] }))}
            />
          </>
        }
        end={<PanelReopenButton side="right" label="Show the post" />}
        selected={
          massSelect && ticked.length ? (
            <SelectedMenu
              count={ticked.length}
              busy={busy || bulk.busy}
              onClear={selection.clear}
              pages={{
                newsletters: newsletters.page(ticked),
                kind: {
                  title: "Set a kind",
                  content: (menu) => (
                    <KindRows
                      kinds={data.kinds}
                      onPick={(kindId, name) => {
                        menu.close()
                        setAsk({ kind: "postKind", kindId, name })
                      }}
                    />
                  ),
                },
              }}
              main={(menu) => (
                <>
                  <SelectedMenuRow onClick={step(change.ask.category)(menu)}>
                    <TagIcon className="size-4" />
                    Set a category
                  </SelectedMenuRow>
                  <SelectedMenuRow page="kind" onClick={() => menu.step("kind")}>
                    <ShapesIcon className="size-4" />
                    Set a kind
                  </SelectedMenuRow>
                  <SelectedMenuRow onClick={step(() => change.ask.status("published"))(menu)}>Publish</SelectedMenuRow>
                  <SelectedMenuRow onClick={step(() => change.ask.status("draft"))(menu)}>Unpublish</SelectedMenuRow>
                  <SelectedMenuRow onClick={step(() => change.ask.featured(true))(menu)}>
                    <SparklesIcon className="size-4" />
                    Feature
                  </SelectedMenuRow>
                  <SelectedMenuRow onClick={step(() => change.ask.featured(false))(menu)}>Stop featuring</SelectedMenuRow>
                  <NewsletterMenuRow menu={menu} />
                  <SelectedMenuSeparator />
                  <SelectedMenuRow className="text-destructive" onClick={step(() => askToDelete(ticked, null))(menu)}>
                    <Trash2Icon className="size-4" />
                    Delete
                  </SelectedMenuRow>
                </>
              )}
            />
          ) : null
        }
        menuLabel="More for posts"
        search={{
          name: "post-search",
          label: "Search posts by title or address",
          placeholder: "Search posts",
          value: q,
          onChange: (text) => setListSearch({ q: text.trim() ? text : undefined, page: undefined }),
        }}
        massSelect={{ on: massSelect, onToggle: () => toggleMassSelect() }}
        filter={
          <FilterPopover contentClassName="w-64" count={filterCount} onClear={() => setListSearch(NO_FILTERS)} save={null}>
            <PickFilter
              id="posts-show"
              label="Show"
              all="Every post"
              value={search.show}
              options={POST_SHOWS.map((show) => ({ value: show, label: POST_SHOW_LABELS[show] }))}
              onPick={(show) => setListSearch({ show, page: undefined })}
            />
            <PickFilter
              id="posts-kind"
              label="Kind"
              all="All kinds"
              value={search.kind}
              options={data.kinds.map((kind) => ({ value: kind.id, label: kind.name }))}
              onPick={(kind) => setListSearch({ kind, page: undefined })}
            />
            <PickFilter
              id="posts-category"
              label="Category"
              all="All categories"
              value={search.category}
              options={data.categories.map((category) => ({ value: category.id, label: category.name }))}
              onPick={(category) => setListSearch({ category, page: undefined })}
            />
            <PickFilter
              id="posts-series"
              label="Series"
              all="All series"
              value={search.series}
              options={data.series.map((series) => ({ value: series.id, label: series.title }))}
              onPick={(series) => setListSearch({ series, page: undefined })}
            />
            <FilterRow id="posts-views" label="Views counted over">
              <Select
                value={String(viewDays)}
                onValueChange={(value) => {
                  const days = readListingViewRange(value)
                  setListSearch({ days: days === "all" ? undefined : days, page: undefined })
                }}
              >
                <SelectTrigger id="posts-views" className="h-8 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {LISTING_VIEW_RANGES.map((days) => (
                    <SelectItem key={days} value={String(days)}>
                      {LISTING_VIEW_RANGE_LABELS[days]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FilterRow>
          </FilterPopover>
        }
        primary={<NewPostDropdown />}
      />
      <CrmTable<PostSortColumn | "none">
        columns={[
          { key: "title", label: "Post", column: "main", className: "min-w-40" },
          { key: "status", label: "Status", column: "meta", className: "hidden md:hidden @md:table-cell" },
          { key: "kind", label: "Kind", column: "meta", className: "hidden md:hidden @xl:table-cell" },
          { key: "published", label: "Published", column: "meta", className: "hidden md:hidden @lg:table-cell" },
          {
            key: "views",
            label: viewDays === "all" ? "Views" : viewDays === 365 ? "Views this year" : `${viewDays}-day views`,
            column: "meta",
            className: "hidden md:hidden @2xl:table-cell",
          },
          { key: "updated", label: "Updated", column: "meta", className: "hidden md:hidden @4xl:table-cell" },
        ]}
        sort={sort}
        direction={direction}
        onSort={toggleSort}
        select={
          massSelect
            ? {
                noun: "posts",
                disabled: ids.length === 0,
                checked: selection.selectAllState(ids),
                onToggle: () => selection.toggleVisible(ids),
              }
            : null
        }
        empty={
          rows.length > 0 ? null : narrowed ? (
            <NoMatches words={q} noun="posts" onClear={clearAll} />
          ) : anyPosts ? (
            EMPTY_TAB[tab]
          ) : (
            "No posts yet. Write the first one with New post."
          )
        }
      >
        {rows.map((post) => (
          <CrmTableRow
            key={post.id}
            open={post.id === openId}
            label={post.title}
            tick={{ shown: massSelect, ticked: selection.selected.has(post.id), onToggle: () => selection.toggle(post.id) }}
            onOpen={() => open(post.id)}
            buttons={[
              { label: `Duplicate ${post.title}`, icon: <CopyIcon className="size-4" />, onPress: () => duplicate(post.id) },
            ]}
            onDelete={() => askToDelete([post.id], post.title)}
            onRightClick={(x, y) => setRightClick({ id: post.id, x, y })}
          >
            <PostCell post={post} today={today} />
            <TableCell column="meta" className="hidden md:hidden @md:table-cell">
              <StatusChips post={post} />
            </TableCell>
            <TableCell column="meta" className="hidden md:hidden @xl:table-cell">
              {post.kind ? <ListingTypeChip small type={post.kind} /> : null}
            </TableCell>
            <TableCell column="mutedMeta" className="hidden md:hidden @lg:table-cell">
              {post.publishedAt ? formatDate(post.publishedAt) : "-"}
            </TableCell>
            <TableCell column="mutedMeta" className="hidden tabular-nums md:hidden @2xl:table-cell">
              {post.views.toLocaleString()}
            </TableCell>
            <TableCell column="mutedMeta" className="hidden md:hidden @4xl:table-cell">
              {post.updated ? formatDate(post.updated) : "-"}
            </TableCell>
          </CrmTableRow>
        ))}
      </CrmTable>
      <ListPager page={data.page.page} pageSize={data.page.pageSize} total={data.page.total} />
      {rightClick && rightClicked ? (
        <CrmRowMenu
          key={`${rightClick.id}-${rightClick.x}-${rightClick.y}`}
          at={rightClick}
          massSelect={{ on: massSelect, onToggle: () => toggleMassSelect(!massSelect ? rightClick.id : undefined) }}
          items={[
            { label: "Duplicate", icon: <CopyIcon className="size-4" />, onSelect: () => duplicate(rightClicked.id) },
            ...newsletters.items(rightClicked.id),
            {
              label: "Delete",
              icon: <Trash2Icon className="size-4" />,
              destructive: true,
              onSelect: () => askToDelete([rightClicked.id], rightClicked.title),
            },
          ]}
          onClose={() => setRightClick(null)}
        />
      ) : null}
    </div>
  )

  const words = lastAsk ? askWords(lastAsk, ticked.length) : null
  return frame({
    ids,
    showMiddleFor: listKey,
    showRightFor: pressedId && pressedId === openId ? pressedId : undefined,
    middle,
    right: {
      label: "Post",
      showLabel: "Show the post",
      content: openId ? (
        <PostRecord
          key={openId}
          postId={openId}
          version={recordRead}
          title={openRow?.title ?? "Post"}
          read={postCache.get.bind(postCache)}
          categories={data.categories}
          saveOpenRef={saveOpenRef}
          actions={{
            busy,
            duplicate: () => duplicate(openId),
            remove: () => askToDelete([openId], openRow?.title ?? null),
          }}
          onReadAgain={() => {
            postCache.forget(openId)
            setRecordRead((count) => count + 1)
          }}
          onSaved={() => {
            postCache.forget(openId)
            void onChanged()
          }}
        />
      ) : (
        <EmptyRecord
          title="Post"
          icon={<FileTextIcon aria-hidden />}
          line={
            rows.length
              ? "Click a post to see it here."
              : narrowed
                ? NO_MATCH_LINE
                : "Write a post with New post to see it here."
          }
          hideLabel="Hide the post"
        />
      ),
    },
    windows: (
      <>
        {change.windows}
        <ConfirmDialog
          open={ask !== null}
          onOpenChange={(next) => {
            if (!next) setAsk(null)
          }}
          title={words?.title ?? ""}
          description={words?.description ?? null}
          confirmLabel={words?.label ?? ""}
          destructive={lastAsk?.kind === "delete"}
          loading={busy || bulk.busy}
          onConfirm={answer}
        />
      </>
    ),
  })
}

const EMPTY_TAB: Record<PostTab, string> = {
  published: "Nothing is published yet.",
  "needs-you": "Nothing needs you.",
  ready: "Nothing is ready to publish.",
  writing: "Nothing is being written.",
  idea: "No ideas yet.",
}

/**
 * What the Status column says: every reason a post is on the Needs you tab, or
 * "Ready" for a published one that needs nothing (Tyler, 29 Dec 2026). An Idea
 * or a Writing post isn't checked, so it has no status: "Ready" there would say
 * it had reached the Ready tab.
 */
function statusOf(post: PostListRow): { words: string[]; needs: boolean } {
  const reasons = whyPostNeedsYou(post)
  if (reasons.length) return { words: reasons, needs: true }
  return { words: post.stage === "published" ? ["Ready"] : [], needs: false }
}

/** The status as chips, amber for what needs somebody and green for Ready, shaped like the Kind beside them. */
function StatusChips({ post }: { post: PostListRow }) {
  const { words, needs } = statusOf(post)
  if (!words.length) return <span className="text-muted-foreground">-</span>
  return (
    <span className="flex w-max max-w-56 flex-wrap gap-1">
      {words.map((word) => (
        <PropertyChip key={word} small className={LISTING_TYPE_COLOR_CHIPS[needs ? "amber" : "green"]}>
          {word}
        </PropertyChip>
      ))}
    </span>
  )
}

/**
 * The post itself: its cover and title, and under them whether it is featured
 * and its categories. A list too narrow for the Status column has the status
 * there too, as coloured words, because a chip is taller than that line. It
 * comes first, so a long line of categories never cuts it off. Laid out
 * as the shell's `MainCell` is, which takes only plain words for its second line.
 */
function PostCell({ post, today }: { post: PostListRow; today: string }) {
  const featured = featuredText(post, today)
  const words = [featured, post.categories.join(", ")].filter(Boolean).join(" · ")
  // The status under the title has said "No category" already.
  const said = post.gaps.includes("category")
  const status = statusOf(post)
  return (
    <TableCell column="main" className="min-w-40">
      <span className="flex min-w-0 items-center gap-2">
        <OpenBar />
        <RowThumbnail url={post.coverImage} icon={FileTextIcon} />
        <span className="grid min-w-0 leading-tight">
          <span data-row-name="" className="line-clamp-1 min-w-0 font-medium break-all whitespace-normal">
            {post.title}
          </span>
          <span className="line-clamp-1 min-w-0 text-xs break-all whitespace-normal text-muted-foreground">
            {status.words.length ? (
              <span className="@md:hidden">
                <span className={status.needs ? "text-amber-700 dark:text-amber-300" : "text-green-700 dark:text-green-300"}>
                  {status.words.join(", ")}
                </span>
                {words || !said ? " · " : null}
              </span>
            ) : null}
            {words || <span className={said ? "hidden @md:inline" : undefined}>No category</span>}
          </span>
        </span>
        <PrefetchMark id={post.id} />
      </span>
    </TableCell>
  )
}

/** One filter: every record, or one. */
function PickFilter<Value extends string>({
  id,
  label,
  all,
  value,
  options,
  onPick,
}: {
  id: string
  label: string
  /** "All kinds". */
  all: string
  value: Value | undefined
  options: { value: Value; label: string }[]
  onPick: (value: Value | undefined) => void
}) {
  return (
    <FilterRow id={id} label={label}>
      <Select
        value={value ?? "all"}
        onValueChange={(next) => onPick(options.find((option) => option.value === next)?.value)}
      >
        <SelectTrigger id={id} className="h-8 w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">{all}</SelectItem>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </FilterRow>
  )
}

function KindRows({
  kinds,
  onPick,
}: {
  kinds: Data["kinds"]
  onPick: (kindId: string | null, name: string) => void
}) {
  if (!kinds.length) {
    return <p className="px-1.5 py-1 text-sm text-muted-foreground">Make a kind in the Kinds row first.</p>
  }
  return (
    <ScrollArea viewportClassName="max-h-64">
      {kinds.map((kind) => (
        <SelectedMenuRow key={kind.id} onClick={() => onPick(kind.id, kind.name)}>
          <ListingTypeChip type={kind} />
        </SelectedMenuRow>
      ))}
      <SelectedMenuRow onClick={() => onPick(null, "None")}>None</SelectedMenuRow>
    </ScrollArea>
  )
}

function askWords(ask: Ask, ticked: number): { title: string; description: string; label: string } {
  switch (ask.kind) {
    case "delete": {
      const stays = "The places, categories and photos in it stay."
      if (ask.ids.length > 1) {
        return {
          title: `Delete ${ask.ids.length} posts?`,
          description: `${ask.ids.length} posts go for good, and their pages stop existing. The places, categories and photos in them stay.`,
          label: `Delete ${ask.ids.length} posts`,
        }
      }
      return {
        title: "Delete this post?",
        description: `${ask.title ?? "The post"} goes for good, and its page stops existing. ${stays}`,
        label: "Delete post",
      }
    }
    case "postKind": {
      const these = `${ticked} ${plural(ticked, "post", "posts")}`
      return ask.kindId
        ? {
            title: `Set ${these} to ${ask.name}?`,
            description: "Each one loses the kind it has now. Readers see it at once.",
            label: `Set ${these} to ${ask.name}`,
          }
        : {
            title: `Take the kind off ${these}?`,
            description: "Their cards name a category in its place. Readers see it at once.",
            label: `Take the kind off ${these}`,
          }
    }
  }
}
