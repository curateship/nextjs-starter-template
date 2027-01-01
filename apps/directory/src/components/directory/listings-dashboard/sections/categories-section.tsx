import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import { CornerDownRightIcon, PlusIcon, StoreIcon, TagIcon } from "lucide-react"

import { EmptyRecord } from "@/components/crm/record-frame"
import { NewCategoryDropdown } from "@/components/directory/listings-dashboard/new-category-dropdown"
import { type ActionCategory, CategoryRecord } from "@/components/directory/listings-dashboard/records/category-record"
import type { SectionProps } from "@/components/directory/listings-dashboard/section-parts"
import { deleteBulk, oneByOne } from "@/components/directory/record-bulk"
import type { RecordAction } from "@/components/shared/record-footer"
import { LinkCell } from "@/components/shared/table-cells"
import { NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import { deleteAction, duplicateAction, pageAction, useRecordWork } from "@/components/shared/three-panel/record-actions"
import { RecordsList, useRecordsList } from "@/components/shared/three-panel/records-list"
import {
  type Category,
  getCategoryErrorMessage,
  loadCategories,
  loadCategoryDeleteImpact,
  removeCategory,
  saveNewCategory,
} from "@/lib/api/directory/categories"
import { categoryTreeOrder } from "@/lib/directory/category-tree"
import { copyName } from "@/lib/directory/copy-name"
import { CATEGORY_NAME_MAX } from "@/lib/directory/field-lengths"
import { plural } from "@/lib/format/plural"
import { useListSearchNavigate } from "@/lib/nav/list-search"

const NOUN = { one: "category", many: "categories" }

/** Where the categories with no parent and no children sit. */
const ON_THEIR_OWN = "on-their-own"

/** A category in the list: how far under its parent it sits, and the heading it stands under. */
type Row = Category & { depth: number; family: string }

/**
 * The tree as headings: a top-level category with subcategories is a
 * heading that folds its family, itself first and then every category under
 * it, indented (Tyler's polish pick, 18 Nov 2026: "Parent categories become
 * folding headings"). Categories with no parent and no children sit last
 * under one heading of their own. A search answers with a flat list, so a
 * match deep in the tree is never hidden under a fold.
 */
function familiesOf(categories: Category[], words: string) {
  const query = words.trim().toLowerCase()
  if (query) {
    return {
      rows: categories.filter((category) => category.name.toLowerCase().includes(query)).map((category): Row => ({ ...category, depth: 0, family: "" })),
      headings: undefined,
    }
  }
  const parents = new Set(categories.map((category) => category.parentId))
  const headings: { key: string; label: string }[] = []
  const rows: Row[] = []
  const alone: Row[] = []
  let family = ""
  for (const { category, depth } of categoryTreeOrder(categories)) {
    if (depth === 0 && !parents.has(category.id)) {
      alone.push({ ...category, depth, family: ON_THEIR_OWN })
      continue
    }
    if (depth === 0) {
      family = category.id
      headings.push({ key: family, label: category.name })
    }
    rows.push({ ...category, depth, family })
  }
  return {
    rows: [...rows, ...alone],
    headings: alone.length ? [...headings, { key: ON_THEIR_OWN, label: "On their own" }] : headings,
  }
}

/** What goes with these, read when the question opens: subcategories move up, and records lose the tag. */
const whatGoes = (ids: string[]) => async () => {
  const impacts = await Promise.all(ids.map((id) => loadCategoryDeleteImpact(id)))
  const sum = (key: "children" | "listings" | "posts" | "events" | "people" | "trackerPlaces") => impacts.reduce((total, impact) => total + impact[key], 0)
  const line = (count: number, one: string, many: string) => (count ? `${count.toLocaleString("en-US")} ${plural(count, one, many)}` : null)
  return [
    `${plural(ids.length, "It goes", "They go")} for good.`,
    line(sum("children"), "subcategory moves up a level.", "subcategories move up a level."),
    line(sum("listings"), "listing loses the tag. The listing itself stays.", "listings lose the tag. The listings themselves stay."),
    line(sum("posts"), "post loses the tag too.", "posts lose the tag too."),
    line(sum("events"), "event loses the tag too.", "events lose the tag too."),
    line(sum("people"), "person who serves it loses the area too.", "people who serve it lose the area too."),
    line(sum("trackerPlaces"), "City tracker place loses the tag too.", "City tracker places lose the tag too."),
  ]
    .filter(Boolean)
    .join(" ")
}
const remove = (ids: string[]) => oneByOne(ids, removeCategory)

/**
 * The Categories row: the site's category tree in folding families, each
 * category with its listings counted. Clicking a count opens Listings
 * narrowed to that category (Tyler's polish pick: "Pressing a category's
 * listing count opens Listings narrowed to that category"). The order is the
 * tree's, so the columns do not sort. The open one is
 * `records/category-record.tsx`.
 */
export function CategoriesSection({ data, search, frame, onChanged }: SectionProps<Category[]>) {
  const navigate = useNavigate()
  const setListSearch = useListSearchNavigate()
  const q = search.q ?? ""
  const { rows, headings } = React.useMemo(() => familiesOf(data, q), [data, q])
  const [newUnder, setNewUnder] = React.useState<{ open: boolean; parentId: string | null }>({ open: false, parentId: null })
  const openId = search.open
  const openCategory = data.find((category) => category.id === openId) ?? null
  const work = useRecordWork({ describeError: getCategoryErrorMessage, refresh: onChanged })
  const list = useRecordsList({ noun: NOUN, rows, openId, filterKey: q, listKey: q, work, describeError: getCategoryErrorMessage })
  const { ticked } = list

  const openListings = (id: string) => void navigate({ to: "/admin/listings", search: { category: id } })

  /** A copy beside it: the same words and parent, a free address. It opens on the right. */
  const duplicate = (id: string) =>
    void work.run(async () => {
      // What is being typed in the open one is saved first, so the copy has it.
      const category = (await work.many([id], loadCategories)).find((each) => each.id === id)
      if (!category) throw new Error("That category no longer exists.")
      const copy = await saveNewCategory({
        name: copyName(category.name, CATEGORY_NAME_MAX),
        description: category.description,
        metaDescription: category.metaDescription,
        featuredImage: category.featuredImage,
        parentId: category.parentId,
      })
      await onChanged()
      setListSearch({ open: copy.id })
    })

  const actionsOf = ({ id, name, slug }: ActionCategory): RecordAction[] => [
    pageAction({ word: "category", path: `/directory/category/${slug}`, published: true }),
    { tick: "listings", label: "Open its listings", short: "Listings", icon: StoreIcon, act: () => openListings(id) },
    { tick: "under", label: "New category under it", icon: PlusIcon, act: () => setNewUnder({ open: true, parentId: id }) },
    duplicateAction(() => duplicate(id)),
    deleteAction({
      title: `Delete ${name}?`,
      description: whatGoes([id]),
      describeError: getCategoryErrorMessage,
      work: () => list.deleteMany(() => remove([id])),
    }),
  ]

  const middle = (
    <RecordsList<Row, "name">
      name="categories"
      list={list}
      rows={rows}
      heading={{ icon: TagIcon, label: "Categories" }}
      search={{ value: q, label: "Search categories" }}
      primary={
        <NewCategoryDropdown
          categories={data}
          state={newUnder}
          onStateChange={setNewUnder}
          onCreated={async (made) => {
            await onChanged()
            setListSearch({ open: made.id })
          }}
        />
      }
      main={{
        key: "name",
        label: "Category",
        sortable: false,
        cell: ({ name, depth }) => ({
          name,
          lead: depth ? (
            <CornerDownRightIcon aria-hidden className="size-3.5 shrink-0 text-muted-foreground" style={{ marginLeft: `${depth * 1.25}rem` }} />
          ) : null,
        }),
      }}
      columns={[
        {
          key: "listings",
          label: "Listings in it",
          sortable: false,
          cellClassName: "tabular-nums",
          cell: (category) => (
            <LinkCell
              to="/admin/listings"
              search={{ category: category.id }}
              aria-label={`Open the ${category.listingCount} listings in ${category.name}`}
            >
              {category.listingCount.toLocaleString("en-US")}
            </LinkCell>
          ),
        },
        {
          key: "slug",
          label: "Address",
          sortable: false,
          className: "hidden md:hidden @2xl:table-cell",
          cell: (category) => <span className="block max-w-48 truncate">{category.slug}</span>,
        },
      ]}
      sort="name"
      direction="asc"
      onSort={() => undefined}
      groups={headings?.map((heading) => ({ ...heading, has: (row: Row) => row.family === heading.key }))}
      actions={actionsOf}
      bulk={{ actions: [deleteBulk(list, whatGoes(ticked), () => remove(ticked))] }}
      empty={
        q.trim() ? (
          <NoMatches words={q} noun="categories" onClear={() => setListSearch({ q: undefined })} />
        ) : (
          "No categories yet. Make the first one with New category."
        )
      }
    />
  )

  return frame({
    ids: list.ids,
    showMiddleFor: q,
    showRightFor: list.showRightFor,
    middle,
    right: {
      label: "Category",
      showLabel: "Show the category",
      content: openCategory ? (
        <CategoryRecord
          key={`${openCategory.id}-${work.version}`}
          category={openCategory}
          categories={data}
          work={work}
          actionsOf={actionsOf}
          onSaved={() => void onChanged()}
        />
      ) : (
        <EmptyRecord
          title="Category"
          icon={<TagIcon aria-hidden />}
          line={q.trim() ? NO_MATCH_LINE : "Make a category with New category to see it here."}
          hideLabel="Hide the category"
        />
      ),
    },
  })
}
