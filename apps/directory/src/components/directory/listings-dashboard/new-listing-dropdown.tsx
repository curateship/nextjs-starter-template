import { useNavigate, useRouter } from "@tanstack/react-router"

import { NewRecord, NewText } from "@/components/shared/three-panel/new-record"
import { getListingErrorMessage, saveNewListing } from "@/lib/api/directory/listings"
import { LISTING_SLUG_MAX, LISTING_TITLE_MAX } from "@/lib/directory/field-lengths"
import { slugFromTitle } from "@/lib/directory/slugs"

/** `slug` is null until the address part is typed in directly. Until then it writes itself from the name. */
const EMPTY = { title: "", slug: null as string | null }

/** New listing: a name and an address part. It is a draft, and opens on the right for the rest. */
export function NewListingDropdown({ left }: { left?: boolean }) {
  const router = useRouter()
  const navigate = useNavigate()
  return (
    <NewRecord
      noun="listing"
      left={left}
      empty={EMPTY}
      missing={({ title }) => ({ title: title.trim() ? undefined : "Give the listing a name." })}
      describeError={getListingErrorMessage}
      create={({ title, slug }) => saveNewListing({ title: title.trim(), slug: slug?.trim() || undefined })}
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
        </>
      )}
    </NewRecord>
  )
}
