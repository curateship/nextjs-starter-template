import * as React from "react"
import { CopyIcon, LayoutTemplateIcon, Trash2Icon } from "lucide-react"

import { CategoryCombobox } from "@/components/directory/category-combobox"
import { CustomFieldGroups } from "@/components/directory/custom-field-groups"
import { AddressPartRow } from "@/components/directory/listings-dashboard/address-part"
import { DetailNote } from "@/components/directory/listings-dashboard/detail-rows"
import { RecordMenu } from "@/components/directory/listings-dashboard/section-parts"
import { ListingTypeChip } from "@/components/directory/listing-type-chip"
import { PostCoverRows } from "@/components/posts/posts-dashboard/post/post-cover-rows"
import { PostGoogleTab } from "@/components/posts/posts-dashboard/post/post-google-tab"
import { PostPlaceRows } from "@/components/posts/posts-dashboard/post/post-place-rows"
import { PostViewsTab } from "@/components/posts/posts-dashboard/post/post-views-tab"
import type { PostForm } from "@/components/posts/posts-dashboard/post/use-post-form"
import { CharacterCount } from "@/components/shared/character-count"
import { PickGroup, PickMenuRow, PickRow } from "@/components/shared/notes/pick-rows"
import type { TabbedMenuState } from "@/components/shared/notes/tabbed-menu"
import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { FieldLabel } from "@/components/ui/field-label"
import { Textarea } from "@/components/ui/textarea"
import type { Category } from "@/lib/api/directory/categories"
import { getPostErrorMessage, loadFromPlaces } from "@/lib/api/posts/posts"
import { putPostsInSeries, takePostFromSeries } from "@/lib/api/posts/setup"
import { categoryTreeOrder } from "@/lib/directory/category-tree"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLastValue } from "@/lib/hooks/use-last-value"
import { useLoad } from "@/lib/hooks/use-load"
import { postFirstSentence } from "@/lib/posts/first-sentence"
import { MAX_POST_SUMMARY } from "@/lib/posts/post-limits"
import { POST_STAGE_LABELS, POST_STAGES, type PostStage } from "@/lib/posts/post-stages"

const NONE = "none"
/** How many categories its places share are offered over the box. */
const CATEGORY_CHIPS = 6

export type PostActions = {
  busy: boolean
  duplicate: () => void
  remove: () => void
  saveAsTemplate: () => void
  moveTo: (stage: PostStage) => void
}

/**
 * A post's ⋮, in the right panel's header and the big window's (task
 * posts/01, Part 2): General, Cards and Google, and Views.
 */
export function PostMenu({
  form,
  categories,
  actions,
  menu,
}: {
  form: PostForm
  categories: Category[]
  actions: PostActions
  menu: TabbedMenuState
}) {
  return (
    <RecordMenu
      label="More for this post"
      menu={menu}
      groups={<GeneralRows form={form} categories={categories} moveTo={actions.moveTo} />}
      actions={[
        {
          label: "Save as a template",
          icon: <LayoutTemplateIcon className="size-4" />,
          disabled: actions.busy,
          onSelect: actions.saveAsTemplate,
        },
        { label: "Duplicate", icon: <CopyIcon className="size-4" />, disabled: actions.busy, onSelect: actions.duplicate },
        {
          label: "Delete post",
          icon: <Trash2Icon className="size-4" />,
          destructive: true,
          disabled: actions.busy,
          onSelect: actions.remove,
        },
      ]}
      tabs={[
        { value: "google", label: "Cards and Google", content: <PostGoogleTab form={form} /> },
        { value: "views", label: "Views", content: <PostViewsTab postId={form.post.id} /> },
      ]}
    />
  )
}

/** Drawn only while the ⋮ is open, so what the places offer is read then and not with every post opened. */
function GeneralRows({
  form,
  categories,
  moveTo,
}: {
  form: PostForm
  categories: Category[]
  moveTo: (stage: PostStage) => void
}) {
  const { post, draft, set, data, address, placeIds } = form
  const places = useLoad(() => loadFromPlaces(placeIds), getPostErrorMessage, { keys: [placeIds.join()] }).data
  const ordered = React.useMemo(() => categoryTreeOrder(categories), [categories])
  const chosen = categories.filter((category) => draft.categoryIds.includes(category.id)).map((category) => category.name)
  const offered = (places?.categories ?? []).filter((category) => !draft.categoryIds.includes(category.id)).slice(0, CATEGORY_CHIPS)
  const toggle = (id: string) =>
    set({
      categoryIds: (draft.categoryIds.includes(id)
        ? draft.categoryIds.filter((each) => each !== id)
        : [...draft.categoryIds, id]
      ).sort(),
    })
  const kind = data.kinds.find((each) => each.id === draft.kindId)

  return (
    <>
      <PickGroup title="The post">
        <AddressPartRow
          part={address}
          title={draft.title}
          hint="The part after /posts/ in the post's address. Old links forward to the new one."
        />
        <PickRow label="Summary" value={draft.summary.trim() ? "Written" : "First sentence"} empty={!draft.summary.trim()}>
          <div className="grid gap-2">
            <div className="flex items-center justify-between gap-2">
              <FieldLabel htmlFor="post-summary" hint="Shows on cards, in search, on Google and in shared links. Written here, it shows under the title too.">
                Summary
              </FieldLabel>
              <CharacterCount value={draft.summary} max={MAX_POST_SUMMARY} />
            </div>
            <Textarea
              id="post-summary"
              rows={4}
              value={draft.summary}
              maxLength={MAX_POST_SUMMARY}
              placeholder={postFirstSentence(draft.body)}
              onChange={(event) => set({ summary: event.target.value })}
            />
            {draft.summary.trim() ? null : (
              <p className="text-xs text-muted-foreground">Empty, so the post's first sentence is used.</p>
            )}
          </div>
        </PickRow>
        <PickRow label="Categories" value={chosen.join(", ") || "None"} empty={!chosen.length}>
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
              <CategoryCombobox
                idPrefix="post-category"
                rows={ordered}
                checked={new Set(draft.categoryIds)}
                onToggle={toggle}
              />
            </div>
          </div>
        </PickRow>
        {data.kinds.length ? (
          <PickMenuRow
            label="Kind"
            value={kind ? <ListingTypeChip type={kind} /> : "None"}
            empty={!kind}
            options={[
              { value: NONE, label: "None" },
              ...data.kinds.map((each) => ({ value: each.id, label: <ListingTypeChip type={each} /> })),
            ]}
            selected={draft.kindId ?? NONE}
            onPick={(id) => set({ kindId: id === NONE ? null : id })}
          />
        ) : (
          <PickRow label="Kind" value="None" empty>
            <DetailNote>Make a kind in the Kinds row first.</DetailNote>
          </PickRow>
        )}
        <SeriesRow form={form} />
      </PickGroup>
      <PostCoverRows form={form} places={places} />
      <PostPlaceRows form={form} />
      <CustomFieldGroups
        sections={data.sections}
        values={draft.customValues}
        page="the post's page"
        onChange={(customValues) => set({ customValues })}
      />
      <PickGroup title="Stage">
        <PickMenuRow
          label="Stage"
          value={POST_STAGE_LABELS[post.stage]}
          options={POST_STAGES.map((stage) => ({ value: stage, label: POST_STAGE_LABELS[stage] }))}
          selected={post.stage}
          onPick={(stage) => moveTo(stage as PostStage)}
        />
      </PickGroup>
    </>
  )
}

/** A post is in one series or none. Moving it out of one asks first. */
function SeriesRow({ form }: { form: PostForm }) {
  const { post, data, seriesId, setSeriesId } = form
  const [run, busy] = useAsyncAction(getPostErrorMessage)
  const [asks, setAsks] = React.useState<{ id: string; title: string; from: string } | null>(null)
  const lastAsks = useLastValue(asks)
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

  if (!data.series.length) {
    return (
      <PickRow label="Series" value="None" empty>
        <DetailNote>Make a series in the Series row first.</DetailNote>
      </PickRow>
    )
  }
  return (
    <>
      <PickMenuRow
        label="Series"
        value={current?.title ?? "None"}
        empty={!current}
        options={[{ value: NONE, label: "None" }, ...data.series.map((series) => ({ value: series.id, label: series.title }))]}
        selected={seriesId ?? NONE}
        onPick={(id) => put(id, false)}
      />
      <ConfirmDialog
        open={asks !== null}
        onOpenChange={(next) => {
          if (!next) setAsks(null)
        }}
        title={`Move this post to ${lastAsks?.title ?? "that series"}?`}
        description={`It is in ${lastAsks?.from ?? "another series"} now. A post is in one series, so it leaves that one.`}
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
