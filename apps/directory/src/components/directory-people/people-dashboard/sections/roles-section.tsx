import * as React from "react"
import { ArrowDownIcon, ArrowUpIcon, PlusIcon, ShapesIcon, Trash2Icon } from "lucide-react"

import { CrmListHeader, CrmRowMenu, type RowMenuItem } from "@/components/crm/crm-row"
import { CrmTable, CrmTableRow } from "@/components/crm/crm-table"
import { EmptyRecord } from "@/components/crm/record-frame"
import type { PeopleSectionProps } from "@/components/directory-people/people-dashboard/load-section"
import { RoleColorChip, RoleRecord } from "@/components/directory-people/people-dashboard/role-record"
import { ListingTypeChip } from "@/components/directory/listing-type-chip"
import { NoMatches, useOpenFirstRow } from "@/components/directory/listings-dashboard/section-parts"
import { BoxProblem } from "@/components/shared/box-problem"
import { CharacterCount } from "@/components/shared/character-count"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { SelectedMenu, SelectedMenuRow } from "@/components/shared/mass-select"
import { NewRecordDropdown } from "@/components/shared/new-record-dropdown"
import { MiddleHeading, PanelReopenButton } from "@/components/shared/three-panels"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { TableCell } from "@/components/ui/table"
import { getPersonErrorMessage } from "@/lib/api/directory-people/people"
import {
  loadPeopleRoleDeleteImpact,
  removePeopleRoles,
  saveNewPeopleRole,
  savePeopleRoleOrder,
} from "@/lib/api/directory-people/roles"
import { LISTING_TYPE_COLORS, readListingTypeColor, type ListingTypeColor } from "@/lib/directory/listing-types"
import { PERSON_CARD_STYLE_LABELS } from "@/lib/directory-people/person-fields"
import { PERSON_ROLE_NAME_MAX, pluralGuess, type PeopleRole } from "@/lib/directory-people/person-roles"
import { plural } from "@/lib/format/plural"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useClearSelectionOnListChange } from "@/lib/hooks/use-clear-selection"
import { useLastValue } from "@/lib/hooks/use-last-value"
import { useNeededBoxes } from "@/lib/hooks/use-needed-boxes"
import { useSelection } from "@/lib/hooks/use-selection"
import { useListSearchNavigate, useOpenRecord } from "@/lib/nav/list-search"

/**
 * The site's roles, such as Dentist and Chef (task people/01, Part 3), opened
 * from the ⋮ in the left page's header. The order is the one the People page
 * groups by, so the columns don't sort: a role moves with Move up and Move
 * down in its right-click menu and its ⋮. Right: the open role, saving itself.
 */
export function RolesSection({ data, search, frame, onChanged }: PeopleSectionProps<PeopleRole[]>) {
  const setListSearch = useListSearchNavigate()
  const setOpen = useOpenRecord()
  const q = search.q ?? ""
  const needle = q.trim().toLowerCase()
  const rows = needle ? data.filter((role) => `${role.name} ${role.pluralName}`.toLowerCase().includes(needle)) : data
  const ids = rows.map((role) => role.id)
  const openId = search.open
  useOpenFirstRow(ids, openId)
  const openRole = data.find((role) => role.id === openId) ?? null

  const [massSelect, setMassSelect] = React.useState(false)
  const selection = useSelection()
  const [rightClick, setRightClick] = React.useState<{ id: string; x: number; y: number } | null>(null)
  const [confirm, setConfirm] = React.useState<{ roles: PeopleRole[]; people: number; leftWithNone: number } | null>(null)
  // Held through the window's closing fade, so its words stay.
  const lastConfirm = useLastValue(confirm)
  const [run, busy] = useAsyncAction(getPersonErrorMessage)
  const [pressedId, setPressedId] = React.useState<string>()
  useClearSelectionOnListChange(selection.setSelected, q)

  const move = (role: PeopleRole, by: -1 | 1) => {
    const order = data.map((each) => each.id)
    const index = order.indexOf(role.id)
    if (index < 0 || index + by < 0 || index + by >= order.length) return
    order.splice(index, 1)
    order.splice(index + by, 0, role.id)
    void run(async () => {
      await savePeopleRoleOrder(order)
      await onChanged()
    })
  }
  const askToDelete = (roles: PeopleRole[]) =>
    void run(async () => setConfirm({ roles, ...(await loadPeopleRoleDeleteImpact(roles.map((role) => role.id))) }))

  const actionsFor = (role: PeopleRole): RowMenuItem[] => {
    const index = data.findIndex((each) => each.id === role.id)
    return [
      ...(index > 0 ? [{ label: "Move up", icon: <ArrowUpIcon className="size-4" />, onSelect: () => move(role, -1) }] : []),
      ...(index < data.length - 1
        ? [{ label: "Move down", icon: <ArrowDownIcon className="size-4" />, onSelect: () => move(role, 1) }]
        : []),
      { label: "Delete", icon: <Trash2Icon className="size-4" />, destructive: true, onSelect: () => askToDelete([role]) },
    ]
  }

  const toggleMassSelect = (tickId?: string) => {
    if (massSelect) {
      selection.clear()
      setMassSelect(false)
      return
    }
    setMassSelect(true)
    if (tickId) selection.setSelected(new Set([tickId]))
  }
  const ticked = data.filter((role) => selection.selected.has(role.id))
  const rightClicked = rightClick ? data.find((role) => role.id === rightClick.id) : undefined

  const middle = (
    <div className="@container flex h-full min-h-0 flex-col overflow-hidden bg-card">
      <CrmListHeader
        tabs={<MiddleHeading icon={ShapesIcon} label="Roles" />}
        end={<PanelReopenButton side="right" label="Show the role" />}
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
        menuLabel="More for roles"
        search={{
          name: "role-search",
          label: "Search roles by name",
          placeholder: "Search roles",
          value: q,
          onChange: (text) => setListSearch({ q: text.trim() ? text : undefined }),
        }}
        massSelect={{ on: massSelect, onToggle: () => toggleMassSelect() }}
        primary={
          <NewRoleDropdown
            onCreated={async (id) => {
              await onChanged()
              setOpen(id)
            }}
          />
        }
      />
      <CrmTable<"name">
        columns={[
          { key: "name", label: "Role", column: "main", className: "min-w-40", sortable: false },
          { key: "people", label: "People", column: "meta", sortable: false },
          { key: "cards", label: "Cards", column: "meta", className: "hidden md:hidden @xl:table-cell", sortable: false },
        ]}
        sort="name"
        direction="asc"
        onSort={() => undefined}
        select={
          massSelect
            ? { noun: "roles", disabled: ids.length === 0, checked: selection.selectAllState(ids), onToggle: () => selection.toggleVisible(ids) }
            : null
        }
        empty={
          rows.length > 0 ? null : needle ? (
            <NoMatches words={q} noun="roles" onClear={() => setListSearch({ q: undefined })} />
          ) : (
            "No roles yet. Make the first one with New role."
          )
        }
      >
        {rows.map((role) => (
          <CrmTableRow
            key={role.id}
            open={role.id === openId}
            label={role.name}
            tick={{ shown: massSelect, ticked: selection.selected.has(role.id), onToggle: () => selection.toggle(role.id) }}
            onOpen={() => {
              setPressedId(role.id)
              setOpen(role.id)
            }}
            onDelete={() => askToDelete([role])}
            onRightClick={(x, y) => setRightClick({ id: role.id, x, y })}
          >
            <TableCell column="main" className="min-w-40">
              <ListingTypeChip type={role} />
            </TableCell>
            <TableCell column="mutedMeta" className="tabular-nums">
              {role.peopleCount.toLocaleString()}
            </TableCell>
            <TableCell column="mutedMeta" className="hidden md:hidden @xl:table-cell">
              {PERSON_CARD_STYLE_LABELS[role.cardStyle]}
            </TableCell>
          </CrmTableRow>
        ))}
      </CrmTable>
      {rightClick && rightClicked ? (
        <CrmRowMenu
          key={`${rightClick.id}-${rightClick.x}-${rightClick.y}`}
          at={rightClick}
          massSelect={{ on: massSelect, onToggle: () => toggleMassSelect(!massSelect ? rightClick.id : undefined) }}
          items={actionsFor(rightClicked)}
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
      label: "Role",
      showLabel: "Show the role",
      content: openRole ? (
        <RoleRecord key={openRole.id} role={openRole} actions={actionsFor(openRole)} busy={busy} onSaved={() => void onChanged()} />
      ) : (
        <EmptyRecord
          title="Role"
          icon={<ShapesIcon aria-hidden />}
          line={data.length ? "Click a role to see it here." : "Make a role with New role to see it here."}
          hideLabel="Hide the role"
        />
      ),
    },
    windows: (
      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(open) => {
          if (!open) setConfirm(null)
        }}
        title={lastConfirm && lastConfirm.roles.length > 1 ? `Delete ${lastConfirm.roles.length} roles?` : "Delete this role?"}
        description={lastConfirm ? deleteWords(lastConfirm) : null}
        confirmLabel={lastConfirm && lastConfirm.roles.length > 1 ? `Delete ${lastConfirm.roles.length} roles` : "Delete role"}
        destructive
        loading={busy}
        onConfirm={() =>
          void run(async () => {
            if (!confirm) return
            const going = confirm.roles.map((role) => role.id)
            await removePeopleRoles(going)
            await onChanged()
            if (openId && going.includes(openId)) setOpen(undefined)
            selection.clear()
            setConfirm(null)
          })
        }
      />
    ),
  })
}

/** What goes with a role: its page. The people stay, and one left with no role joins Needs work. */
function deleteWords({ roles, people, leftWithNone }: { roles: PeopleRole[]; people: number; leftWithNone: number }): string {
  const goes =
    roles.length === 1
      ? `${roles[0]!.name} goes for good, and its page stops existing.`
      : `${roles.length} roles go for good, and their pages stop existing.`
  if (!people) return `${goes} Nobody has ${roles.length === 1 ? "it" : "them"}.`
  const loses = `${people.toLocaleString()} ${plural(people, "person loses", "people lose")} ${roles.length === 1 ? "it" : "a role"}, and nobody is deleted.`
  const none = leftWithNone
    ? ` ${leftWithNone.toLocaleString()} of them ${plural(leftWithNone, "is", "are")} left with no role, and ${plural(leftWithNone, "shows", "show")} under Needs work.`
    : ""
  return `${goes} ${loses}${none}`
}

/** New role: one name, the name for many and a colour, as a dropdown under its button. */
function NewRoleDropdown({ onCreated }: { onCreated: (id: string) => Promise<void> }) {
  const [open, setOpen] = React.useState(false)
  const [name, setName] = React.useState("")
  /** Null until it is typed in, so it follows the name. */
  const [many, setMany] = React.useState<string | null>(null)
  const [color, setColor] = React.useState<ListingTypeColor>("slate")
  const [run, saving] = useAsyncAction(getPersonErrorMessage)
  const needed = useNeededBoxes({ "new-role-name": name.trim() ? undefined : "Give the role a name." })
  const manyShown = many ?? pluralGuess(name).slice(0, PERSON_ROLE_NAME_MAX)
  return (
    <NewRecordDropdown
      label="New role"
      open={open}
      onOpenChange={(next) => {
        needed.startAgain()
        setOpen(next)
      }}
      submitLabel="Create role"
      busy={saving}
      onSubmit={() => {
        if (needed.refused()) return
        void run(async () => {
          const made = await saveNewPeopleRole({ name: name.trim(), pluralName: manyShown.trim(), color })
          setName("")
          setMany(null)
          setColor("slate")
          needed.startAgain()
          setOpen(false)
          await onCreated(made.id)
        })
      }}
      trigger={
        <DashboardToolbarButton type="button" aria-label="New role">
          <PlusIcon className="size-4" />
          <span className="@max-3xl:sr-only">New role</span>
        </DashboardToolbarButton>
      }
    >
      <div className="grid gap-2">
        <div className="flex items-center justify-between gap-2">
          <FieldLabel htmlFor="new-role-name">Name for one</FieldLabel>
          <CharacterCount value={name} max={PERSON_ROLE_NAME_MAX} />
        </div>
        <Input
          id="new-role-name"
          autoFocus
          value={name}
          maxLength={PERSON_ROLE_NAME_MAX}
          placeholder="Dentist"
          disabled={saving}
          {...needed.mark("new-role-name")}
          onChange={(event) => setName(event.target.value)}
        />
        <BoxProblem id="new-role-name" words={needed.words("new-role-name")} />
      </div>
      <div className="grid gap-2">
        <FieldLabel htmlFor="new-role-many" hint="Heads the group on the People page, and names the role's own page.">
          Name for many
        </FieldLabel>
        <Input
          id="new-role-many"
          value={manyShown}
          maxLength={PERSON_ROLE_NAME_MAX}
          placeholder="Dentists"
          disabled={saving}
          onChange={(event) => setMany(event.target.value)}
        />
      </div>
      <div className="grid gap-2">
        <FieldLabel htmlFor="new-role-color">Colour</FieldLabel>
        <Select value={color} disabled={saving} onValueChange={(next) => setColor(readListingTypeColor(next))}>
          <SelectTrigger id="new-role-color" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {LISTING_TYPE_COLORS.map((each) => (
              <SelectItem key={each} value={each}>
                <RoleColorChip color={each} />
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </NewRecordDropdown>
  )
}
