import { PickSearchRow } from "@/components/directory/pick-search-row"
import { NewRecord, NewText } from "@/components/shared/three-panel/new-record"
import { type Category, getCategoryErrorMessage, saveNewCategory } from "@/lib/api/directory/categories"
import { categoryTreeOrder } from "@/lib/directory/category-tree"
import { CATEGORY_NAME_MAX } from "@/lib/directory/field-lengths"

/** Where a category may hang: anywhere but under itself or its own branch. The server refuses the same. */
function parentChoicesFor(categories: Category[], category: Category | null) {
  if (!category) return categoryTreeOrder(categories)
  const blocked = new Set([category.id])
  let grew = true
  while (grew) {
    grew = false
    for (const row of categories) {
      if (row.parentId && blocked.has(row.parentId) && !blocked.has(row.id)) {
        blocked.add(row.id)
        grew = true
      }
    }
  }
  return categoryTreeOrder(categories).filter(({ category: row }) => !blocked.has(row.id))
}

/** The list "Sits under" opens, the same in New category and on a category: top level first, then the tree. */
export function parentPicks(categories: Category[], category: Category | null) {
  return [
    { value: "top", label: "Nothing, it is top level" },
    ...parentChoicesFor(categories, category).map(({ category: row, depth }) => ({ value: row.id, label: row.name, depth })),
  ]
}

const EMPTY = { name: "" }

/** New category: a name and where it sits. Right-click's "New category under it" opens it with the parent picked. */
export function NewCategoryDropdown({
  categories,
  state,
  onStateChange,
  onCreated,
}: {
  categories: Category[]
  state: { open: boolean; parentId: string | null }
  onStateChange: (state: { open: boolean; parentId: string | null }) => void
  onCreated: (made: Category) => Promise<void>
}) {
  const parentName = categories.find((each) => each.id === state.parentId)?.name
  return (
    <NewRecord
      noun="category"
      open={state.open}
      onOpenChange={(open) => onStateChange({ open, parentId: open ? state.parentId : null })}
      empty={EMPTY}
      missing={({ name }) => ({ name: name.trim() ? undefined : "Give the category a name." })}
      describeError={getCategoryErrorMessage}
      create={({ name }) => saveNewCategory({ name: name.trim(), parentId: state.parentId })}
      onCreated={onCreated}
    >
      {(form) => (
        <>
          <NewText form={form} name="name" label="Name" max={CATEGORY_NAME_MAX} example="Coffee shops" autoFocus />
          {/* In a frame, because here it stands among boxes. */}
          <div className="overflow-hidden rounded-lg border">
            <PickSearchRow
              label="Sits under"
              value={parentName ?? "Nothing"}
              empty={!parentName}
              searchLabel="Search categories"
              noMatch="No category matches."
              choices={parentPicks(categories, null)}
              selected={state.parentId ?? "top"}
              onPick={(value) => onStateChange({ open: true, parentId: value === "top" ? null : value })}
            />
          </div>
        </>
      )}
    </NewRecord>
  )
}
