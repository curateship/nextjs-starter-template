import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import { AlignLeftIcon, CircleDotIcon, FileTextIcon, LibraryIcon } from "lucide-react"

import { OpeningRecord, RecordFrame } from "@/components/crm/record-frame"
import { ListingPhotosRow } from "@/components/directory/listing-photos-row"
import { ADDRESS_WHY, PageAddressRow, useAddressPart } from "@/components/directory/listings-dashboard/address-part"
import { SeriesPosts } from "@/components/posts/posts-dashboard/series-posts"
import { PanelCard } from "@/components/shared/panel-card"
import { PropertyFact, PropertyRows, PropertySaveRow } from "@/components/shared/property-rows"
import { PropertyTextRow } from "@/components/shared/property-text-row"
import { RecordDetails } from "@/components/shared/record-details"
import { type RecordAction, RecordFooter } from "@/components/shared/record-footer"
import { STATUS_DOT } from "@/components/shared/status-label"
import { type RecordWork, useOpenForm } from "@/components/shared/three-panel/record-actions"
import { getPostErrorMessage } from "@/lib/api/posts/posts"
import { loadSeriesForEdit, saveSeries } from "@/lib/api/posts/setup"
import { plural } from "@/lib/format/plural"
import { useFormAutoSave } from "@/lib/hooks/use-auto-save"
import { useLoad } from "@/lib/hooks/use-load"
import { MAX_SERIES_INTRO, MAX_SERIES_TITLE } from "@/lib/posts/post-limits"
import type { PostSeriesRow, SeriesForEdit } from "@/lib/posts/post-series"

/** What the actions need to know of a series. */
export type ActionSeries = Pick<PostSeriesRow, "id" | "title" | "slug" | "posts" | "published">

type SeriesRecordProps = {
  work: RecordWork
  /** What can be done to any series, the same from its row. */
  actionsOf: (series: ActionSeries) => RecordAction[]
  onSaved: () => Promise<unknown>
}

/**
 * One series on the right of the Posts dashboard (task posts/01, Part 6): its
 * title, introduction and cover, saved by itself 700ms after the last change,
 * and its posts in order, saved as they move. It has a page while at least one
 * of its posts is published.
 */
export function SeriesRecord({
  seriesId,
  title,
  read: readSeries,
  onGone,
  ...rest
}: SeriesRecordProps & {
  seriesId: string
  title: string
  read: (id: string) => Promise<SeriesForEdit | null>
  onGone: () => void
}) {
  const { version } = rest.work
  // Wrapped, so a series that is gone (an answer of null) is told apart from one still being read.
  const read = useLoad(() => readSeries(seriesId).then((record) => ({ record, version })), getPostErrorMessage, {
    keys: [seriesId, version],
  })
  const record = read.data?.record
  if (!record) {
    return (
      <OpeningRecord
        icon={<LibraryIcon aria-hidden />}
        title={title}
        noun="series"
        error={read.error}
        onRetry={read.retry}
        gone={Boolean(read.data)}
        onGone={onGone}
      />
    )
  }
  return <SeriesForm key={`${seriesId}-${read.data!.version}`} record={record} {...rest} />
}

function SeriesForm({ record, work, actionsOf, onSaved }: SeriesRecordProps & { record: SeriesForEdit }) {
  const { series } = record
  const navigate = useNavigate()
  const [title, setTitle] = React.useState(series.title)
  const [intro, setIntro] = React.useState(series.intro)
  const [coverImage, setCoverImage] = React.useState(series.coverImage)
  const [posts, setPosts] = React.useState(record.posts)
  const [openRow, setOpenRow] = React.useState<"title" | "page-address" | null>(null)
  const rowState = (row: NonNullable<typeof openRow>) => ({
    open: openRow === row,
    onOpenChange: (open: boolean) => setOpenRow(open ? row : null),
  })
  const ready = title.trim().length > 0
  const published = posts.filter((post) => post.stage === "published").length

  const auto = useFormAutoSave({
    value: { title, intro, coverImage },
    ready,
    describeError: getPostErrorMessage,
    save: async (next) => {
      await saveSeries({ id: series.id, ...next })
      void onSaved()
    },
  })
  const address = useAddressPart({
    id: "series-slug",
    saved: series.slug,
    save: async (slug) => {
      await saveSeries({ id: series.id, slug })
      void onSaved()
      return slug
    },
    message: getPostErrorMessage,
  })
  useOpenForm(work.openForm, series.id, auto.flush)
  const name = title.trim() || "Untitled series"

  return (
    <RecordFrame
      avatar={coverImage ? <img src={coverImage} alt="" className="size-6 rounded-md object-cover" /> : <LibraryIcon aria-hidden />}
      title={name}
      line={`${published ? "Published" : "No page yet"} · ${posts.length} ${plural(posts.length, "post", "posts")}`}
      onRename={async (next) => setTitle(next.slice(0, MAX_SERIES_TITLE))}
      hideLabel="Hide the series"
      status={{ label: published ? "Published" : "No page yet", dot: STATUS_DOT[published ? "live" : "quiet"] }}
      body={
        <>
          <RecordDetails storageId="series-details">
            <PropertyRows>
              <PropertyTextRow
                {...rowState("title")}
                icon={<LibraryIcon />}
                label="Name"
                value={title}
                shown={ready ? undefined : "Missing"}
                tone={ready ? "plain" : "wrong"}
                maxLength={MAX_SERIES_TITLE}
                counted
                onType={setTitle}
              />
              <PropertyFact
                icon={<CircleDotIcon />}
                label="Status"
                value={published ? "Published" : "No page yet"}
                tone={published ? "plain" : "empty"}
                tip="It has a page while at least one of its posts is published."
              />
              <PropertyTextRow
                icon={<AlignLeftIcon />}
                label="Introduction"
                value={intro}
                tip="Shown under the title on the series' page. An empty line starts a new paragraph."
                multiline
                maxLength={MAX_SERIES_INTRO}
                counted
                onType={setIntro}
              />
              <PageAddressRow
                {...rowState("page-address")}
                part={address}
                title={title}
                hint="The part after /posts/series/ in the series' address. Old links forward to the new one."
              />
              <PropertySaveRow
                state={address.saving ? "saving" : auto.state}
                stopped={
                  !ready
                    ? { words: "Give it a title to save", fix: () => setOpenRow("title") }
                    : address.problem
                      ? { words: ADDRESS_WHY, fix: () => setOpenRow("page-address") }
                      : null
                }
              />
              <ListingPhotosRow
                name="Cover photo"
                main="cover photo"
                tip="Shown at the top of the series' page, and when it is shared."
                featuredImage={coverImage}
                gallery={[]}
                max={0}
                onFeaturedImage={setCoverImage}
                onGallery={() => undefined}
              />
            </PropertyRows>
          </RecordDetails>
          <PanelCard
            storageId="series-posts"
            icon={<FileTextIcon />}
            title="In this order"
            meta={posts.length ? `${published} of ${posts.length} published` : undefined}
          >
            <SeriesPosts
              seriesId={series.id}
              posts={posts}
              onChange={setPosts}
              onChanged={async () => {
                const fresh = await loadSeriesForEdit(series.id)
                if (fresh) setPosts(fresh.posts)
                await onSaved()
              }}
              onOpenPost={(post) =>
                void navigate({
                  to: "/admin/posts",
                  search: { tab: post.stage === "published" ? undefined : post.stage, open: post.id },
                })
              }
            />
          </PanelCard>
        </>
      }
      footer={
        <RecordFooter
          kind="series"
          defaults={["page", "copy"]}
          label="More for this series"
          actions={actionsOf({ id: series.id, title: name, slug: address.address, posts: posts.length, published })}
        />
      }
    />
  )
}
