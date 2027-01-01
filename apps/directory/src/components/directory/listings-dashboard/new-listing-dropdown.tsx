import { useNavigate, useRouter } from "@tanstack/react-router"

import { NewCategory } from "@/components/directory/categories-cell"
import { NewType } from "@/components/directory/type-choices"
import { NewRecord, NewText } from "@/components/shared/three-panel/new-record"
import type { Category } from "@/lib/api/directory/categories"
import { getListingErrorMessage, saveNewListing } from "@/lib/api/directory/listings"
import { LISTING_SLUG_MAX, LISTING_TITLE_MAX } from "@/lib/directory/field-lengths"
import type { ListingType } from "@/lib/directory/listing-types"
import { slugFromTitle } from "@/lib/directory/slugs"

/** `slug` is null until the address part is typed in directly. Until then it writes itself from the name. */
const EMPTY = { title: "", slug: null as string | null, kindId: "", categoryId: "" }

/** New listing: a name and an address part. It is a draft, and opens on the right for the rest. */
export function NewListingDropdown({
  left,
  types = [],
  categories = [],
  filtered,
}: {
  left?: boolean
  types?: ListingType[]
  categories?: Category[]
  /** What the list is filtered to. */
  filtered?: { type?: string; category?: string }
}) {
  const router = useRouter()
  const navigate = useNavigate()
  return (
    <NewRecord
      noun="listing"
      left={left}
      empty={EMPTY}
      missing={({ title }) => ({ title: title.trim() ? undefined : "Give the listing a name." })}
      describeError={getListingErrorMessage}
      onOpen={({ set }) => set({ kindId: filtered?.type ?? "", categoryId: filtered?.category ?? "" })}
      create={({ title, slug, kindId, categoryId }) =>
        saveNewListing({ title: title.trim(), slug: slug?.trim() || undefined, typeId: kindId || null, categoryId: categoryId || null })
      }
      onCreated={async (made) => {
        await router.invalidate()
        await navigate({ to: "/admin/listings", search: { open: made.id } })
      }}
    >
      {(form) => (
        <>
          <NewText form={form} name="title" label="Name" max={LISTING_TITLE_MAX} example="Joe's Diner" autoFocus />
          <NewText
            form={{ ...form, values: { ...form.values, slug: form.values.slug ?? slugFromTitle(form.values.title) } }}
            name="slug"
            label="Address part"
            hint="The public page's address part, like joes-diner. It starts as a draft, so nothing is public yet."
            max={LISTING_SLUG_MAX}
            example="joes-diner"
          />
          <NewType form={form} kinds={types} filtered={filtered?.type} />
          <NewCategory form={form} categories={categories} filtered={filtered?.category} />
        </>
      )}
    </NewRecord>
  )
}
