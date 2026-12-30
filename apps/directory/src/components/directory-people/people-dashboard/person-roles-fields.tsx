import { PlusIcon } from "lucide-react"

import { ListingTypeChip } from "@/components/directory/listing-type-chip"
import { OrderedRows } from "@/components/directory/ordered-rows"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { PERSON_ROLES_MAX } from "@/lib/directory-people/person-fields"
import type { PeopleRole } from "@/lib/directory-people/person-roles"

/** One to five roles, dragged into order (task people/01, Part 3). The first is the main one. */
export function PersonRolesFields({
  roles,
  picked,
  onChange,
}: {
  roles: PeopleRole[]
  picked: string[]
  onChange: (roleIds: string[]) => void
}) {
  const held = picked.flatMap((id) => roles.find((role) => role.id === id) ?? [])
  const free = roles.filter((role) => !picked.includes(role.id))
  return (
    <div className="grid gap-3">
      <p className="text-sm text-muted-foreground">The first is their main role, the one a card shows. Their page shows them all.</p>
      {held.length ? (
        <OrderedRows
          id="person-roles"
          rows={held.map((role, index) => ({ id: role.id, name: role.name, line: index === 0 ? "Main role" : undefined }))}
          numbered={false}
          onOrder={onChange}
          onRemove={(id) => onChange(picked.filter((each) => each !== id))}
          removeLabel={(row) => `Take ${row.name} off`}
        />
      ) : null}
      {!roles.length ? (
        <p className="text-sm">No roles yet. Make one under Roles, in the ⋮ beside People on the left.</p>
      ) : held.length >= PERSON_ROLES_MAX ? (
        <p className="text-sm">A person can have up to {PERSON_ROLES_MAX} roles.</p>
      ) : free.length ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="outline" size="sm" className="w-fit">
              <PlusIcon className="size-4" />
              Add a role
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="max-h-72 min-w-40">
            {free.map((role) => (
              <DropdownMenuItem key={role.id} onSelect={() => onChange([...picked, role.id])}>
                <ListingTypeChip type={role} />
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
    </div>
  )
}
