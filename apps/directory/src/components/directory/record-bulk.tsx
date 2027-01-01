import * as React from "react"
import { EyeIcon, EyeOffIcon, StarIcon, StarOffIcon, TagIcon, Trash2Icon } from "lucide-react"

import { CategoryCombobox } from "@/components/directory/category-combobox"
import { FormButtons } from "@/components/shared/clicked-dropdown"
import { DropdownView } from "@/components/shared/dropdown-view"
import type { ActionView, RecordAction } from "@/components/shared/record-footer"
import type { QuestionWords } from "@/components/shared/three-panel/record-actions"
import type { RecordsListState } from "@/components/shared/three-panel/records-list"
import { FieldLabel } from "@/components/ui/field-label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import type { Category } from "@/lib/api/directory/categories"
import type { BulkChange } from "@/lib/bulk-change"
import { categoryTreeOrder } from "@/lib/directory/category-tree"
import { useAsyncAction } from "@/lib/hooks/use-async-action"

/**
 * What Select offers on every dashboard's list, in the same words: a category,
 * Publish and Unpublish, Feature and Stop featuring, Delete. A list picks the
 * ones it has and says what each sends.
 */

type Send<Value> = (value: Value) => Promise<BulkChange>

/** Publish, then Unpublish. `live` says what publishing does, where it does more than show a page. */
export function publishBulk(list: RecordsListState, send: Send<"published" | "draft">, live?: string): RecordAction[] {
  const { these, ticked } = list
  return [
    list.ask({
      tick: "publish",
      label: "Publish",
      icon: EyeIcon,
      title: `Publish ${these}?`,
      description: live ?? "Visitors can see each of them at once. The ones already published stay as they are.",
      confirmLabel: `Publish ${these}`,
      job: () => list.changeMany(ticked, () => send("published")),
    }),
    list.ask({
      tick: "unpublish",
      label: "Unpublish",
      icon: EyeOffIcon,
      title: `Unpublish ${these}?`,
      description: "Each goes back to a draft, and its page stops opening. Nothing is deleted.",
      confirmLabel: `Unpublish ${these}`,
      job: () => list.changeMany(ticked, () => send("draft")),
    }),
  ]
}

/** The free switch an admin sets by hand. `where` is "the Events page". */
export function featureBulk(list: RecordsListState, where: string, send: Send<boolean>): RecordAction[] {
  const { these, ticked } = list
  return [
    list.ask({
      tick: "feature",
      label: "Feature",
      icon: StarIcon,
      title: `Feature ${these}?`,
      description: `They are shown first on ${where}. It is free, so nobody pays and no paid spot is made.`,
      confirmLabel: `Feature ${these}`,
      job: () => list.changeMany(ticked, () => send(true)),
    }),
    list.ask({
      tick: "unfeature",
      label: "Stop featuring",
      icon: StarOffIcon,
      title: `Stop featuring ${these}?`,
      description: `They stop being shown first on ${where}. A spot somebody paid for keeps running.`,
      confirmLabel: `Stop featuring ${these}`,
      job: () => list.changeMany(ticked, () => send(false)),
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
        work={(change) => list.changeMany(list.ticked, () => send(change))}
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
      footer={<FormButtons submitLabel={`Set ${list.these}`} busy={busy} disabled={!categoryId} onCancel={onClose} />}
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
