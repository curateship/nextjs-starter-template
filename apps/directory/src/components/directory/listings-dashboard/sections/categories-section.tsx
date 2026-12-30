import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import { CopyIcon, CornerDownRightIcon, FolderTreeIcon, PlusIcon, StoreIcon, Trash2Icon } from "lucide-react"

import { CrmListHeader, CrmRowMenu } from "@/components/crm/crm-row"
import { CrmGroupRow, CrmTable, CrmTableRow } from "@/components/crm/crm-table"
import { EmptyRecord, RecordFrame } from "@/components/crm/record-frame"
import { DetailNote } from "@/components/directory/listings-dashboard/detail-rows"
import { ListingThumbnail } from "@/components/directory/listings-dashboard/listing-thumbnail"
import { PickSearchRow, RowText } from "@/components/directory/pick-search-row"
import { ADDRESS_WHY, AddressPartRow, useAddressPart } from "@/components/directory/listings-dashboard/address-part"
import {
  AutoSaveWords,
  NoMatches,
  PickGroup,
  RecordMenu,
  useAutoSave,
  useOpenInMenu,
  useOpenFirstRow,
  type SectionProps,
} from "@/components/directory/listings-dashboard/section-parts"
import { BoxProblem } from "@/components/shared/box-problem"
import { CharacterCount } from "@/components/shared/character-count"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { ImageUpload } from "@/components/shared/image-upload"
import { SelectedMenu, SelectedMenuRow } from "@/components/shared/mass-select"
import { NewRecordDropdown } from "@/components/shared/new-record-dropdown"
import { PickRow } from "@/components/shared/notes/pick-rows"
import { PanelCard } from "@/components/shared/panel-card"
import { RecordPreviewLink } from "@/components/shared/record-preview-link"
import { MiddleHeading, PanelReopenButton } from "@/components/shared/three-panels"
import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { ErrorRow } from "@/components/ui/error-row"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { LoadingRow } from "@/components/ui/loading-row"
import { TableCell } from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
import {
  getCategoryErrorMessage,
  loadCategoryDeleteImpact,
  removeCategory,
  saveCategory,
  saveNewCategory,
  type Category,
} from "@/lib/api/directory/categories"
import { getListingErrorMessage, loadCategoryListings } from "@/lib/api/directory/listings"
import { categoryTreeOrder } from "@/lib/directory/category-tree"
import { CATEGORY_DESCRIPTION_MAX, CATEGORY_NAME_MAX } from "@/lib/directory/field-lengths"
import { plural } from "@/lib/format/plural"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useClearSelectionOnListChange } from "@/lib/hooks/use-clear-selection"
import { useLoad } from "@/lib/hooks/use-load"
import { useSelection } from "@/lib/hooks/use-selection"
import { useLastValue } from "@/lib/hooks/use-last-value"
import { useNeededBoxes } from "@/lib/hooks/use-needed-boxes"
import { useListSearchNavigate, useOpenRecord } from "@/lib/nav/list-search"

/** Where the categories with no parent and no children sit. */
const ON_THEIR_OWN = "on-their-own"

type Family = { key: string; label: string; rows: { category: Category; depth: number }[] }

/**
 * The tree as headings: a top-level category with subcategories is a
 * heading that folds its family, itself first and then every category under
 * it, indented (Tyler's polish pick, 18 Nov 2026: "Parent categories become
 * folding headings"). Categories with no parent and no children sit last
 * under one heading of their own. A search answers with a flat list, so a
 * match deep in the tree is never hidden under a fold.
 */
function familiesOf(categories: Category[], words: string): Family[] {
  const query = words.trim().toLowerCase()
  if (query) {
    const found = categories
      .filter((category) => category.name.toLowerCase().includes(query))
      .map((category) => ({ category, depth: 0 }))
    return found.length ? [{ key: "found", label: "", rows: found }] : []
  }
  const ordered = categoryTreeOrder(categories)
  const families: Family[] = []
  const alone: Family = { key: ON_THEIR_OWN, label: "On their own", rows: [] }
  let current: Family | null = null
  for (const row of ordered) {
    if (row.depth === 0) {
      const hasChildren = categories.some((other) => other.parentId === row.category.id)
      if (hasChildren) {
        current = { key: row.category.id, label: row.category.name, rows: [row] }
        families.push(current)
      } else {
        current = null
        alone.rows.push(row)
      }
    } else if (current) {
      current.rows.push(row)
    }
  }
  return alone.rows.length ? [...families, alone] : families
}

/**
 * The Categories row: the site's category tree in folding families, each
 * row with its listings counted. Pressing a count opens Listings narrowed to
 * that category (Tyler's polish pick: "Pressing a category's listing count
 * opens Listings narrowed to that category"). It was the Categories page,
 * whose rows opened a window and had a "+" for a child.
 *
 * - **Header:** "N selected" (Delete), search, Select, New category.
 * - **Rows:** the cog and the bin; right-click holds Mass select, New
 *   category under it, Duplicate and Delete.
 * - **Right:** the open category, which saves itself. Its ⋮ holds where it
 *   sits in the tree.
 */
export function CategoriesSection({ data, search, frame, onChanged }: SectionProps<Category[]>) {
  const navigate = useNavigate()
  const setListSearch = useListSearchNavigate()
  const setOpen = useOpenRecord()
  const q = search.q ?? ""
  const families = React.useMemo(() => familiesOf(data, q), [data, q])
  const [folded, setFolded] = React.useState<Set<string>>(() => new Set())
  const [massSelect, setMassSelect] = React.useState(false)
  const selection = useSelection()
  const [rightClick, setRightClick] = React.useState<{ id: string; x: number; y: number } | null>(null)
  const [newUnder, setNewUnder] = React.useState<{ open: boolean; parentId: string | null }>({ open: false, parentId: null })
  const [confirm, setConfirm] = React.useState<
    { categories: Category[]; children: number; listings: number; posts: number; events: number; people: number; trackerPlaces: number } | null
  >(null)
  // Held through the window's closing fade, so its words stay.
  const lastConfirm = useLastValue(confirm)
  const [run, busy] = useAsyncAction(getCategoryErrorMessage)
  const [pressedId, setPressedId] = React.useState<string>()

  useClearSelectionOnListChange(selection.setSelected, q)
  const shown = families.flatMap((family) => (folded.has(family.key) ? [] : family.rows))
  const ids = shown.map((row) => row.category.id)
  const openId = search.open
  useOpenFirstRow(ids, openId)
  const openCategory = data.find((category) => category.id === openId) ?? null

  const openListings = (category: Category) =>
    void navigate({ to: "/admin/listings", search: { category: category.id } })

  const askToDelete = (list: Category[]) =>
    void run(async () => {
      // One category's words name what it takes; several add up each one's.
      const impacts = await Promise.all(list.map((category) => loadCategoryDeleteImpact(category.id)))
      setConfirm({
        categories: list,
        children: impacts.reduce((sum, impact) => sum + impact.children, 0),
        listings: impacts.reduce((sum, impact) => sum + impact.listings, 0),
        posts: impacts.reduce((sum, impact) => sum + impact.posts, 0),
        events: impacts.reduce((sum, impact) => sum + impact.events, 0),
        people: impacts.reduce((sum, impact) => sum + impact.people, 0),
        trackerPlaces: impacts.reduce((sum, impact) => sum + impact.trackerPlaces, 0),
      })
    })

  /** A copy beside it: the same words and parent, a free address. It opens on the right. */
  const duplicate = (category: Category) =>
    void run(async () => {
      const copy = await saveNewCategory({
        name: `${category.name} copy`,
        description: category.description,
        metaDescription: category.metaDescription,
        featuredImage: category.featuredImage,
        parentId: category.parentId,
      })
      await onChanged()
      setOpen(copy.id)
    })

  const toggleMassSelect = (tickId?: string) => {
    if (massSelect) {
      selection.clear()
      setMassSelect(false)
      return
    }
    setMassSelect(true)
    if (tickId) selection.setSelected(new Set([tickId]))
  }
  const ticked = data.filter((category) => selection.selected.has(category.id))
  const rightClicked = rightClick ? data.find((category) => category.id === rightClick.id) : undefined

  const middle = (
    <div className="@container flex h-full min-h-0 flex-col overflow-hidden bg-card">
      <CrmListHeader
        tabs={<MiddleHeading icon={FolderTreeIcon} label="Categories" />}
        end={<PanelReopenButton side="right" label="Show the category" />}
        selected={
          massSelect && ticked.length ? (
            <SelectedMenu
              count={ticked.length}
              busy={busy}
              onClear={selection.clear}
              pages={{}}
              main={(menu) => (
                <SelectedMenuRow
                  className="text-destructive"
                  onClick={() => {
                    menu.close()
                    askToDelete(ticked)
                  }}
                >
                  <Trash2Icon className="size-4" />
                  Delete
                </SelectedMenuRow>
              )}
            />
          ) : null
        }
        menuLabel="More for categories"
        search={{
          name: "category-search",
          label: "Search categories",
          placeholder: "Search categories",
          value: q,
          onChange: (text) => setListSearch({ q: text.trim() ? text : undefined }),
        }}
        massSelect={{ on: massSelect, onToggle: () => toggleMassSelect() }}
        primary={
          <NewCategoryDropdown
            categories={data}
            state={newUnder}
            onStateChange={setNewUnder}
            onCreated={async (made) => {
              await onChanged()
              setOpen(made.id)
            }}
          />
        }
      />
      <CrmTable<"name">
        columns={[
          { key: "name", label: "Category", column: "main", className: "min-w-40", sortable: false },
          { key: "listings", label: "Listings in it", column: "meta", sortable: false },
          { key: "slug", label: "Address", column: "meta", className: "hidden md:hidden @2xl:table-cell", sortable: false },
        ]}
        sort="name"
        direction="asc"
        onSort={() => undefined}
        select={
          massSelect
            ? {
                noun: "categories",
                disabled: ids.length === 0,
                checked: selection.selectAllState(ids),
                onToggle: () => selection.toggleVisible(ids),
              }
            : null
        }
        empty={
          families.length > 0 ? null : q.trim() ? (
            <NoMatches words={q} noun="categories" onClear={() => setListSearch({ q: undefined })} />
          ) : (
            "No categories yet. Make the first one with New category."
          )
        }
      >
        {families.map((family) => (
          <React.Fragment key={family.key}>
            {family.label ? (
              <CrmGroupRow
                label={family.label}
                count={family.rows.length}
                folded={folded.has(family.key)}
                onToggle={() =>
                  setFolded((current) => {
                    const next = new Set(current)
                    if (next.has(family.key)) next.delete(family.key)
                    else next.add(family.key)
                    return next
                  })
                }
              />
            ) : null}
            {folded.has(family.key)
              ? null
              : family.rows.map(({ category, depth }) => (
                  <CrmTableRow
                    key={category.id}
                    open={category.id === openId}
                    label={category.name}
                    tick={{
                      shown: massSelect,
                      ticked: selection.selected.has(category.id),
                      onToggle: () => selection.toggle(category.id),
                    }}
                    onOpen={() => {
                      setPressedId(category.id)
                      setOpen(category.id)
                    }}
                    onDelete={() => askToDelete([category])}
                    onRightClick={(x, y) => setRightClick({ id: category.id, x, y })}
                  >
                    <TableCell column="main" className="min-w-40">
                      <span className="flex min-w-0 items-center gap-2" style={depth ? { paddingLeft: `${depth * 1.25}rem` } : undefined}>
                        {depth ? <CornerDownRightIcon aria-hidden className="size-3.5 shrink-0 text-muted-foreground" /> : null}
                        <span data-row-name="" className="line-clamp-1 min-w-0 break-all font-medium">
                          {category.name}
                        </span>
                      </span>
                    </TableCell>
                    <TableCell column="meta">
                      <Button
                        type="button"
                        variant="link"
                        size="sm"
                        className="h-auto px-0 tabular-nums text-muted-foreground"
                        aria-label={`Open the ${category.listingCount} listings in ${category.name}`}
                        onClick={(event) => {
                          event.stopPropagation()
                          openListings(category)
                        }}
                      >
                        {category.listingCount.toLocaleString()}
                      </Button>
                    </TableCell>
                    <TableCell column="mutedMeta" className="hidden md:hidden @2xl:table-cell">
                      <span className="block max-w-48 truncate">{category.slug}</span>
                    </TableCell>
                  </CrmTableRow>
                ))}
          </React.Fragment>
        ))}
      </CrmTable>
      {rightClick && rightClicked ? (
        <CrmRowMenu
          key={`${rightClick.id}-${rightClick.x}-${rightClick.y}`}
          at={rightClick}
          massSelect={{ on: massSelect, onToggle: () => toggleMassSelect(!massSelect ? rightClick.id : undefined) }}
          items={[
            {
              label: "New category under it",
              icon: <PlusIcon className="size-4" />,
              onSelect: () => setNewUnder({ open: true, parentId: rightClicked.id }),
            },
            { label: "Duplicate", icon: <CopyIcon className="size-4" />, onSelect: () => duplicate(rightClicked) },
            { label: "Delete", icon: <Trash2Icon className="size-4" />, destructive: true, onSelect: () => askToDelete([rightClicked]) },
          ]}
          onClose={() => setRightClick(null)}
        />
      ) : null}
    </div>
  )

  return frame({
    ids,
    showMiddleFor: q,
    showRightFor: pressedId && pressedId === openId ? pressedId : undefined,
    middle,
    right: {
      label: "Category",
      showLabel: "Show the category",
      content: openCategory ? (
        <CategoryRecord
          key={openCategory.id}
          category={openCategory}
          categories={data}
          busy={busy}
          onSaved={() => void onChanged()}
          onOpenListings={() => openListings(openCategory)}
          onNewUnder={() => setNewUnder({ open: true, parentId: openCategory.id })}
          onDuplicate={() => duplicate(openCategory)}
          onDelete={() => askToDelete([openCategory])}
        />
      ) : (
        <EmptyRecord
          title="Category"
          icon={<FolderTreeIcon aria-hidden />}
          line={data.length ? "Click a category to see it here." : "Make a category with New category to see it here."}
          hideLabel="Hide the category"
        />
      ),
    },
    windows: (
      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(open) => {
          if (!open) setConfirm(null)
        }}
        title={lastConfirm && lastConfirm.categories.length > 1 ? `Delete ${lastConfirm.categories.length} categories?` : "Delete this category?"}
        description={
          lastConfirm
            ? [
                lastConfirm.categories.length === 1
                  ? `${lastConfirm.categories[0]!.name} goes for good.`
                  : `${lastConfirm.categories.length} categories go for good.`,
                lastConfirm.children
                  ? `${lastConfirm.children} ${plural(lastConfirm.children, "subcategory moves", "subcategories move")} up a level.`
                  : null,
                lastConfirm.listings
                  ? `${lastConfirm.listings} ${plural(lastConfirm.listings, "listing loses", "listings lose")} the tag. The listings themselves stay.`
                  : null,
                lastConfirm.posts ? `${lastConfirm.posts} ${plural(lastConfirm.posts, "post loses", "posts lose")} the tag too.` : null,
                lastConfirm.events ? `${lastConfirm.events} ${plural(lastConfirm.events, "event loses", "events lose")} the tag too.` : null,
                lastConfirm.people ? `${lastConfirm.people} ${plural(lastConfirm.people, "person who serves it loses", "people who serve it lose")} the area too.` : null,
                lastConfirm.trackerPlaces
                  ? `${lastConfirm.trackerPlaces} City tracker ${plural(lastConfirm.trackerPlaces, "place loses", "places lose")} the tag too.`
                  : null,
              ]
                .filter(Boolean)
                .join(" ")
            : null
        }
        confirmLabel={lastConfirm && lastConfirm.categories.length > 1 ? `Delete ${lastConfirm.categories.length} categories` : "Delete category"}
        destructive
        loading={busy}
        onConfirm={() =>
          void run(async () => {
            if (!confirm) return
            // One that fails does not stop the rest, and stays ticked
            // (`workspace/docs/changing-many-records.md`).
            const asked = confirm.categories
            const kept: typeof asked = []
            let reason: unknown
            for (const category of asked) {
              try {
                await removeCategory(category.id)
              } catch (error) {
                kept.push(category)
                reason ??= error
              }
            }
            selection.setSelected(new Set(kept.map((each) => each.id)))
            setConfirm(null)
            await onChanged()
            if (kept.length === asked.length) throw reason
            if (kept.length) {
              throw new Error(
                `${asked.length - kept.length} of ${asked.length} deleted. ${kept.map((each) => each.name).join(", ")} could not be, and ${kept.length === 1 ? "stays" : "stay"} ticked.`
              )
            }
          })
        }
      />
    ),
  })
}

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
function parentPicks(categories: Category[], category: Category | null) {
  return [
    { value: "top", label: "Nothing, it is top level" },
    ...parentChoicesFor(categories, category).map(({ category: row, depth }) => ({ value: row.id, label: row.name, depth })),
  ]
}

/** New category: a name and where it sits, as a dropdown under its button. Right-click's "New category under it" opens it with the parent picked. */
function NewCategoryDropdown({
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
  const [name, setName] = React.useState("")
  const [run, saving] = useAsyncAction(getCategoryErrorMessage)
  const needed = useNeededBoxes({ "new-category-name": name.trim() ? undefined : "Give the category a name." })
  const parentName = categories.find((each) => each.id === state.parentId)?.name
  return (
    <NewRecordDropdown
      label="New category"
      open={state.open}
      onOpenChange={(open) => {
        needed.startAgain()
        onStateChange({ open, parentId: open ? state.parentId : null })
      }}
      submitLabel="Create category"
      busy={saving}
      onSubmit={() => {
        if (needed.refused()) return
        void run(async () => {
          const made = await saveNewCategory({ name: name.trim(), parentId: state.parentId })
          setName("")
          needed.startAgain()
          onStateChange({ open: false, parentId: null })
          await onCreated(made)
        })
      }}
      trigger={
        <DashboardToolbarButton type="button" aria-label="New category">
          <PlusIcon className="size-4" />
          <span className="@max-3xl:sr-only">New category</span>
        </DashboardToolbarButton>
      }
    >
      <div className="grid gap-2">
        <div className="flex items-center justify-between gap-2">
          <FieldLabel htmlFor="new-category-name">Name</FieldLabel>
          <CharacterCount value={name} max={CATEGORY_NAME_MAX} />
        </div>
        <Input
          id="new-category-name"
          autoFocus
          value={name}
          maxLength={CATEGORY_NAME_MAX}
          disabled={saving}
          {...needed.mark("new-category-name")}
          onChange={(event) => setName(event.target.value)}
        />
        <BoxProblem id="new-category-name" words={needed.words("new-category-name")} />
      </div>
      {/* The row an existing category has under its ⋮, in a frame, because here it stands among boxes. */}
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
    </NewRecordDropdown>
  )
}

/**
 * One category on the right. Its words, photo and place in the tree are rows
 * in the ⋮ (Tyler, 24 Nov 2026: "for categories. move this into the 3 dot
 * dropdown"), and they save by themselves. The panel lists the listings
 * filed under it ("Add a new block there to list all the listings linked to
 * that catergory").
 */
function CategoryRecord({
  category,
  categories,
  busy,
  onSaved,
  onOpenListings,
  onNewUnder,
  onDuplicate,
  onDelete,
}: {
  category: Category
  categories: Category[]
  busy: boolean
  onSaved: () => void
  onOpenListings: () => void
  onNewUnder: () => void
  onDuplicate: () => void
  onDelete: () => void
}) {
  const [name, setName] = React.useState(category.name)
  const [description, setDescription] = React.useState(category.description)
  const [metaDescription, setMetaDescription] = React.useState(category.metaDescription)
  const [featuredImage, setFeaturedImage] = React.useState(category.featuredImage)
  const [parentId, setParentId] = React.useState(category.parentId)
  const ready = name.trim().length > 0
  const auto = useAutoSave({
    value: { name, description, metaDescription, featuredImage, parentId },
    ready,
    message: getCategoryErrorMessage,
    save: async (next) => {
      await saveCategory({ id: category.id, ...next })
      onSaved()
    },
  })
  const address = useAddressPart({
    id: "category-slug",
    saved: category.slug,
    save: async (slug) => {
      const saved = await saveCategory({ id: category.id, slug })
      onSaved()
      return saved.slug
    },
    message: getCategoryErrorMessage,
  })
  const { menu, openBox } = useOpenInMenu()
  const parentName = categories.find((row) => row.id === parentId)?.name
  return (
    <RecordFrame
      avatar={
        featuredImage ? <img src={featuredImage} alt="" className="size-6 rounded-md object-cover" /> : <FolderTreeIcon aria-hidden />
      }
      title={name.trim() || "Untitled category"}
      line={parentName ? `Under ${parentName}` : "Top level"}
      hideLabel="Hide the category"
      actions={
        <>
          <RecordPreviewLink word="category" path={`/directory/category/${address.address}`} published />
          <RecordMenu
            label="Category menu"
            menu={menu}
            groups={
              <PickGroup title="The category">
                <div id="category-name-row">
                  <PickRow label="Name" value={name.trim() ? <RowText>{name.trim()}</RowText> : "None"} empty={!ready}>
                    <div className="grid gap-2">
                      <div className="flex items-center justify-between gap-2">
                        <FieldLabel htmlFor="category-name">Name</FieldLabel>
                        <CharacterCount value={name} max={CATEGORY_NAME_MAX} />
                      </div>
                      <Input
                        id="category-name"
                        value={name}
                        maxLength={CATEGORY_NAME_MAX}
                        aria-invalid={!ready}
                        onChange={(event) => setName(event.target.value)}
                      />
                    </div>
                  </PickRow>
                </div>
                <AddressPartRow
                  part={address}
                  title={name}
                  hint="The category page's address part, like coffee-tea. Changing it changes the page's address. Old links forward to the new one."
                />
                <PickRow
                  label="Page description"
                  value={description.trim() ? <RowText>{description.trim()}</RowText> : "None"}
                  empty={!description.trim()}
                >
                  <div className="grid gap-2">
                    <div className="flex items-center justify-between gap-2">
                      <FieldLabel htmlFor="category-description" hint="Shown at the top of the category's public page. Optional.">
                        Page description
                      </FieldLabel>
                      <CharacterCount value={description} max={CATEGORY_DESCRIPTION_MAX} />
                    </div>
                    <Textarea
                      id="category-description"
                      rows={4}
                      maxLength={CATEGORY_DESCRIPTION_MAX}
                      value={description}
                      className="resize-none"
                      onChange={(event) => setDescription(event.target.value)}
                    />
                  </div>
                </PickRow>
                <PickRow
                  label="Search description"
                  value={metaDescription.trim() ? <RowText>{metaDescription.trim()}</RowText> : "None"}
                  empty={!metaDescription.trim()}
                >
                  <div className="grid gap-2">
                    <div className="flex items-center justify-between gap-2">
                      <FieldLabel htmlFor="category-meta" hint="What a search result shows under the category title. Optional.">
                        Search description
                      </FieldLabel>
                      <CharacterCount value={metaDescription} max={300} />
                    </div>
                    <Textarea
                      id="category-meta"
                      rows={4}
                      maxLength={300}
                      value={metaDescription}
                      className="resize-none"
                      onChange={(event) => setMetaDescription(event.target.value)}
                    />
                  </div>
                </PickRow>
                <PickRow
                  label="Photo"
                  value={featuredImage ? <img src={featuredImage} alt="" className="size-6 rounded-md object-cover" /> : "None"}
                  empty={!featuredImage}
                >
                  <ImageUpload
                    label="Photo"
                    hint="Shown on the category's card and at the top of its page."
                    value={featuredImage}
                    aspect="square"
                    fit="cover"
                    className="max-w-24"
                    onChange={(url) => setFeaturedImage(url)}
                  />
                </PickRow>
                <PickSearchRow
                  label="Sits under"
                  value={parentName ?? "Nothing"}
                  empty={!parentName}
                  searchLabel="Search categories"
                  noMatch="No category matches."
                  choices={parentPicks(categories, category)}
                  selected={parentId ?? "top"}
                  onPick={(value) => setParentId(value === "top" ? null : value)}
                />
              </PickGroup>
            }
            actions={[
              { label: "New category under it", icon: <PlusIcon className="size-4" />, onSelect: onNewUnder },
              { label: "Duplicate", icon: <CopyIcon className="size-4" />, onSelect: onDuplicate, disabled: busy },
              { label: "Delete category", icon: <Trash2Icon className="size-4" />, destructive: true, onSelect: onDelete, disabled: busy },
            ]}
          />
        </>
      }
      body={<CategoryListingsCard key={category.id} categoryId={category.id} />}
      state={
        <>
          <AutoSaveWords
            state={address.saving ? "saving" : auto.state}
            ready={ready && !address.problem}
            why={ready ? ADDRESS_WHY : "Give it a name to save"}
            onFix={() => {
              const box = ready ? address.id : "category-name"
              openBox({ row: `${box}-row`, box })
            }}
          />
          <span className="text-muted-foreground">
            {category.listingCount.toLocaleString()} {plural(category.listingCount, "listing", "listings")}
          </span>
        </>
      }
      footer={
        <Button type="button" variant="outline" onClick={onOpenListings}>
          <StoreIcon />
          Open its listings
        </Button>
      }
    />
  )
}

/** How many more a press of Show more reads, and the most the card holds. */
const LISTINGS_STEP = 25
const LISTINGS_MOST = 200

/**
 * Every listing filed under the category, any status, A to Z, each drawn as
 * the Listings table draws its row (Tyler, 24 Nov 2026: "the listing should
 * look exactly like this"). Each opens on
 * the Listings row, filtered to this category and on the listing's own tab.
 * The first 25 show, Show more reads 25 more, and past 200 the footer's
 * Open its listings is the way to the rest.
 */
function CategoryListingsCard({ categoryId }: { categoryId: string }) {
  const navigate = useNavigate()
  const [limit, setLimit] = React.useState(LISTINGS_STEP)
  const read = useLoad(() => loadCategoryListings({ categoryId, limit }), getListingErrorMessage, {
    keys: [categoryId, limit],
  })
  const data = read.data
  return (
    <PanelCard storageId="category-listings" icon={<StoreIcon />} title="Listings" meta={data?.total.toLocaleString()}>
      {read.error ? (
        <ErrorRow message={read.error} onRetry={read.retry} />
      ) : !data ? (
        <LoadingRow label="Reading its listings…" />
      ) : !data.listings.length ? (
        <DetailNote>No listing is filed under it yet. A listing's Categories line picks its categories.</DetailNote>
      ) : (
        <div className="grid gap-2">
          <div className="-mx-1.5 grid">
            {data.listings.map((listing) => (
              <button
                key={listing.id}
                type="button"
                className="group flex w-full min-w-0 items-center gap-2 rounded-md px-1.5 py-1 text-left text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                onClick={() =>
                  void navigate({
                    to: "/admin/listings",
                    search: {
                      category: categoryId,
                      ...(listing.status === "published" ? {} : { status: listing.status }),
                      open: listing.id,
                    },
                  })
                }
              >
                {/* The Listings table's own row: its photo, the name grey and
                    black while pointed at, and its categories under it. */}
                <ListingThumbnail url={listing.featuredImage} />
                <span className="grid min-w-0 leading-tight">
                  <span className="line-clamp-1 min-w-0 break-all font-medium text-muted-foreground transition-colors group-hover:text-foreground">
                    {listing.title}
                  </span>
                  <span className="line-clamp-1 min-w-0 break-all text-xs text-muted-foreground">
                    {listing.categories.length ? listing.categories.join(", ") : `/${listing.slug}`}
                  </span>
                </span>
              </button>
            ))}
          </div>
          {data.listings.length < data.total ? (
            limit < LISTINGS_MOST ? (
              <Button
                type="button"
                variant="outline"
                className="w-fit"
                onClick={() => setLimit((was) => Math.min(was + LISTINGS_STEP, LISTINGS_MOST))}
              >
                Show more
              </Button>
            ) : (
              <DetailNote>
                {(data.total - data.listings.length).toLocaleString()} more. Open its listings to see them all.
              </DetailNote>
            )
          ) : null}
        </div>
      )}
    </PanelCard>
  )
}
