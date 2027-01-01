import * as React from "react"
import { useNavigate, useRouter } from "@tanstack/react-router"

import { TypedPlaceFields } from "@/components/directory-people/person-places-editor"
import { SamePersonNote } from "@/components/directory-people/same-person-note"
import { typeChoices } from "@/components/directory/type-choices"
import { NewListingPick } from "@/components/directory/new-listing-pick"
import { NewChoice, NewQuestion, NewRecord, NewText } from "@/components/shared/three-panel/new-record"
import { Button } from "@/components/ui/button"
import { getPersonErrorMessage, saveNewPerson } from "@/lib/api/directory-people/people"
import { loadPeopleRoles } from "@/lib/api/directory-people/roles"
import type { ListingChoice } from "@/lib/api/posts/posts"
import { PERSON_NAME_MAX } from "@/lib/directory-people/person-fields"
import type { PeopleRole } from "@/lib/directory-people/person-roles"

const NO_ROLE = "none"
const EMPTY = {
  firstName: "",
  lastName: "",
  roleId: NO_ROLE,
  listing: null as ListingChoice | null,
  /** A place that isn't listed, once "It isn't listed" is clicked. */
  typed: null as { name: string; address: string } | null,
}

/** New person: first name, last name, role and place. Only a name is needed. They are a draft, and open on the right for the rest. */
export function NewPersonDropdown({ left, filtered }: { left?: boolean; /** The role the list is filtered to. */ filtered?: string }) {
  const router = useRouter()
  const navigate = useNavigate()
  const [roles, setRoles] = React.useState<PeopleRole[]>([])
  return (
    <NewRecord
      noun="person"
      left={left}
      empty={EMPTY}
      missing={({ firstName, lastName }) => ({
        firstName: firstName.trim() || lastName.trim() ? undefined : "Give them a first or last name.",
      })}
      // A list that can't be read leaves the box on "No role yet", which is allowed.
      onOpen={({ set }) => {
        if (filtered) set({ roleId: filtered })
        void loadPeopleRoles().then(setRoles, () => undefined)
      }}
      describeError={getPersonErrorMessage}
      create={({ firstName, lastName, roleId, listing, typed }) =>
        saveNewPerson({
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          roleId: roles.some((role) => role.id === roleId) ? roleId : null,
          place: listing ? { listingId: listing.id } : typed?.name.trim() ? { listingId: null, ...typed } : null,
        })
      }
      onCreated={async (made) => {
        await router.invalidate()
        // A new person is a draft, so they open under Draft.
        await navigate({ to: "/admin/people", search: { tab: "draft", open: made.id } })
      }}
    >
      {(form) => (
        <>
          <div className="grid gap-2">
            <div className="grid grid-cols-2 gap-3">
              <NewText
                form={form}
                name="firstName"
                label="First name"
                hint="They start as a draft, so nothing is public yet."
                max={PERSON_NAME_MAX}
                example="Anna"
                autoFocus
              />
              <NewText form={form} name="lastName" label="Last name" max={PERSON_NAME_MAX} example="Lee" />
            </div>
            <SamePersonNote typed={{ names: [`${form.values.firstName} ${form.values.lastName}`] }} />
          </div>
          <NewChoice
            form={form}
            name="roleId"
            label="Role"
            hint="Make roles under Roles on the left. Somebody can have up to five."
            options={[{ value: NO_ROLE, label: "No role yet" }, ...typeChoices(roles)]}
          />
          <NewQuestion form={form} name="listing" label="Place">
            {form.values.typed && !form.values.listing ? (
              <>
                <TypedPlaceFields
                  idPrefix={form.id("typed")}
                  value={form.values.typed}
                  disabled={form.saving}
                  onChange={(typed) => form.set({ typed })}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="w-fit"
                  disabled={form.saving}
                  onClick={() => form.set({ typed: null })}
                >
                  Pick a listing instead
                </Button>
              </>
            ) : (
              <NewListingPick
                form={form}
                beside={
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={form.saving}
                    onClick={() => form.set({ typed: { name: "", address: "" } })}
                  >
                    It isn't listed
                  </Button>
                }
              />
            )}
          </NewQuestion>
        </>
      )}
    </NewRecord>
  )
}
