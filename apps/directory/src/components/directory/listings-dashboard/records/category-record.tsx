import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import { FileTextIcon, FolderTreeIcon, SearchIcon, StoreIcon, TagIcon } from "lucide-react"

import { RecordFrame } from "@/components/crm/record-frame"
import { ListingPhotosRow } from "@/components/directory/listing-photos-row"
import { ADDRESS_WHY, PageAddressRow, useAddressPart } from "@/components/directory/listings-dashboard/address-part"
import { parentPicks } from "@/components/directory/listings-dashboard/new-category-dropdown"
import { PropertySearchRow } from "@/components/directory/pick-search-row"
import { RecordRows } from "@/components/directory/record-rows"
import { RowThumbnail } from "@/components/directory/row-thumbnail"
import { PanelCard } from "@/components/shared/panel-card"
import { PropertyRows, PropertySaveRow } from "@/components/shared/property-rows"
import { PropertyTextRow } from "@/components/shared/property-text-row"
import { RecordDetails } from "@/components/shared/record-details"
import { type RecordAction, RecordFooter } from "@/components/shared/record-footer"
import { type RecordWork, useOpenForm } from "@/components/shared/three-panel/record-actions"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { type Category, getCategoryErrorMessage, saveCategory } from "@/lib/api/directory/categories"
import { getListingErrorMessage, loadCategoryListings } from "@/lib/api/directory/listings"
import { CATEGORY_DESCRIPTION_MAX, CATEGORY_NAME_MAX } from "@/lib/directory/field-lengths"
import { plural } from "@/lib/format/plural"
import { useFormAutoSave } from "@/lib/hooks/use-auto-save"
import { useLoad } from "@/lib/hooks/use-load"

const SEARCH_DESCRIPTION_MAX = 300

/** What the actions need to know of a category. */
export type ActionCategory = Pick<Category, "id" | "name" | "slug">

/** One category on the right of the Listings dashboard: its lines, saving by themselves, and the listings filed under it. */
export function CategoryRecord({
  category,
  categories,
  work,
  actionsOf,
  onSaved,
}: {
  category: Category
  categories: Category[]
  work: RecordWork
  /** What can be done to any category, the same from its row. */
  actionsOf: (category: ActionCategory) => RecordAction[]
  onSaved: () => void
}) {
  const [name, setName] = React.useState(category.name)
  const [description, setDescription] = React.useState(category.description)
  const [metaDescription, setMetaDescription] = React.useState(category.metaDescription)
  const [featuredImage, setFeaturedImage] = React.useState(category.featuredImage)
  const [parentId, setParentId] = React.useState(category.parentId)
  const [openRow, setOpenRow] = React.useState<"name" | "page-address" | null>(null)
  const rowState = (row: "name" | "page-address") => ({ open: openRow === row, onOpenChange: (open: boolean) => setOpenRow(open ? row : null) })
  const ready = name.trim().length > 0
  const auto = useFormAutoSave({
    value: { name, description, metaDescription, featuredImage, parentId },
    ready,
    describeError: getCategoryErrorMessage,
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
  useOpenForm(work.openForm, category.id, auto.flush)
  const parentName = categories.find((row) => row.id === parentId)?.name
  const shown = name.trim() || "Untitled category"
  return (
    <RecordFrame
      avatar={featuredImage ? <img src={featuredImage} alt="" className="size-6 rounded-md object-cover" /> : <TagIcon aria-hidden />}
      title={shown}
      line={`${parentName ? `Under ${parentName}` : "Top level"} · ${category.listingCount.toLocaleString("en-US")} ${plural(category.listingCount, "listing", "listings")}`}
      onRename={async (next) => setName(next.slice(0, CATEGORY_NAME_MAX))}
      hideLabel="Hide the category"
      body={
        <>
          <RecordDetails
            storageId="category-details"
            tabs={[
              {
                key: "general",
                name: "General",
                lines: (
                  <PropertyRows>
                    <PropertyTextRow
                      {...rowState("name")}
                      icon={<TagIcon />}
                      label="Name"
                      value={name}
                      shown={ready ? undefined : "Missing"}
                      tone={ready ? "plain" : "wrong"}
                      maxLength={CATEGORY_NAME_MAX}
                      counted
                      onType={setName}
                    />
                    <PropertySearchRow
                      icon={<FolderTreeIcon />}
                      label="Sits under"
                      value={parentName ?? "Nothing"}
                      tone={parentName ? "plain" : "empty"}
                      searchLabel="Search categories"
                      noMatch="No category matches."
                      choices={parentPicks(categories, category)}
                      selected={parentId ?? "top"}
                      onPick={(value) => setParentId(value === "top" ? null : value)}
                    />
                    <PropertySaveRow
                      state={address.saving ? "saving" : auto.state}
                      stopped={
                        !ready
                          ? { words: "Give it a name to save", fix: () => setOpenRow("name") }
                          : address.problem
                            ? { words: ADDRESS_WHY, fix: () => setOpenRow("page-address") }
                            : null
                      }
                    />
                    <ListingPhotosRow
                      name="Photo"
                      main="photo"
                      tip="Shown on the category's card and at the top of its page."
                      featuredImage={featuredImage}
                      gallery={[]}
                      max={0}
                      onFeaturedImage={setFeaturedImage}
                      onGallery={() => undefined}
                    />
                  </PropertyRows>
                ),
              },
              {
                key: "page",
                name: "Page",
                openWhen: openRow === "page-address",
                lines: (
                  <PropertyRows>
                    <PropertyTextRow
                      icon={<FileTextIcon />}
                      label="Description"
                      value={description}
                      tip="Shown at the top of the category's public page. Optional."
                      multiline
                      maxLength={CATEGORY_DESCRIPTION_MAX}
                      counted
                      onType={setDescription}
                    />
                    <PropertyTextRow
                      icon={<SearchIcon />}
                      label="Search description"
                      value={metaDescription}
                      tip="What a search result shows under the category's name. Optional."
                      multiline
                      maxLength={SEARCH_DESCRIPTION_MAX}
                      counted
                      onType={setMetaDescription}
                    />
                    <PageAddressRow
                      {...rowState("page-address")}
                      part={address}
                      title={name}
                      hint="The category page's address part, like coffee-tea. Changing it changes the page's address. Old links forward to the new one."
                    />
                  </PropertyRows>
                ),
              },
            ]}
          />
          <CategoryListingsCard categoryId={category.id} />
        </>
      }
      footer={
        <RecordFooter
          kind="category"
          defaults={["page", "listings"]}
          label="More for this category"
          actions={actionsOf({ id: category.id, name: shown, slug: address.address })}
        />
      }
    />
  )
}

/** How many more a press of Show more reads, and the most the card holds. */
const LISTINGS_STEP = 25
const LISTINGS_MOST = 200

/**
 * Every listing filed under the category, any status, A to Z (Tyler, 24 Nov
 * 2026: "list all the listings linked to that catergory"). Each opens on
 * Listings, narrowed to this category and on the listing's own tab. Past 200,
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
        null
      ) : !data.listings.length ? (
        <p className="text-sm text-muted-foreground">No listing is filed under it yet. A listing's Categories line picks its categories.</p>
      ) : (
        <>
          <RecordRows
            id="category-listings"
            rows={data.listings.map((listing) => ({
              id: listing.id,
              name: listing.title,
              line: listing.categories.length ? listing.categories.join(", ") : "No category",
              lead: <RowThumbnail url={listing.featuredImage} icon={StoreIcon} />,
            }))}
            onOpen={(id) => {
              const { status } = data.listings.find((listing) => listing.id === id)!
              void navigate({
                to: "/admin/listings",
                search: { category: categoryId, ...(status === "published" ? {} : { status }), open: id },
              })
            }}
          />
          {data.listings.length < data.total ? (
            limit < LISTINGS_MOST ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-fit"
                onClick={() => setLimit((was) => Math.min(was + LISTINGS_STEP, LISTINGS_MOST))}
              >
                Show more
              </Button>
            ) : (
              <p className="text-sm text-muted-foreground">
                {(data.total - data.listings.length).toLocaleString()} more. Open its listings to see them all.
              </p>
            )
          ) : null}
        </>
      )}
    </PanelCard>
  )
}
