import * as React from "react"
import { FileTextIcon } from "lucide-react"

import { EmptyRecord } from "@/components/crm/record-frame"
import { CategoriesCell, categoryFilter } from "@/components/directory/categories-cell"
import { filledFilter } from "@/components/directory/filled-filter"
import { categoryBulk, deleteBulk, featureBulk, publishBulk, typeBulk } from "@/components/directory/record-bulk"
import { RowThumbnail } from "@/components/directory/row-thumbnail"
import { typeChange, typeFilter, TypeValue } from "@/components/directory/type-choices"
import { useNewsletterPicks } from "@/components/newsletters/newsletter-picks"
import { viewsFilter, viewsHeading } from "@/components/directory/listings-dashboard/views-filter"
import type { PostsLoaded, PostsSectionProps } from "@/components/posts/posts-dashboard/load-section"
import { NewPostDropdown } from "@/components/posts/posts-dashboard/new-post-dropdown"
import type { PostRow } from "@/components/posts/posts-dashboard/post/post-details"
import { type ActionPost, PostRecord } from "@/components/posts/posts-dashboard/post/post-record"
import { ADDRESS_KEPT, movePost, publishQuestion, stageQuestion, takeDownQuestion } from "@/components/posts/posts-dashboard/stage-questions"
import { ActionQuestion } from "@/components/shared/action-question"
import type { RecordAction } from "@/components/shared/record-footer"
import { StatusLabel, type StatusTone } from "@/components/shared/status-label"
import { DayCell, NoneCell, OpenCell } from "@/components/shared/table-cells"
import { makeRecordCache, NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import { ListTabs } from "@/components/shared/three-panel/list-tabs"
import { changeOne, deleteAction, duplicateAction, pageAction, publishAction, useRecordWork } from "@/components/shared/three-panel/record-actions"
import { RecordsList, useRecordsList } from "@/components/shared/three-panel/records-list"
import {
  changePosts,
  changePostsStatus,
  copyPost,
  getPostErrorMessage,
  loadMatchingPosts,
  loadPostFilterCounts,
  loadPostForEdit,
  type PostListRow,
  removePosts,
  savePostPlace,
} from "@/lib/api/posts/posts"
import { saveNewPostKind } from "@/lib/api/posts/setup"
import { ALL_TAB, oneTab, type OrAll } from "@/lib/directory/all-tab"
import { dayForPicker, dayFromPicker } from "@/lib/events/picker-day"
import { formatDate } from "@/lib/format/format-time"
import { plural } from "@/lib/format/plural"
import { readOneOf, useListSearchNavigate, useListSort } from "@/lib/nav/list-search"
import { featuredText } from "@/lib/posts/post-featured"
import { postPath, postPreviewPath } from "@/lib/posts/post-paths"
import { POST_SORT_COLUMNS, postDefaultSort, type PostSortColumn, postSortDirection } from "@/lib/posts/post-sort"
import { POST_STAGE_LABELS, POST_STAGES, type PostStage, type PostTab } from "@/lib/posts/post-stages"
import { POST_GAP_LABELS, POST_SHOW_LABELS, POST_SHOWS, type PostGap } from "@/lib/posts/post-upkeep"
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
  filled: undefined,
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
  const tab: OrAll<PostTab> = search.tab ?? "published"
  const viewDays = search.days ?? "all"
  // Needs you and Show bring their own order, the ones most worth a look first, until a heading is clicked.
  /** The order this tab has before anybody sorts it. */
  const usualSort = tab === "needs-you" || search.show ? "none" : postDefaultSort(oneTab(tab) ?? "writing")
  const sort = readOneOf(search.sort, POST_SORT_COLUMNS) ?? usualSort
  const directionOf = (column: PostSortColumn | "none") => (column === "none" ? "desc" : postSortDirection(column))
  const direction = search.direction ?? directionOf(sort)
  const toggleSort = useListSort<PostSortColumn | "none">({ sort, direction }, directionOf)

  const rows = page.posts
  const openId = search.open
  const filterKey = [tab, q, search.category, search.kind, search.series, search.show, search.filled, viewDays].join("|")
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
  const { ticked } = list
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
            confirmLabel={question.confirmLabel}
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

  const found = {
    search: search.q,
    tab,
    kindId: search.kind,
    categoryId: search.category,
    seriesId: search.series,
    show: search.show,
    filled: search.filled,
  }
  const pickFilter = (patch: PostsSearch) => setListSearch({ ...patch, page: undefined })
  /** A gap clicked in the Missing column opens its post at the line that fixes it. */
  const [startAt, setStartAt] = React.useState<{ id: string; row: PostRow } | null>(null)
  const started = React.useCallback(() => setStartAt(null), [])

  const bulk = {
    picks: [
      categoryBulk(list, categories, getPostErrorMessage, (ids, change) => changePosts(ids, { kind: "category", ...change })),
      typeBulk(list, kinds, (ids, kindId) => changePosts(ids, { kind: "postKind", kindId })),
      newsletters.pick(ticked),
    ],
    actions: [
      ...publishBulk(list, (ids, status) => setStatus(ids, status)),
      ...featureBulk(list, "the Posts page", (ids, featured) => changePosts(ids, { kind: "featured", featured })),
      deleteBulk(
        list,
        "Their pages stop opening. The places, categories and photos in them stay on the site. This can't be undone.",
        () => removePosts(ticked)
      ),
    ],
    matching: () => loadMatchingPosts(found),
  }

  const narrowed = Boolean(q.trim() || search.kind || search.category || search.series || search.show || search.filled)
  const anyPosts = POST_STAGES.some((stage) => counts[stage] > 0)

  const middle = (
    <RecordsList<PostListRow, PostSortColumn | "none">
      name="posts"
      list={list}
      rows={rows}
      tabs={<ListTabs value={tab} counts={{ ...counts, [ALL_TAB]: page.total }} />}
      search={{ value: q, label: "Search posts by title or address" }}
      filters={{
        filters: [
          {
            id: "show",
            label: "Show",
            all: "All posts",
            value: search.show,
            options: POST_SHOWS.map((show) => ({ value: show, label: POST_SHOW_LABELS[show] })),
            onPick: (show) => pickFilter({ show: show as PostsSearch["show"] }),
          },
          typeFilter("kind", kinds, search.kind, (kind) => pickFilter({ kind })),
          categoryFilter(categories, search.category, (category) => pickFilter({ category })),
          ...(series.length
            ? [
                {
                  id: "series",
                  label: "Series",
                  all: "All posts",
                  value: search.series,
                  options: series.map((each) => ({ value: each.id, label: each.title })),
                  onPick: (id: string | undefined) => pickFilter({ series: id }),
                },
              ]
            : []),
          ...filledFilter(data.sections, search.filled, (filled) => pickFilter({ filled })),
          viewsFilter("days", search.days, (days) => pickFilter({ days })),
        ],
        onClear: () => setListSearch(NO_FILTERS),
        counts: () => loadPostFilterCounts(found),
      }}
      primary={<NewPostDropdown choices={{ categories, kinds, series }} filtered={search} />}
      main={{
        key: "title",
        label: "Post",
        cell: (post) => ({
          lead: <RowThumbnail url={post.coverImage} icon={FileTextIcon} />,
          name: post.title,
          line: [featuredText(post, today), post.categories.join(", ") || post.kind?.name || lastDay(post)].filter(Boolean).join(" · "),
        }),
      }}
      columns={[
        {
          key: "status",
          label: "Status",
          width: 150,
          sortable: false,
          narrow: true,
          change: (post) => ({
            label: `Status of ${post.title}`,
            value: post.stage,
            options: POST_STAGES.map((stage) => ({ value: stage, label: POST_STAGE_LABELS[stage] })),
            ask: (to) => stageQuestion(post, to as PostStage),
            onPick: (to) => {
              const stage = to as PostStage
              const status = stage === "published" ? "published" : "draft"
              return work.saves(post.id, () => movePost(post, stage), { label: POST_STAGE_LABELS[stage], fields: { stage, status } })
            },
            children: (stage) => <PostStatus post={{ ...post, stage: stage as PostStage }} />,
          }),
        },
        {
          key: "missing",
          label: "Missing",
          width: 150,
          cell: (post) =>
            post.gaps.length ? (
              <span className="flex flex-wrap gap-x-2">
                {post.gaps.map((gap) => (
                  <OpenCell
                    key={gap}
                    label={`${POST_GAP_LABELS[gap]}: open it in ${post.title}`}
                    className="text-amber-700 dark:text-amber-300"
                    onOpen={() => {
                      const row = GAP_ROW[gap]
                      if (row) setStartAt({ id: post.id, row })
                      list.open(post.id)
                    }}
                  >
                    {POST_GAP_LABELS[gap]}
                  </OpenCell>
                ))}
              </span>
            ) : (
              <NoneCell />
            ),
        },
        {
          key: "kind",
          label: "Type",
          width: 140,
          cell: (post) => <TypeValue type={post.kind} />,
          change: (post) =>
            typeChange({
              of: post.title,
              kindId: post.kind?.id ?? null,
              kinds,
              onPick: (kindId) => work.saves(post.id, () => changeOne(changePosts([post.id], { kind: "postKind", kindId }))),
              onMake: (name) =>
                work.saves(post.id, async () => {
                  const kind = await saveNewPostKind({ name, color: "slate" })
                  await changeOne(changePosts([post.id], { kind: "postKind", kindId: kind.id }))
                }),
            }),
        },
        {
          key: "published",
          label: "Published",
          width: 130,
          cell: (post) =>
            post.publishedDay ? (
              <DayCell
                label={`Published day of ${post.title}`}
                day={dayForPicker(post.publishedDay) ?? null}
                days={{ to: dayForPicker(today) }}
                note="Today or an earlier day. It moves the post in every list that goes by date."
                onPick={(day) => work.saves(post.id, () => savePostPlace(post.id, { publishedDay: dayFromPicker(day ?? undefined) }))}
              >
                {(day) => (day ? formatDate(day) : <NoneCell />)}
              </DayCell>
            ) : (
              <NoneCell />
            ),
          why: (post) => (post.publishedDay ? null : "The day is set when you publish it."),
        },
        {
          key: "categories",
          label: "Categories",
          width: 160,
          sortable: false,
          startsHidden: true,
          cell: (post) => (
            <CategoriesCell
              of={post.title}
              categories={categories}
              ids={post.categoryIds}
              missing={post.gaps.includes("category")}
              hint="Where readers find it. Readers see a change here at once."
              onSave={({ ids }) => work.saves(post.id, () => changeOne(changePosts([post.id], { kind: "categories", categoryIds: ids })))}
            />
          ),
        },
        {
          key: "views",
          label: viewsHeading(viewDays),
          width: 110,
          cellClassName: "tabular-nums",
          cell: (post) => post.views.toLocaleString(),
        },
        { key: "updated", label: "Updated", width: 120, cell: (post) => (post.updated ? formatDate(post.updated) : <NoneCell />) },
      ]}
      sort={sort}
      direction={direction}
      onSort={toggleSort}
      usualSort={{ sort: usualSort, direction: directionOf(usualSort) }}
      actions={actionsOf}
      bulk={bulk}
      empty={
        narrowed ? (
          <NoMatches words={q} noun="posts" onClear={() => setListSearch({ q: undefined, ...NO_FILTERS })} />
        ) : anyPosts ? (
          tab === ALL_TAB ? "No posts." : EMPTY_TAB[tab]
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
          startAt={startAt?.id === openId ? startAt.row : null}
          onStarted={started}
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

/** The day readers got it, or the day it was last changed, for a post with no category and no type. */
const lastDay = ({ publishedDay, updated }: PostListRow) =>
  publishedDay ? formatDate(publishedDay) : updated ? `Updated ${formatDate(updated)}` : "No category"

const EMPTY_TAB: Record<PostTab, string> = {
  published: "Nothing is published yet.",
  "needs-you": "Nothing needs you.",
  ready: "Nothing is ready to publish.",
  writing: "Nothing is being written.",
  idea: "No ideas yet.",
}

/** The line of the open post that fills a gap. A card or a link is in its words, which its notices name. */
const GAP_ROW: Partial<Record<PostGap, PostRow>> = { cover: "cover", category: "categories", summary: "summary" }

const STAGE_TONES: Record<PostStage, StatusTone> = { published: "live", ready: "coming", writing: "quiet", idea: "quiet" }

/** Where it has got to, then what is neither a stage nor a gap: a change readers don't see yet, or that it is due a look. */
function PostStatus({ post }: { post: PostListRow }) {
  const more = post.waiting ? "Change waiting" : post.timeToCheck && !post.gaps.length ? "Time to check again" : null
  return (
    <span className="flex min-w-0 flex-wrap gap-1 in-data-row-line:flex-nowrap">
      <StatusLabel tone={STAGE_TONES[post.stage]}>{POST_STAGE_LABELS[post.stage]}</StatusLabel>
      {more ? <StatusLabel tone="waiting">{more}</StatusLabel> : null}
    </span>
  )
}
