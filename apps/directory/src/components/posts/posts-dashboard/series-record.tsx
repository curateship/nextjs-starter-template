import * as React from "react"
import { AlignLeftIcon, FileTextIcon, ImageIcon, LibraryIcon, TypeIcon } from "lucide-react"
import { useNavigate } from "@tanstack/react-router"

import type { RowMenuItem } from "@/components/crm/crm-row"
import { RecordFrame } from "@/components/crm/record-frame"
import { ADDRESS_WHY, AddressPartRow, useAddressPart } from "@/components/directory/listings-dashboard/address-part"
import { DetailNote } from "@/components/directory/listings-dashboard/detail-rows"
import {
  AutoSaveWords,
  PickGroup,
  RecordMenu,
  useAutoSave,
  useOpenInMenu,
} from "@/components/directory/listings-dashboard/section-parts"
import { PropertyBoxRow, PropertyRows, PropertyText } from "@/components/directory/property-rows"
import { SeriesPosts } from "@/components/posts/posts-dashboard/series-posts"
import { CharacterCount } from "@/components/shared/character-count"
import { ImageUpload } from "@/components/shared/image-upload"
import { PanelCard } from "@/components/shared/panel-card"
import { RecordPreviewLink } from "@/components/shared/record-preview-link"
import { ErrorRow } from "@/components/ui/error-row"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { LoadingRow } from "@/components/ui/loading-row"
import { Textarea } from "@/components/ui/textarea"
import { getPostErrorMessage } from "@/lib/api/posts/posts"
import { loadSeriesForEdit, saveSeries } from "@/lib/api/posts/setup"
import { plural } from "@/lib/format/plural"
import { useLoad } from "@/lib/hooks/use-load"
import { MAX_SERIES_INTRO, MAX_SERIES_TITLE } from "@/lib/posts/post-limits"
import type { SeriesForEdit } from "@/lib/posts/post-series"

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
  actions,
  busy,
  onSaved,
}: {
  seriesId: string
  title: string
  read: (id: string) => Promise<SeriesForEdit | null>
  actions: RowMenuItem[]
  busy: boolean
  onSaved: () => Promise<unknown>
}) {
  // Wrapped, so a series that is gone (an answer of null) is told apart from one still being read.
  const read = useLoad(() => readSeries(seriesId).then((record) => ({ record })), getPostErrorMessage, { keys: [seriesId] })
  const record = read.data?.record
  if (!record) {
    return (
      <RecordFrame
        avatar={<LibraryIcon aria-hidden />}
        title={title}
        hideLabel="Hide the series"
        body={
          read.error ? (
            <ErrorRow message={read.error} onRetry={read.retry} />
          ) : read.data ? (
            <DetailNote>That series no longer exists.</DetailNote>
          ) : (
            <LoadingRow label="Opening the series…" />
          )
        }
      />
    )
  }
  return <SeriesForm key={seriesId} record={record} actions={actions} busy={busy} onSaved={onSaved} />
}

function SeriesForm({
  record,
  actions,
  busy,
  onSaved,
}: {
  record: SeriesForEdit
  actions: RowMenuItem[]
  busy: boolean
  onSaved: () => Promise<unknown>
}) {
  const { series } = record
  const navigate = useNavigate()
  const [title, setTitle] = React.useState(series.title)
  const [intro, setIntro] = React.useState(series.intro)
  const [coverImage, setCoverImage] = React.useState(series.coverImage)
  const [posts, setPosts] = React.useState(record.posts)
  const [titleOpen, setTitleOpen] = React.useState(false)
  const ready = title.trim().length > 0
  const published = posts.filter((post) => post.stage === "published").length

  const auto = useAutoSave({
    value: { title, intro, coverImage },
    ready,
    message: getPostErrorMessage,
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
  const { menu, openBox } = useOpenInMenu()

  return (
    <RecordFrame
      avatar={coverImage ? <img src={coverImage} alt="" className="size-6 rounded-md object-cover" /> : <LibraryIcon aria-hidden />}
      title={title.trim() || "Untitled series"}
      line={`${posts.length} ${plural(posts.length, "post", "posts")} · /posts/series/${address.address}`}
      hideLabel="Hide the series"
      actions={
        <>
          <RecordPreviewLink word="series" path={published ? `/posts/series/${address.address}` : null} published />
          <RecordMenu
            label="Series menu"
            menu={menu}
            groups={
              <PickGroup title="Series">
                <AddressPartRow
                  part={address}
                  title={title}
                  hint="The part after /posts/series/ in the series' address. Old links forward to the new one."
                />
              </PickGroup>
            }
            actions={actions.map((action) => ({ ...action, disabled: busy }))}
          />
        </>
      }
      bodyClassName="gap-3 pt-2"
      body={
        <>
          <PropertyRows>
            <PropertyBoxRow
              icon={<TypeIcon />}
              label="Title"
              value={title.trim() ? <PropertyText>{title.trim()}</PropertyText> : "Missing"}
              tone={ready ? "plain" : "wrong"}
              open={titleOpen}
              onOpenChange={setTitleOpen}
            >
              <div className="grid gap-2">
                <div className="flex items-center justify-between gap-2">
                  <FieldLabel htmlFor="series-title">Title</FieldLabel>
                  <CharacterCount value={title} max={MAX_SERIES_TITLE} />
                </div>
                <Input
                  id="series-title"
                  value={title}
                  maxLength={MAX_SERIES_TITLE}
                  aria-invalid={!ready}
                  onChange={(event) => setTitle(event.target.value)}
                />
              </div>
            </PropertyBoxRow>
            <PropertyBoxRow
              icon={<AlignLeftIcon />}
              label="Introduction"
              value={intro.trim() ? <PropertyText>{intro.trim()}</PropertyText> : "None"}
              tone={intro.trim() ? "plain" : "empty"}
            >
              <div className="grid gap-2">
                <div className="flex items-center justify-between gap-2">
                  <FieldLabel htmlFor="series-intro" hint="Shown under the title on the series' page. An empty line starts a new paragraph.">
                    Introduction
                  </FieldLabel>
                  <CharacterCount value={intro} max={MAX_SERIES_INTRO} />
                </div>
                <Textarea
                  id="series-intro"
                  className="min-h-28"
                  maxLength={MAX_SERIES_INTRO}
                  value={intro}
                  onChange={(event) => setIntro(event.target.value)}
                />
              </div>
            </PropertyBoxRow>
            <PropertyBoxRow
              icon={<ImageIcon />}
              label="Cover image"
              value={coverImage ? <img src={coverImage} alt="" className="size-6 rounded-md object-cover" /> : "None"}
              tone={coverImage ? "plain" : "empty"}
            >
              <ImageUpload
                label="Cover image"
                hint="Shown at the top of the series' page, and when it is shared."
                value={coverImage}
                className="max-w-48"
                onChange={(url) => setCoverImage(url)}
              />
            </PropertyBoxRow>
          </PropertyRows>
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
      state={
        <>
          <AutoSaveWords
            state={address.saving ? "saving" : auto.state}
            ready={ready && !address.problem}
            why={ready ? ADDRESS_WHY : "Give it a title to save"}
            onFix={() => (ready ? openBox({ row: `${address.id}-row`, box: address.id }) : setTitleOpen(true))}
          />
          <span className="text-muted-foreground">
            {published ? "Readers can see it" : "No page until a post is published"}
          </span>
        </>
      }
    />
  )
}
