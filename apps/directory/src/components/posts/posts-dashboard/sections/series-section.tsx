import * as React from "react"
import { ExternalLinkIcon, LibraryIcon } from "lucide-react"

import { EmptyRecord } from "@/components/crm/record-frame"
import { deleteBulk } from "@/components/directory/record-bulk"
import { RowThumbnail } from "@/components/directory/row-thumbnail"
import type { PostsLoaded, PostsSectionProps } from "@/components/posts/posts-dashboard/load-section"
import { type ActionSeries, SeriesRecord } from "@/components/posts/posts-dashboard/series-record"
import type { RecordAction } from "@/components/shared/record-footer"
import { LinkCell } from "@/components/shared/table-cells"
import { makeRecordCache, NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import { NewRecord, NewText } from "@/components/shared/three-panel/new-record"
import { deleteAction, duplicateAction, useRecordWork } from "@/components/shared/three-panel/record-actions"
import { RecordsList, useRecordsList } from "@/components/shared/three-panel/records-list"
import { getPostErrorMessage } from "@/lib/api/posts/posts"
import { copySeries, loadSeriesForEdit, removeSeries, saveNewSeries } from "@/lib/api/posts/setup"
import { ALL_TAB } from "@/lib/directory/all-tab"
import { formatDate } from "@/lib/format/format-time"
import { plural } from "@/lib/format/plural"
import { readOneOf, useListSearchNavigate, useListSort } from "@/lib/nav/list-search"
import { MAX_SERIES_TITLE } from "@/lib/posts/post-limits"
import { type PostSeriesRow, SERIES_SORT_COLUMNS, type SeriesSortColumn, seriesSortDirection } from "@/lib/posts/post-series"
import { showErrorToast } from "@/lib/toast/error-toast"

type Data = Extract<PostsLoaded, { section: "series" }>

const NOUN = { one: "series", many: "series" }

/** One read per series, shared by a hover and the open, and dropped when Series is left. */
const seriesCache = makeRecordCache((id: string) => loadSeriesForEdit(id))

/**
 * The Series row (task posts/01, Part 6): several posts told in order, with a
 * page of their own while one of them is published. The open one saves itself
 * (`series-record.tsx`).
 */
export function SeriesSection({ data, search, frame, onChanged }: PostsSectionProps<Data>) {
  const setListSearch = useListSearchNavigate()
  const { page } = data
  const q = search.q ?? ""
  const sort = readOneOf(search.sort, SERIES_SORT_COLUMNS) ?? "updated"
  const direction = search.direction ?? seriesSortDirection(sort)
  const toggleSort = useListSort<SeriesSortColumn>({ sort, direction }, seriesSortDirection)
  const rows = page.series
  const openId = search.open
  const work = useRecordWork({
    describeError: getPostErrorMessage,
    refresh: () => {
      seriesCache.forget()
      return onChanged()
    },
  })
  const list = useRecordsList({
    noun: NOUN,
    rows: rows.map(({ id, title }) => ({ id, name: title })),
    openId,
    filterKey: q,
    listKey: [q, sort, direction, page.page, page.pageSize].join("|"),
    work,
    describeError: getPostErrorMessage,
  })
  const { ticked } = list
  const narrowed = Boolean(q.trim())
  // A series keeps its posts' titles and stages, and those change under Posts.
  React.useEffect(() => () => seriesCache.forget(), [])

  const actionsOf = ({ id, title, slug, posts, published }: ActionSeries): RecordAction[] => [
    {
      tick: "page",
      label: "Open its page",
      short: "Page",
      icon: ExternalLinkIcon,
      act: () => {
        if (published) window.open(`/posts/series/${slug}`, "_blank", "noopener")
        else showErrorToast("It has no page yet. Publish one of its posts and this opens it.")
      },
    },
    // The same words and cover with no posts, since a post is in one series. It opens on the right.
    duplicateAction(
      () =>
        void work.run(async () => {
          const made = await work.many([id], () => copySeries(id))
          await work.refresh()
          setListSearch({ open: made.id })
        })
    ),
    deleteAction({
      title: `Delete ${title}?`,
      description: deleteWords([{ posts }]),
      describeError: getPostErrorMessage,
      work: () => list.deleteMany(() => removeSeries([id])),
    }),
  ]

  const middle = (
    <RecordsList<PostSeriesRow, SeriesSortColumn>
      name="series"
      list={list}
      rows={rows}
      heading={{ icon: LibraryIcon, label: "Series" }}
      search={{ value: q, label: "Search series by title or address" }}
      primary={
        <NewSeriesDropdown
          onCreated={async (id) => {
            await work.refresh()
            setListSearch({ open: id })
          }}
        />
      }
      main={{
        key: "title",
        label: "Series",
        cell: (series) => ({
          lead: <RowThumbnail url={series.coverImage} icon={LibraryIcon} />,
          name: series.title,
          line: postsText(series),
          lineFor: "posts",
        }),
      }}
      columns={[
        {
          key: "posts",
          label: "Posts",
          width: 130,
          cellClassName: "tabular-nums",
          cell: (series) =>
            series.posts ? (
              <LinkCell to="/admin/posts" search={{ tab: ALL_TAB, series: series.id }} aria-label={`Open the ${series.posts} ${plural(series.posts, "post", "posts")} in ${series.title}`}>
                {postsText(series)}
              </LinkCell>
            ) : (
              postsText(series)
            ),
        },
        { key: "updated", label: "Updated", width: 120, cell: (series) => formatDate(series.updatedAt) },
      ]}
      sort={sort}
      direction={direction}
      onSort={toggleSort}
      usualSort={{ sort: "updated", direction: seriesSortDirection("updated") }}
      actions={actionsOf}
      bulk={{
        actions: [deleteBulk(list, deleteWords(rows.filter((series) => ticked.includes(series.id))), () => removeSeries(ticked))],
      }}
      empty={
        narrowed ? (
          <NoMatches words={q} noun="series" onClear={() => setListSearch({ q: undefined, page: undefined })} />
        ) : (
          "No series yet. A series is several posts told in order. Make one with New series."
        )
      }
      pager={page}
      prefetch={(id) => seriesCache.prefetch(id)}
    />
  )

  return frame({
    ids: list.ids,
    showMiddleFor: list.listKey,
    showRightFor: list.showRightFor,
    middle,
    right: {
      label: "Series",
      showLabel: "Show the series",
      content: openId ? (
        <SeriesRecord
          key={openId}
          seriesId={openId}
          title={rows.find((series) => series.id === openId)?.title ?? "Series"}
          read={seriesCache.get.bind(seriesCache)}
          work={work}
          actionsOf={actionsOf}
          onSaved={() => {
            seriesCache.forget(openId)
            return onChanged()
          }}
          onGone={list.skip}
        />
      ) : (
        <EmptyRecord
          title="Series"
          icon={<LibraryIcon aria-hidden />}
          line={narrowed ? NO_MATCH_LINE : "Make a series with New series to see it here."}
          hideLabel="Hide the series"
        />
      ),
    },
  })
}

/** "3 posts", or "2 of 3 published". */
function postsText({ posts, published }: Pick<PostSeriesRow, "posts" | "published">): string {
  return published === posts ? `${posts} ${plural(posts, "post", "posts")}` : `${published} of ${posts} published`
}

/** New series: a title, as a dropdown under its button. It starts as a draft and opens on the right. */
function NewSeriesDropdown({ onCreated }: { onCreated: (id: string) => Promise<void> }) {
  return (
    <NewRecord
      noun="series"
      empty={{ title: "" }}
      missing={({ title }) => ({ title: title.trim() ? undefined : "Give the series a title." })}
      describeError={getPostErrorMessage}
      create={({ title }) => saveNewSeries(title.trim())}
      onCreated={(made) => onCreated(made.id)}
    >
      {(form) => (
        <NewText
          form={form}
          name="title"
          label="Title"
          hint="It has a page once one of its posts is published."
          max={MAX_SERIES_TITLE}
          example="A day in every neighbourhood"
          autoFocus
        />
      )}
    </NewRecord>
  )
}

/** What goes with these, and what stays. */
function deleteWords(series: Pick<PostSeriesRow, "posts">[]): string {
  const posts = series.reduce((sum, row) => sum + row.posts, 0)
  const goes = series.length === 1 ? "Its page stops opening." : "Their pages stop opening."
  const left = posts ? ` ${posts} ${plural(posts, "post is", "posts are")} in no series after that, and no post is deleted.` : ""
  return `${goes}${left} This can't be undone.`
}
