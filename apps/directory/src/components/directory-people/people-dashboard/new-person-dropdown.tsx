import * as React from "react"
import { useNavigate, useRouter } from "@tanstack/react-router"
import { PlusIcon } from "lucide-react"

import { TypedPlaceFields } from "@/components/directory-people/person-places-editor"
import { SamePersonNote } from "@/components/directory-people/same-person-note"
import { ListingPicker } from "@/components/directory/listing-picker"
import { BoxProblem } from "@/components/shared/box-problem"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { NewRecordDropdown } from "@/components/shared/new-record-dropdown"
import { Button } from "@/components/ui/button"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { getPersonErrorMessage, saveNewPerson } from "@/lib/api/directory-people/people"
import { loadPeopleRoles } from "@/lib/api/directory-people/roles"
import type { ListingChoice } from "@/lib/api/posts/posts"
import { PERSON_NAME_MAX } from "@/lib/directory-people/person-fields"
import type { PeopleRole } from "@/lib/directory-people/person-roles"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useNeededBoxes } from "@/lib/hooks/use-needed-boxes"

const NO_ROLE = "none"

/**
 * New person, as a dropdown form under its button (Tyler, 29 Dec 2026:
 * "clicking on add new person should open a dropdown with name and a few
 * essestial fields"): first name, last name, role and place. Only a name is
 * needed. The new person is a draft, and opens on the right, where the rest is
 * filled in.
 *
 * Two buttons open it: the People row's New person, and the + in the left
 * page's header (`left`).
 */
export function NewPersonDropdown({ left = false }: { left?: boolean }) {
  const router = useRouter()
  const navigate = useNavigate()
  const [open, setOpen] = React.useState(false)
  const [firstName, setFirstName] = React.useState("")
  const [lastName, setLastName] = React.useState("")
  const [roleId, setRoleId] = React.useState(NO_ROLE)
  const [listing, setListing] = React.useState<ListingChoice | null>(null)
  const [typed, setTyped] = React.useState<{ name: string; address: string } | null>(null)
  const [roles, setRoles] = React.useState<PeopleRole[]>([])
  const [run, saving] = useAsyncAction(getPersonErrorMessage)
  const id = left ? "new-person-left" : "new-person"

  React.useEffect(() => {
    if (!open) return
    let gone = false
    // A list that can't be read leaves the box on "No role yet", which is allowed.
    loadPeopleRoles().then(
      (found) => {
        if (!gone) setRoles(found)
      },
      () => undefined
    )
    return () => {
      gone = true
    }
  }, [open])

  const named = Boolean(firstName.trim() || lastName.trim())
  const needed = useNeededBoxes({ [`${id}-first`]: named ? undefined : "Give them a first or last name." })

  const submit = () => {
    if (needed.refused()) return
    void run(async () => {
      const made = await saveNewPerson({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        roleId: roles.some((role) => role.id === roleId) ? roleId : null,
        place: listing ? { listingId: listing.id } : typed?.name.trim() ? { listingId: null, ...typed } : null,
      })
      setFirstName("")
      setLastName("")
      setRoleId(NO_ROLE)
      setListing(null)
      setTyped(null)
      needed.startAgain()
      setOpen(false)
      await router.invalidate()
      // A new person is a draft, so they open under Draft.
      await navigate({ to: "/admin/people", search: { tab: "draft", open: made.id } })
    })
  }

  return (
    <NewRecordDropdown
      label="New person"
      open={open}
      onOpenChange={(next) => {
        needed.startAgain()
        setOpen(next)
      }}
      submitLabel="Create person"
      busy={saving}
      onSubmit={submit}
      align={left ? "start" : "end"}
      trigger={
        left ? (
          <Button type="button" variant="ghost" size="icon" aria-label="New person" className="shrink-0">
            <PlusIcon className="size-4" />
          </Button>
        ) : (
          <DashboardToolbarButton type="button" aria-label="New person">
            <PlusIcon className="size-4" />
            <span className="@max-3xl:sr-only">New person</span>
          </DashboardToolbarButton>
        )
      }
    >
      <div className="grid gap-2">
        <div className="grid grid-cols-2 gap-3">
          <div className="grid gap-2">
            <FieldLabel htmlFor={`${id}-first`} hint="They start as a draft, so nothing is public yet.">
              First name
            </FieldLabel>
            <Input
              id={`${id}-first`}
              autoFocus
              autoComplete="off"
              maxLength={PERSON_NAME_MAX}
              placeholder="Anna"
              value={firstName}
              disabled={saving}
              {...needed.mark(`${id}-first`)}
              onChange={(event) => setFirstName(event.target.value)}
            />
          </div>
          <div className="grid gap-2">
            <FieldLabel htmlFor={`${id}-last`}>Last name</FieldLabel>
            <Input
              id={`${id}-last`}
              autoComplete="off"
              maxLength={PERSON_NAME_MAX}
              placeholder="Lee"
              value={lastName}
              disabled={saving}
              onChange={(event) => setLastName(event.target.value)}
            />
          </div>
        </div>
        <BoxProblem id={`${id}-first`} words={needed.words(`${id}-first`)} />
        <SamePersonNote typed={{ names: [`${firstName} ${lastName}`] }} />
      </div>
      <div className="grid gap-2">
        <FieldLabel htmlFor={`${id}-role`} hint="Make roles in the ⋮ beside People. Somebody can have up to five.">
          Role
        </FieldLabel>
        <Select value={roleId} disabled={saving} onValueChange={setRoleId}>
          <SelectTrigger id={`${id}-role`} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NO_ROLE}>No role yet</SelectItem>
            {roles.map((role) => (
              <SelectItem key={role.id} value={role.id}>
                {role.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="grid gap-2">
        <span className="text-sm font-medium">Place</span>
        {listing ? (
          <div className="flex min-w-0 items-center gap-2">
            <span className="min-w-0 flex-1 truncate text-sm">{listing.title}</span>
            <Button type="button" variant="ghost" size="sm" disabled={saving} onClick={() => setListing(null)}>
              Take off
            </Button>
          </div>
        ) : typed ? (
          <>
            <TypedPlaceFields idPrefix={id} value={typed} disabled={saving} onChange={setTyped} />
            <Button type="button" variant="ghost" size="sm" className="w-fit" disabled={saving} onClick={() => setTyped(null)}>
              Pick a listing instead
            </Button>
          </>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <ListingPicker label="Pick a listing" inputId={`${id}-listing`} disabled={saving} onPick={setListing} />
            <Button type="button" variant="ghost" disabled={saving} onClick={() => setTyped({ name: "", address: "" })}>
              It isn't listed
            </Button>
          </div>
        )}
      </div>
    </NewRecordDropdown>
  )
}
