import * as React from "react"
import { FileTextIcon, ShapesIcon } from "lucide-react"

import { EmptyRecord } from "@/components/crm/record-frame"
import { ListingTypeChip } from "@/components/directory/listing-type-chip"
import { categoryBulk, deleteBulk, featureBulk, publishBulk } from "@/components/directory/record-bulk"
import { RowThumbnail } from "@/components/directory/row-thumbnail"
import { useNewsletterPicks } from "@/components/newsletters/newsletter-picks"
import { ViewsFilter, viewsHeading } from "@/components/directory/listings-dashboard/views-filter"
import type { PostsLoaded, PostsSectionProps } from "@/components/posts/posts-dashboard/load-section"
import { NewPostDropdown } from "@/components/posts/posts-dashboard/new-post-dropdown"
import { type ActionPost, PostRecord } from "@/components/posts/posts-dashboard/post/post-record"
import { ADDRESS_KEPT, publishQuestion, takeDownQuestion } from "@/components/posts/posts-dashboard/stage-questions"
import { ActionQuestion } from "@/components/shared/action-question"
import { DashboardTabs } from "@/components/shared/dashboard-tabs"
import { FilterChoice } from "@/components/shared/filter-choice"
import { FilterPopover } from "@/components/shared/filter-popover"
import type { RecordAction } from "@/components/shared/record-footer"
import { StatusLabel } from "@/components/shared/status-label"
import { NoneCell } from "@/components/shared/table-cells"
import { makeRecordCache, NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import { changeOne, deleteAction, duplicateAction, pageAction, publishAction, useRecordWork } from "@/components/shared/three-panel/record-actions"
import { type BulkPick, BulkPickRows, RecordsList, useRecordsList } from "@/components/shared/three-panel/records-list"
import {
  changePosts,
  changePostsStatus,
  copyPost,
  getPostErrorMessage,
  loadPostForEdit,
  type PostListRow,
  removePosts,
} from "@/lib/api/posts/posts"
import { categoryTreeOrder } from "@/lib/directory/category-tree"
import { formatDate } from "@/lib/format/format-time"
import { plural } from "@/lib/format/plural"
import { readOneOf, useListSearchNavigate, useListSort } from "@/lib/nav/list-search"
import { featuredText } from "@/lib/posts/post-featured"
import { postPath, postPreviewPath } from "@/lib/posts/post-paths"
import { POST_SORT_COLUMNS, postDefaultSort, type PostSortColumn, postSortDirection } from "@/lib/posts/post-sort"
import { POST_STAGES, POST_TAB_LABELS, POST_TABS, type PostTab } from "@/lib/posts/post-stages"
import { POST_SHOW_LABELS, POST_SHOWS, whyPostNeedsYou } from "@/lib/posts/post-upkeep"
import type { PostsSearch } from "@/lib/posts/posts-dashboard-search"
import { showErrorToast } from "@/lib/toast/error-toast"

type Data = Extract<PostsLoaded, { section: "posts" }>

const NOUN = { one: "post", many: "posts" }
const STAYS = "The places, categories and photos in it stay on the site."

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

/**
 * The Posts row (task posts/01, Parts 1 and 3): the site's posts, searched,
 * sorted and paged on the server, as a list behind its tabs.
 *
 * - **Select** sets a category and a type, publishes, features, puts in a
 *   newsletter and deletes.
 * - **Right:** the open post, which saves itself (`post-record.tsx`).
 */
export function PostsSection({ data, search, frame, onChanged }: PostsSectionProps<Data>) {
  const setListSearch = useListSearchNavigate()
  const { page, kinds, categories, series } = data
  const { counts, today } = page
  const q = search.q ?? ""
  const tab: PostTab = search.tab ?? "published"
  const viewDays = search.days ?? "all"
  // Needs you and Show bring their own order, the ones most worth a look first, until a heading is clicked.
  const sort =
    readOneOf(search.sort, POST_SORT_COLUMNS) ?? (tab === "needs-you" || search.show ? "none" : postDefaultSort(tab))
  const directionOf = (column: PostSortColumn | "none") => (column === "none" ? "desc" : postSortDirection(column))
  const direction = search.direction ?? directionOf(sort)
  const toggleSort = useListSort<PostSortColumn | "none">({ sort, direction }, directionOf)

  const rows = page.posts
  const openId = search.open
  const filterKey = [tab, q, search.category, search.kind, search.series, search.show, viewDays].join("|")
  const work = useRecordWork({
    describeError: getPostErrorMessage,
    refresh: () => {
      postCache.forget()
      return onChanged()
    },
  })
  const list = useRecordsList({
    noun: NOUN,
    rows: rows.map(({ id, title }) => ({ id, name: title })),
    openId,
    filterKey,
    listKey: [filterKey, sort, direction, page.page, page.pageSize].join("|"),
    work,
    describeError: getPostErrorMessage,
  })
  const { ticked, these } = list
  const newsletters = useNewsletterPicks("posts")
  React.useEffect(() => () => postCache.forget(), [])

  /** Says so when a new address was taken while the change waited, because the post then kept its old one. */
  const setStatus = async (ids: string[], status: "published" | "draft") => {
    const change = await changePostsStatus(ids, status)
    const kept = change.keptAddress.length
    if (kept) {
      showErrorToast(
        ids.length === 1
          ? ADDRESS_KEPT
          : `${kept} ${plural(kept, "post", "posts")} kept the address readers knew, because another post took the new one.`
      )
    }
    return change
  }

  const actionsOf = ({ id, title, slug, stage, waiting }: ActionPost): RecordAction[] => {
    const published = stage === "published"
    const question = published ? takeDownQuestion(title, "ready", waiting) : publishQuestion(title)
    return [
      pageAction({ word: "post", path: postPath(slug), published, preview: postPreviewPath(id) }),
      {
        ...publishAction(published, () => undefined),
        act: undefined,
        view: (dropdown) => (
          <ActionQuestion
            {...dropdown}
            title={question.title}
            description={question.description}
            confirmLabel={question.label}
            destructive={false}
            describeError={getPostErrorMessage}
            work={() => work.work(id, () => changeOne(setStatus([id], published ? "draft" : "published")))}
          />
        ),
      },
      duplicateAction(
        () =>
          void work.run(async () => {
            const made = await work.many([id], () => copyPost(id))
            await work.refresh()
            setListSearch({ tab: "writing", open: made.id, page: undefined })
          })
      ),
      ...newsletters.actions(id),
      deleteAction({
        title: `Delete ${title}?`,
        description: `Its page stops opening. ${STAYS} This can't be undone.`,
        describeError: getPostErrorMessage,
        work: () => list.deleteMany(() => removePosts([id])),
      }),
    ]
  }

  const bulk = {
    picks: [
      categoryBulk(list, categories, getPostErrorMessage, (change) => changePosts(ticked, { kind: "category", ...change })),
      {
        key: "kind",
        label: "Set a type",
        icon: ShapesIcon,
        content: (menu) => (
          <BulkPickRows
            menu={menu}
            none="Make a type first, under Post types on the left."
            rows={
              kinds.length
                ? [...kinds, null].map((kind) => ({ key: kind?.id ?? "none", label: kind ? <ListingTypeChip type={kind} /> : "None", value: kind }))
                : []
            }
            onPick={(kind) =>
              list.rowActions.start(
                list.ask({
                  tick: "kind",
                  label: "Set a type",
                  icon: ShapesIcon,
                  title: `Set ${these} to ${kind?.name ?? "None"}?`,
                  description: kind
                    ? "It takes the place of the type each has now. Readers see it at once."
                    : "Their cards name a category in its place. Readers see it at once.",
                  confirmLabel: `Set ${these}`,
                  job: () => list.changeMany(ticked, () => changePosts(ticked, { kind: "postKind", kindId: kind?.id ?? null })),
                })
              )
            }
          />
        ),
      } satisfies BulkPick,
      newsletters.pick(ticked),
    ],
    actions: [
      ...publishBulk(list, (status) => setStatus(ticked, status)),
      ...featureBulk(list, "the Posts page", (featured) => changePosts(ticked, { kind: "featured", featured })),
      deleteBulk(
        list,
        "Their pages stop opening. The places, categories and photos in them stay on the site. This can't be undone.",
        () => removePosts(ticked)
      ),
    ],
  }

  const filterCount = [search.kind, search.category, search.series, search.show, search.days].filter(Boolean).length
  const narrowed = Boolean(q.trim() || filterCount)
  const anyPosts = POST_STAGES.some((stage) => counts[stage] > 0)

  const middle = (
    <RecordsList<PostListRow, PostSortColumn | "none">
      name="posts"
      list={list}
      rows={rows}
      tabs={
        <DashboardTabs
          value={tab}
          onValueChange={(value) => setListSearch({ tab: value === "published" ? undefined : value, page: undefined })}
          tabs={POST_TABS.map((each) => ({ value: each, label: POST_TAB_LABELS[each], count: counts[each] }))}
        />
      }
      search={{ value: q, label: "Search posts by title or address" }}
      filter={
        <FilterPopover contentClassName="w-64" count={filterCount} onClear={() => setListSearch(NO_FILTERS)} save={null}>
          <FilterChoice
            id="posts-show"
            label="Show"
            all="All posts"
            value={search.show}
            options={POST_SHOWS.map((show) => ({ value: show, label: POST_SHOW_LABELS[show] }))}
            onPick={(show) => setListSearch({ show, page: undefined })}
          />
          <FilterChoice
            id="posts-kind"
            label="Type"
            all="All types"
            value={search.kind}
            options={kinds.map((kind) => ({ value: kind.id, label: kind.name }))}
            onPick={(kind) => setListSearch({ kind, page: undefined })}
          />
          <FilterChoice
            id="posts-category"
            label="Category"
            all="All categories"
            value={search.category}
            options={categoryTreeOrder(categories).map(({ category }) => ({ value: category.id, label: category.name }))}
            onPick={(category) => setListSearch({ category, page: undefined })}
          />
          <FilterChoice
            id="posts-series"
            label="Series"
            all="All series"
            value={search.series}
            options={series.map((each) => ({ value: each.id, label: each.title }))}
            onPick={(id) => setListSearch({ series: id, page: undefined })}
          />
          <ViewsFilter id="posts-views" days={search.days} onPick={(days) => setListSearch({ days, page: undefined })} />
        </FilterPopover>
      }
      primary={<NewPostDropdown />}
      main={{
        key: "title",
        label: "Post",
        cell: (post) => {
          const { words } = statusOf(post)
          // The status before it has said "No category" already.
          const said = post.gaps.includes("category") && words.length > 0
          return {
            lead: <RowThumbnail url={post.coverImage} icon={FileTextIcon} />,
            name: post.title,
            narrow: words.join(", ") || undefined,
            line:
              [featuredText(post, today), post.categories.join(", ")].filter(Boolean).join(" · ") || (said ? postPath(post.slug) : "No category"),
          }
        },
      }}
      columns={[
        { key: "status", label: "Status", className: "hidden md:hidden @lg:table-cell", cell: (post) => <PostStatus post={post} /> },
        {
          key: "kind",
          label: "Type",
          className: "hidden md:hidden @2xl:table-cell",
          cell: (post) => (post.kind ? <ListingTypeChip small type={post.kind} /> : <NoneCell />),
        },
        {
          key: "published",
          label: "Published",
          className: "hidden md:hidden @xl:table-cell",
          cell: (post) => (post.publishedAt ? formatDate(post.publishedAt) : <NoneCell />),
        },
        {
          key: "views",
          label: viewsHeading(viewDays),
          className: "hidden md:hidden @4xl:table-cell",
          cellClassName: "tabular-nums",
          cell: (post) => post.views.toLocaleString(),
        },
        {
          key: "updated",
          label: "Updated",
          className: "hidden md:hidden @5xl:table-cell",
          cell: (post) => (post.updated ? formatDate(post.updated) : <NoneCell />),
        },
      ]}
      sort={sort}
      direction={direction}
      onSort={toggleSort}
      actions={actionsOf}
      bulk={bulk}
      empty={
        narrowed ? (
          <NoMatches words={q} noun="posts" onClear={() => setListSearch({ q: undefined, ...NO_FILTERS })} />
        ) : anyPosts ? (
          EMPTY_TAB[tab]
        ) : (
          "No posts yet. Write the first one with New post."
        )
      }
      pager={page}
      prefetch={(id) => postCache.prefetch(id)}
    />
  )

  return frame({
    ids: list.ids,
    showMiddleFor: list.listKey,
    showRightFor: list.showRightFor,
    middle,
    right: {
      label: "Post",
      showLabel: "Show the post",
      content: openId ? (
        <PostRecord
          key={openId}
          postId={openId}
          title={rows.find((post) => post.id === openId)?.title ?? "Post"}
          read={postCache.get.bind(postCache)}
          categories={categories}
          work={work}
          actionsOf={actionsOf}
          onSaved={() => {
            postCache.forget(openId)
            void onChanged()
          }}
          onGone={list.skip}
        />
      ) : (
        <EmptyRecord
          title="Post"
          icon={<FileTextIcon aria-hidden />}
          line={narrowed ? NO_MATCH_LINE : "Write a post with New post to see it here."}
          hideLabel="Hide the post"
        />
      ),
    },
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

/** One label a reason, orange for what needs somebody and green for Ready. */
function PostStatus({ post }: { post: PostListRow }) {
  const { words, needs } = statusOf(post)
  if (!words.length) return <NoneCell />
  return (
    <span className="flex w-max max-w-56 flex-wrap gap-1">
      {words.map((word) => (
        <StatusLabel key={word} tone={needs ? "waiting" : "live"}>
          {word}
        </StatusLabel>
      ))}
    </span>
  )
}
