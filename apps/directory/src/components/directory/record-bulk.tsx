import * as React from "react"
import { EyeIcon, EyeOffIcon, type LucideIcon, ShapesIcon, StarIcon, StarOffIcon, TagIcon, Trash2Icon } from "lucide-react"

import { CategoryCombobox } from "@/components/directory/category-combobox"
import { typeChoices } from "@/components/directory/type-choices"
import type { Choice } from "@/components/shared/choice-list"
import type { PickQuestion } from "@/components/shared/picked-value"
import { FormButtons } from "@/components/shared/clicked-dropdown"
import { DropdownView } from "@/components/shared/dropdown-view"
import type { ActionView, RecordAction } from "@/components/shared/record-footer"
import type { QuestionWords, RowNow } from "@/components/shared/three-panel/record-actions"
import { type BulkPick, BulkPickRows, type RecordsListState } from "@/components/shared/three-panel/records-list"
import { FieldLabel } from "@/components/ui/field-label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import type { Category } from "@/lib/api/directory/categories"
import type { BulkChange } from "@/lib/bulk-change"
import { type ListingType, NO_KIND } from "@/lib/directory/listing-types"
import { categoryTreeOrder } from "@/lib/directory/category-tree"
import { useAsyncAction } from "@/lib/hooks/use-async-action"

/**
 * What Select offers on every dashboard's list, in the same words: a category,
 * Publish and Unpublish, Feature and Stop featuring, Delete. A list picks the
 * ones it has and says what each sends.
 */

type Send<Value> = (ids: string[], value: Value) => Promise<BulkChange>

/**
 * What picking Published in a cell, or in a row's right-click menu, asks first
 * (Tyler's polish pick, 1 Jan 2027: "Publishing from a cell asks first").
 * Taking something down asks nothing.
 */
export const publishAsks =
  (title: string, live: string) =>
  (next: string): PickQuestion | null =>
    next === "published" ? { title: `Publish ${title}?`, description: live, confirmLabel: "Publish" } : null

/** Publish, then Unpublish. `live` says what publishing does, where it does more than show a page. */
export function publishBulk(list: RecordsListState, send: Send<"published" | "draft">, live?: string): RecordAction[] {
  const { these } = list
  return [
    list.ask({
      tick: "publish",
      label: "Publish",
      icon: EyeIcon,
      title: `Publish ${these}?`,
      description: live ?? "Visitors can see each of them at once. The ones already published stay as they are.",
      confirmLabel: `Publish ${these}`,
      job: () => list.changeMany(list.ticked, (ids) => send(ids, "published")),
    }),
    list.ask({
      tick: "unpublish",
      label: "Unpublish",
      icon: EyeOffIcon,
      title: `Unpublish ${these}?`,
      description: "Each goes back to a draft, and its page stops opening. Nothing is deleted.",
      confirmLabel: `Unpublish ${these}`,
      job: () => list.changeMany(list.ticked, (ids) => send(ids, "draft")),
    }),
  ]
}

/** "Set a type" as its button says it. How many are ticked is in the heading over it. */
const theOne = (label: string) => label.replace(/^Set an? /, "Set the ")

/**
 * One value for all of them, from the same choices a cell of its column has
 * (Tyler's polish pick, 1 Jan 2027: "Select changes what a cell changes"). It
 * asks first, because a wrong pick changes many records.
 */
export function choiceBulk(
  list: RecordsListState,
  {
    key,
    label,
    icon,
    options,
    none,
    description,
    now,
    send,
  }: {
    /** Never renamed. */
    key: string
    /** "Set a type". */
    label: string
    icon: LucideIcon
    options: readonly Choice[]
    /** Said while there is nothing to choose yet. */
    none?: string
    description: string | ((value: string) => string)
    /** What each is after it, for one that leaves the list it is in. */
    now?: (value: string) => RowNow
    send: Send<string>
  }
): BulkPick {
  return {
    key,
    label,
    icon,
    content: (menu) => (
      <BulkPickRows
        menu={menu}
        none={none}
        rows={options.map((option) => ({ key: option.value, label: option.label, text: option.text, value: option }))}
        onPick={(option) => {
          const words = option.text ?? String(option.label)
          list.rowActions.start(
            list.ask({
              tick: key,
              label,
              icon,
              title: `Set ${list.these} to ${words}?`,
              description: typeof description === "string" ? description : description(option.value),
              confirmLabel: theOne(label),
              job: () => list.changeMany(list.ticked, (ids) => send(ids, option.value), { now: now?.(option.value) }),
            })
          )
        }}
      />
    ),
  }
}

/** A type for all of them, or none. */
export function typeBulk(
  list: RecordsListState,
  kinds: readonly Pick<ListingType, "id" | "name" | "color">[],
  send: Send<string | null>
): BulkPick {
  return choiceBulk(list, {
    key: "kind",
    label: "Set a type",
    icon: ShapesIcon,
    options: kinds.length ? [...typeChoices(kinds), { value: "none", label: NO_KIND }] : [],
    none: "There are no types yet. Make one from a row's Type.",
    description: "It takes the place of the type each has now.",
    send: (ids, value) => send(ids, value === "none" ? null : value),
  })
}

/** The free switch an admin sets by hand. `where` is "the Events page". */
export function featureBulk(list: RecordsListState, where: string, send: Send<boolean>): RecordAction[] {
  const { these } = list
  return [
    list.ask({
      tick: "feature",
      label: "Feature",
      icon: StarIcon,
      title: `Feature ${these}?`,
      description: `They are shown first on ${where}. It is free, so nobody pays and no paid spot is made.`,
      confirmLabel: `Feature ${these}`,
      job: () => list.changeMany(list.ticked, (ids) => send(ids, true)),
    }),
    list.ask({
      tick: "unfeature",
      label: "Stop featuring",
      icon: StarOffIcon,
      title: `Stop featuring ${these}?`,
      description: `They stop being shown first on ${where}. A spot somebody paid for keeps running.`,
      confirmLabel: `Stop featuring ${these}`,
      job: () => list.changeMany(list.ticked, (ids) => send(ids, false)),
    }),
  ]
}

/** Delete, last. `goes` says what goes with them and what stays. */
export function deleteBulk(list: RecordsListState, goes: QuestionWords, send: () => Promise<{ done: string[]; kept: string[] }>): RecordAction {
  const { these } = list
  return list.ask({
    tick: "delete",
    label: "Delete",
    icon: Trash2Icon,
    destructive: true,
    title: `Delete ${these}?`,
    description: goes,
    confirmLabel: `Delete ${these}`,
    job: () => list.deleteMany(send),
  })
}

/**
 * Deletes these one at a time. One that fails does not stop the rest, and
 * stays ticked (`workspace/docs/changing-many-records.md`). When every one
 * fails, the first reason is thrown.
 */
export async function oneByOne(ids: readonly string[], remove: (id: string) => Promise<unknown>) {
  const done: string[] = []
  const kept: string[] = []
  let reason: unknown
  for (const id of ids) {
    try {
      await remove(id)
      done.push(id)
    } catch (error) {
      kept.push(id)
      reason ??= error
    }
  }
  if (!done.length) throw reason
  return { done, kept }
}

type CategoryChange = { categoryId: string; mode: "add" | "replace" }

/** One category for all of them, joining the ones they have or taking their place. */
export function categoryBulk(
  list: RecordsListState,
  categories: Category[],
  describeError: (error: unknown) => string,
  send: Send<CategoryChange>
): RecordAction {
  return {
    tick: "category",
    label: "Set a category",
    icon: TagIcon,
    view: (dropdown) => (
      <CategoryForm
        {...dropdown}
        list={list}
        categories={categories}
        describeError={describeError}
        work={(change) => list.changeMany(list.ticked, (ids) => send(ids, change))}
      />
    ),
  }
}

function CategoryForm({
  back,
  onLeave,
  onClose,
  list,
  categories,
  describeError,
  work,
}: ActionView & {
  list: RecordsListState
  categories: Category[]
  describeError: (error: unknown) => string
  work: (change: CategoryChange) => Promise<unknown>
}) {
  const [categoryId, setCategoryId] = React.useState<string | null>(null)
  const [mode, setMode] = React.useState<CategoryChange["mode"]>("add")
  const [run, busy] = useAsyncAction(describeError)
  const elsewhere = list.withElsewhere("")
  return (
    <DropdownView
      back={back}
      title={`Set a category on ${list.these}`}
      busy={busy}
      onLeave={onLeave}
      onSubmit={() => {
        if (!categoryId) return
        void run(async () => {
          await work({ categoryId, mode })
          onClose()
        })
      }}
      footer={<FormButtons submitLabel={theOne("Set a category")} busy={busy} disabled={!categoryId} onCancel={onClose} />}
    >
      <div className="grid gap-2">
        <FieldLabel htmlFor="bulk-category-field">Category</FieldLabel>
        <CategoryCombobox
          idPrefix="bulk-category"
          rows={categoryTreeOrder(categories)}
          checked={new Set(categoryId ? [categoryId] : [])}
          disabled={busy}
          onToggle={(id) => setCategoryId((current) => (current === id ? null : id))}
        />
      </div>
      <div className="grid gap-2">
        <FieldLabel htmlFor="bulk-category-mode">The categories they have now</FieldLabel>
        <Select value={mode} disabled={busy} onValueChange={(value) => setMode(value === "replace" ? "replace" : "add")}>
          <SelectTrigger id="bulk-category-mode" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="add">Stay, and this one joins them</SelectItem>
            <SelectItem value="replace">Go, and this one takes their place</SelectItem>
          </SelectContent>
        </Select>
      </div>
      {elsewhere ? <p className="text-sm text-muted-foreground">{elsewhere.trim()}</p> : null}
    </DropdownView>
  )
}
