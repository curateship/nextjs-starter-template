import { StarIcon } from "lucide-react"

import { CategoryCombobox } from "@/components/directory/category-combobox"
import type { Choice } from "@/components/shared/choice-list"
import type { ListFilter } from "@/components/shared/list-filters"
import { FormCell, MissingCell, NoneCell } from "@/components/shared/table-cells"
import { NewChoice, type NewRecordForm } from "@/components/shared/three-panel/new-record"
import { FieldLabel } from "@/components/ui/field-label"
import type { Category } from "@/lib/api/directory/categories"
import { categoryTreeOrder, toggled } from "@/lib/directory/category-tree"

/** The last category, then how many more there are (Tyler, 21 Dec 2026: "It should select the last one and says +3 more"). Its box lists them all. */
export function CategoryWords({ categories, primaryId }: { categories: Pick<Category, "id" | "name">[]; primaryId: string | null }) {
  const last = [...categories].sort((a, b) => Number(b.id === primaryId) - Number(a.id === primaryId)).at(-1)
  if (!last) return null
  const more = categories.length - 1
  return (
    <>
      {last.id === primaryId ? <StarIcon className="size-3.5 shrink-0 fill-current" aria-label="Primary" /> : null}
      <span className="truncate">{last.name}</span>
      {more ? (
        <span className="shrink-0 text-muted-foreground">
          +{more}
          <span className="hidden @[14.75rem]/details:inline"> more</span>
        </span>
      ) : null}
    </>
  )
}

type Filed = { ids: string[]; primaryId: string | null }

/**
 * A record's categories in its row, in the box its Details has: every one of
 * them, and the starred one where the record has a primary.
 */
export function CategoriesCell({
  of,
  categories,
  ids,
  primaryId = null,
  hasPrimary = false,
  missing,
  hint,
  onSave,
}: {
  /** The record's name. */
  of: string
  categories: Category[]
  ids: string[]
  primaryId?: string | null
  hasPrimary?: boolean
  /** With none, it is a gap its Details calls missing. */
  missing: boolean
  hint: string
  onSave: (filed: Filed) => Promise<unknown>
}) {
  const field = `categories-of-${of.replace(/\W+/g, "-")}`
  return (
    <FormCell<Filed>
      label={`Categories of ${of}`}
      value={{ ids, primaryId }}
      onSave={onSave}
      box={(draft, update) => (
        <div className="grid gap-2">
          <FieldLabel htmlFor={`${field}-field`} hint={hint}>
            Categories
          </FieldLabel>
          <CategoryCombobox
            idPrefix={field}
            rows={categoryTreeOrder(categories)}
            checked={new Set(draft.ids)}
            primary={hasPrimary ? { id: draft.primaryId, onChange: (next) => update({ primaryId: next }) } : undefined}
            onToggle={(id) => update({ ids: toggled(draft.ids, id), ...(id === draft.primaryId ? { primaryId: null } : null) })}
          />
        </div>
      )}
    >
      {(draft) => {
        const filed = categories.filter((category) => draft.ids.includes(category.id))
        return filed.length ? <CategoryWords categories={filed} primaryId={draft.primaryId} /> : missing ? <MissingCell /> : <NoneCell />
      }}
    </FormCell>
  )
}

const categoryChoices = (categories: Category[]): Choice[] =>
  categoryTreeOrder(categories).map(({ category, depth }) => ({ value: category.id, label: category.name, depth }))

/** Filter's Category, the tree by indent. */
export const categoryFilter = (categories: Category[], value: string | undefined, onPick: (category: string | undefined) => void): ListFilter => ({
  id: "category",
  label: "Category",
  all: "All categories",
  value,
  options: categoryChoices(categories),
  onPick,
})

/** The category a New box starts with, when the list is filtered to one. Nothing where it isn't. */
export function NewCategory<Values extends { categoryId: string }>({ form, categories, filtered }: { form: NewRecordForm<Values>; categories: Category[]; filtered: string | undefined }) {
  if (!filtered) return null
  return (
    <NewChoice
      form={form}
      name={"categoryId" as Extract<keyof Values, string>}
      label="Category"
      hint="The one the list is filtered to."
      options={categoryChoices(categories)}
    />
  )
}
