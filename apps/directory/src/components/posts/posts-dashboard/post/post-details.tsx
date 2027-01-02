import * as React from "react"
import { CalendarDaysIcon, CircleDotIcon, FileTextIcon, LibraryIcon, ShapesIcon, TagIcon, TextIcon } from "lucide-react"

import { CategoryCombobox } from "@/components/directory/category-combobox"
import { ADDRESS_WHY, PageAddressRow } from "@/components/directory/listings-dashboard/address-part"
import { ListingTypeChip } from "@/components/directory/listing-type-chip"
import { NewsletterPickLine } from "@/components/newsletters/newsletter-picks"
import { PostCoverLines } from "@/components/posts/posts-dashboard/post/post-cover-card"
import { postDayText } from "@/components/posts/posts-dashboard/post/post-place-card"
import type { PostForm } from "@/components/posts/posts-dashboard/post/use-post-form"
import { CharacterCount } from "@/components/shared/character-count"
import { QuestionDropdown } from "@/components/shared/clicked-dropdown"
import { PropertyBoxRow, PropertyMenuRow, PropertyRows, PropertySaveRow } from "@/components/shared/property-rows"
import { PropertyTextRow } from "@/components/shared/property-text-row"
import { RecordDetails } from "@/components/shared/record-details"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { FieldLabel } from "@/components/ui/field-label"
import { Textarea } from "@/components/ui/textarea"
import type { Category } from "@/lib/api/directory/categories"
import { getPostErrorMessage, loadFromPlaces } from "@/lib/api/posts/posts"
import { putPostsInSeries, takePostFromSeries } from "@/lib/api/posts/setup"
import { categoryTreeOrder } from "@/lib/directory/category-tree"
import { dayForPicker, dayFromPicker } from "@/lib/events/picker-day"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLoad } from "@/lib/hooks/use-load"
import { postFirstSentence } from "@/lib/posts/first-sentence"
import { MAX_POST_SUMMARY, MAX_POST_TITLE } from "@/lib/posts/post-limits"
import { POST_STAGE_LABELS, POST_STAGES, type PostStage } from "@/lib/posts/post-stages"

const NONE = "none"
/** How many categories its places share are offered over the box. */
const CATEGORY_CHIPS = 6

/** The lines that something elsewhere opens: what stops a save, and the way to it. */
export type PostRow = "title" | "page-address" | "categories" | "summary" | "cover"
export type PostRowState = (row: PostRow) => { open: boolean; onOpenChange: (open: boolean) => void }

/** The lines of General that something elsewhere opens. Cover's is in its own tab. */
const GENERAL_ROWS = ["title", "page-address", "categories", "summary"] as const satisfies readonly PostRow[]

/**
 * A post's first card: what it is and where it has got to in General, and its
 * cover in a tab of its own. Its words are the card after it.
 */
export function PostDetails({
  form,
  categories,
  rowState,
  onStage,
}: {
  form: PostForm
  categories: Category[]
  rowState: PostRowState
  onStage: (stage: PostStage) => void
}) {
  const { post, draft, set, data, address, place, ready, saving, gaps } = form
  const chosen = categories.filter((category) => draft.categoryIds.includes(category.id)).map((category) => category.name)
  const kind = data.kinds.find((each) => each.id === draft.kindId)
  const noSummary = gaps.includes("summary")
  const noCategory = gaps.includes("category")
  const [run] = useAsyncAction(getPostErrorMessage)
  return (
    <RecordDetails
      storageId="post-details"
      tabs={[
        {
          key: "general",
          name: "General",
          openWhen: GENERAL_ROWS.some((row) => rowState(row).open),
          lines: (
      <PropertyRows>
        <PropertyTextRow
          {...rowState("title")}
          icon={<FileTextIcon />}
          label="Name"
          value={draft.title}
          shown={ready ? undefined : "Missing"}
          tone={ready ? "plain" : "wrong"}
          maxLength={MAX_POST_TITLE}
          counted
          onType={(title) => set({ title })}
        />
        <PropertyMenuRow
          icon={<CircleDotIcon />}
          label="Status"
          value={POST_STAGE_LABELS[post.stage]}
          options={POST_STAGES.map((stage) => ({ value: stage, label: POST_STAGE_LABELS[stage] }))}
          selected={post.stage}
          onPick={(stage) => onStage(stage as PostStage)}
        />
        <PropertyMenuRow
          icon={<ShapesIcon />}
          label="Type"
          value={kind ? <ListingTypeChip type={kind} /> : "None"}
          tone={kind ? "plain" : "empty"}
          options={
            data.kinds.length
              ? [{ value: NONE, label: "None" }, ...data.kinds.map((each) => ({ value: each.id, label: <ListingTypeChip type={each} /> }))]
              : []
          }
          empty="Make a type first, under Post types on the left."
          selected={draft.kindId ?? NONE}
          onPick={(id) => set({ kindId: id === NONE ? null : id })}
        />
        <PropertyBoxRow
          {...rowState("categories")}
          icon={<TagIcon />}
          label="Categories"
          value={chosen.join(", ") || (noCategory ? "Missing" : "None")}
          tone={chosen.length ? "plain" : noCategory ? "missing" : "empty"}
        >
          <CategoriesBox form={form} categories={categories} />
        </PropertyBoxRow>
        <SeriesRow form={form} />
        <PropertyBoxRow
          {...rowState("summary")}
          icon={<TextIcon />}
          label="Summary"
          value={draft.summary.trim() || (noSummary ? "Missing" : "First sentence")}
          tone={draft.summary.trim() ? "plain" : noSummary ? "missing" : "empty"}
        >
          <div className="grid gap-2">
            <div className="flex items-center justify-between gap-2">
              <FieldLabel
                htmlFor="post-summary"
                hint="Shows on cards, in search, on Google and in shared links. Written here, it shows under the title too. Empty, the post's first sentence is used."
              >
                Summary
              </FieldLabel>
              <CharacterCount value={draft.summary} max={MAX_POST_SUMMARY} />
            </div>
            <Textarea
              id="post-summary"
              autoFocus
              rows={1}
              value={draft.summary}
              maxLength={MAX_POST_SUMMARY}
              placeholder={postFirstSentence(draft.body)}
              onChange={(event) => set({ summary: event.target.value })}
            />
          </div>
        </PropertyBoxRow>
        <PropertyBoxRow
          icon={<CalendarDaysIcon />}
          label="Published"
          value={place.publishedDay ? postDayText(place.publishedDay, data.today) : "When you publish"}
          tone={place.publishedDay ? "plain" : "empty"}
        >
          <div className="grid gap-2">
            <FieldLabel hint="Today or an earlier day. It moves the post in every list that goes by date.">Published date</FieldLabel>
            <Calendar
              mode="single"
              className="justify-self-center"
              selected={dayForPicker(place.publishedDay)}
              defaultMonth={dayForPicker(place.publishedDay ?? data.today)}
              disabled={{ after: dayForPicker(data.today)! }}
              onSelect={(day) => {
                const publishedDay = dayFromPicker(day)
                if (publishedDay && publishedDay !== place.publishedDay) void run(() => form.changePlace({ publishedDay }))
              }}
            />
          </div>
        </PropertyBoxRow>
        <PageAddressRow
          {...rowState("page-address")}
          part={address}
          title={draft.title}
          hint="The part after /posts/ in the post's address. Old links forward to the new one."
        />
        <NewsletterPickLine kind="posts" id={post.id} />
        <PropertySaveRow
          state={saving}
          stopped={
            !ready
              ? { words: "Give it a title to save", fix: () => rowState("title").onOpenChange(true) }
              : address.problem
                ? { words: ADDRESS_WHY, fix: () => rowState("page-address").onOpenChange(true) }
                : null
          }
        />
      </PropertyRows>
          ),
        },
        { key: "cover", name: "Cover", openWhen: rowState("cover").open, lines: <PostCoverLines form={form} rowState={rowState} /> },
      ]}
    />
  )
}

/** Drawn only while its box is open, so what the places offer is read then and not with every post opened. */
function CategoriesBox({ form, categories }: { form: PostForm; categories: Category[] }) {
  const { draft, set, placeIds } = form
  const places = useLoad(() => loadFromPlaces(placeIds), getPostErrorMessage, { keys: [placeIds.join()] }).data
  const ordered = React.useMemo(() => categoryTreeOrder(categories), [categories])
  const offered = (places?.categories ?? []).filter((category) => !draft.categoryIds.includes(category.id)).slice(0, CATEGORY_CHIPS)
  const toggle = (id: string) =>
    set({
      categoryIds: (draft.categoryIds.includes(id) ? draft.categoryIds.filter((each) => each !== id) : [...draft.categoryIds, id]).sort(),
    })
  return (
    <div className="grid gap-3">
      {offered.length ? (
        <div className="grid gap-2">
          <p className="text-sm font-medium">From the places in this post</p>
          <div className="flex flex-wrap gap-1.5">
            {offered.map((category) => (
              <Button
                key={category.id}
                type="button"
                variant="outline"
                size="sm"
                aria-label={`Add ${category.name}`}
                onClick={() => toggle(category.id)}
              >
                {category.name}
              </Button>
            ))}
          </div>
        </div>
      ) : null}
      <div className="grid gap-2">
        <FieldLabel htmlFor="post-category">Categories</FieldLabel>
        <CategoryCombobox idPrefix="post-category" rows={ordered} checked={new Set(draft.categoryIds)} onToggle={toggle} />
      </div>
    </div>
  )
}

/** A post is in one series or none. Moving it out of one asks first. */
function SeriesRow({ form }: { form: PostForm }) {
  const { post, data, seriesId, setSeriesId } = form
  const [run, busy] = useAsyncAction(getPostErrorMessage)
  const [asks, setAsks] = React.useState<{ id: string; title: string; from: string } | null>(null)
  const current = data.series.find((series) => series.id === seriesId)

  const put = (id: string, agreed: boolean) =>
    void run(async () => {
      if (id === NONE) {
        await takePostFromSeries(post.id)
        setSeriesId(null)
      } else {
        const answer = await putPostsInSeries(id, [post.id], agreed)
        if (answer.kind === "asks") {
          setAsks({ id, title: answer.series, from: answer.moving[0]?.from ?? current?.title ?? "another series" })
          return
        }
        setSeriesId(id)
      }
      setAsks(null)
      form.onSaved()
    })

  return (
    <>
      <PropertyMenuRow
        icon={<LibraryIcon />}
        label="Series"
        value={current?.title ?? "None"}
        tone={current ? "plain" : "empty"}
        options={data.series.length ? [{ value: NONE, label: "None" }, ...data.series.map((series) => ({ value: series.id, label: series.title }))] : []}
        empty="Make a series in the Series row first."
        selected={seriesId ?? NONE}
        busy={busy}
        onPick={(id) => put(id, false)}
      />
      <QuestionDropdown
        open={asks !== null}
        onOpenChange={(next) => {
          if (!next) setAsks(null)
        }}
        title={`Move this post to ${asks?.title ?? "that series"}?`}
        description={`It is in ${asks?.from ?? "another series"} now. A post is in one series, so it leaves that one.`}
        confirmLabel="Move it"
        destructive={false}
        loading={busy}
        onConfirm={() => {
          if (asks) put(asks.id, true)
        }}
      />
    </>
  )
}
