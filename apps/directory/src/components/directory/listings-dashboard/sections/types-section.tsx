import * as React from "react"
import { CopyIcon, PaletteIcon, PlusIcon, ShapesIcon, StoreIcon, Trash2Icon } from "lucide-react"

import { CrmListHeader, CrmRowMenu, type RowMenuItem } from "@/components/crm/crm-row"
import { CrmTable, CrmTableRow } from "@/components/crm/crm-table"
import { EmptyRecord, FooterState, RecordFrame } from "@/components/crm/record-frame"
import { ListingTypeChip } from "@/components/directory/listing-type-chip"
import {
  AutoSaveWords,
  NoMatches,
  RecordMenu,
  useAutoSave,
  useOpenFirstRow,
  type SectionProps,
} from "@/components/directory/listings-dashboard/section-parts"
import { PropertyChip, PropertyFact, PropertyMenuRow, PropertyRows } from "@/components/directory/property-rows"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { SelectedMenu, SelectedMenuRow } from "@/components/shared/mass-select"
import { NewRecordDropdown } from "@/components/shared/new-record-dropdown"
import { MiddleHeading, PanelReopenButton } from "@/components/shared/three-panels"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { TableCell } from "@/components/ui/table"
import {
  copyListingType,
  getListingTypeErrorMessage,
  removeListingType,
  saveListingType,
  saveNewListingType,
  type ListingType,
} from "@/lib/api/directory/listing-types"
import {
  LISTING_TYPE_COLOR_CHIPS,
  LISTING_TYPE_COLOR_LABELS,
  LISTING_TYPE_COLORS,
  LISTING_TYPE_NAME_MAX,
  readListingTypeColor,
  type ListingTypeColor,
} from "@/lib/directory/listing-types"
import { plural } from "@/lib/format/plural"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useClearSelectionOnListChange } from "@/lib/hooks/use-clear-selection"
import { useSelection } from "@/lib/hooks/use-selection"
import { useListSearchNavigate, useOpenRecord } from "@/lib/nav/list-search"
import { showErrorToast } from "@/lib/toast/error-toast"

/**
 * The Types row: the kinds of place a site lists, such as Restaurant and
 * Dentist, each a name and a colour (Tyler, 21 Dec 2026: "Add a new field
 * called "Type" because right now theres no clean way to sepearte things like
 * resturants and later if we want to add lets say "Dentist""). A listing gets
 * its type on its own Type line, or from Set a type in Select.
 *
 * - **Header:** "N selected" (Delete), search, Select, New type.
 * - **Rows:** the type as its chip and how many listings have it; a
 *   right-click menu of Mass select, Duplicate and Delete.
 * - **Right:** the open type, its name typed in the header and its colour a
 *   line, saving by itself.
 */
export function TypesSection({ data, search, frame, onChanged }: SectionProps<ListingType[]>) {
  const setListSearch = useListSearchNavigate()
  const setOpen = useOpenRecord()
  const q = search.q ?? ""
  const rows = React.useMemo(() => {
    const needle = q.trim().toLowerCase()
    return needle ? data.filter((type) => type.name.toLowerCase().includes(needle)) : data
  }, [data, q])
  const ids = rows.map((type) => type.id)
  const openId = search.open
  useOpenFirstRow(ids, openId)
  const openType = data.find((type) => type.id === openId) ?? null

  const [massSelect, setMassSelect] = React.useState(false)
  const selection = useSelection()
  const [rightClick, setRightClick] = React.useState<{ id: string; x: number; y: number } | null>(null)
  const [confirm, setConfirm] = React.useState<ListingType[] | null>(null)
  const [run, busy] = useAsyncAction(getListingTypeErrorMessage)
  const [pressedId, setPressedId] = React.useState<string>()
  useClearSelectionOnListChange(selection.setSelected, q)

  const duplicate = (type: ListingType) =>
    void run(async () => {
      const made = await copyListingType(type.id)
      await onChanged()
      setOpen(made.id)
    })

  const actionsFor = (type: ListingType): RowMenuItem[] => [
    { label: "Duplicate", icon: <CopyIcon className="size-4" />, onSelect: () => duplicate(type) },
    { label: "Delete", icon: <Trash2Icon className="size-4" />, destructive: true, onSelect: () => setConfirm([type]) },
  ]

  const toggleMassSelect = (tickId?: string) => {
    if (massSelect) {
      selection.clear()
      setMassSelect(false)
      return
    }
    setMassSelect(true)
    if (tickId) selection.setSelected(new Set([tickId]))
  }
  const ticked = data.filter((type) => selection.selected.has(type.id))
  const rightClicked = rightClick ? data.find((type) => type.id === rightClick.id) : undefined

  const middle = (
    <div className="@container flex h-full min-h-0 flex-col overflow-hidden bg-card">
      <CrmListHeader
        tabs={<MiddleHeading icon={ShapesIcon} label="Types" />}
        end={<PanelReopenButton side="right" label="Show the type" />}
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
                    setConfirm(ticked)
                  }}
                >
                  <Trash2Icon className="size-4" />
                  Delete
                </SelectedMenuRow>
              )}
            />
          ) : null
        }
        menuLabel="More for types"
        search={{
          name: "listing-type-search",
          label: "Search types by name",
          placeholder: "Search types",
          value: q,
          onChange: (text) => setListSearch({ q: text.trim() ? text : undefined }),
        }}
        massSelect={{ on: massSelect, onToggle: () => toggleMassSelect() }}
        primary={
          <NewTypeDropdown
            onCreated={async (id) => {
              await onChanged()
              setOpen(id)
            }}
          />
        }
      />
      <CrmTable<"name">
        columns={[
          { key: "name", label: "Type", column: "main", className: "min-w-40", sortable: false },
          { key: "listings", label: "Listings", column: "meta", sortable: false },
        ]}
        sort="name"
        direction="asc"
        onSort={() => undefined}
        select={
          massSelect
            ? { noun: "types", disabled: ids.length === 0, checked: selection.selectAllState(ids), onToggle: () => selection.toggleVisible(ids) }
            : null
        }
        empty={
          rows.length > 0 ? null : q.trim() ? (
            <NoMatches words={q} noun="types" onClear={() => setListSearch({ q: undefined })} />
          ) : (
            "No types yet. Make the first one with New type."
          )
        }
      >
        {rows.map((type) => (
          <CrmTableRow
            key={type.id}
            open={type.id === openId}
            label={type.name}
            tick={{ shown: massSelect, ticked: selection.selected.has(type.id), onToggle: () => selection.toggle(type.id) }}
            onOpen={() => {
              setPressedId(type.id)
              setOpen(type.id)
            }}
            onDelete={() => setConfirm([type])}
            onRightClick={(x, y) => setRightClick({ id: type.id, x, y })}
          >
            <TableCell column="main" className="min-w-40">
              <ListingTypeChip type={type} />
            </TableCell>
            <TableCell column="mutedMeta" className="tabular-nums">
              {type.listingCount.toLocaleString()}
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
      label: "Type",
      showLabel: "Show the type",
      content: openType ? (
        <TypeRecord
          key={openType.id}
          type={openType}
          actions={{ duplicate: () => duplicate(openType), remove: () => setConfirm([openType]), busy }}
          onSaved={() => void onChanged()}
        />
      ) : (
        <EmptyRecord
          title="Type"
          icon={<ShapesIcon aria-hidden />}
          line={data.length ? "Click a type to see it here." : "Make a type with New type to see it here."}
          hideLabel="Hide the type"
        />
      ),
    },
    windows: (
      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(open) => {
          if (!open) setConfirm(null)
        }}
        title={confirm && confirm.length > 1 ? `Delete ${confirm.length} types?` : "Delete this type?"}
        description={confirm ? deleteTypesWords(confirm) : null}
        confirmLabel={confirm && confirm.length > 1 ? `Delete ${confirm.length} types` : "Delete type"}
        loading={busy}
        onConfirm={() =>
          void run(async () => {
            if (!confirm) return
            // One that fails does not stop the rest, and stays ticked
            // (`workspace/docs/changing-many-records.md`).
            const asked = confirm
            const kept: ListingType[] = []
            let reason: unknown
            for (const type of asked) {
              try {
                await removeListingType(type.id)
              } catch (error) {
                kept.push(type)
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

/** What deleting takes with it: the listings stay, and lose the type. */
function deleteTypesWords(types: ListingType[]) {
  const listings = types.reduce((sum, type) => sum + type.listingCount, 0)
  const goes = types.length === 1 ? `${types[0]!.name} goes for good.` : `${types.length} types go for good.`
  if (!listings) return `${goes} No listing has ${types.length === 1 ? "it" : "them"}.`
  return `${goes} ${listings.toLocaleString()} ${plural(listings, "listing goes", "listings go")} back to None. No listing is deleted.`
}

function TypeRecord({
  type,
  actions,
  onSaved,
}: {
  type: ListingType
  actions: { duplicate: () => void; remove: () => void; busy: boolean }
  onSaved: () => void
}) {
  const [color, setColor] = React.useState(type.color)
  const auto = useAutoSave({
    value: color,
    ready: true,
    message: getListingTypeErrorMessage,
    delay: 0,
    save: async (next) => {
      await saveListingType({ id: type.id, color: next })
      onSaved()
    },
  })
  return (
    <RecordFrame
      avatar={<ShapesIcon aria-hidden />}
      title={type.name}
      line="Type"
      hideLabel="Hide the type"
      // Saved as the name is left, not with the colour, so a name already
      // taken keeps the box open on what was typed.
      onRename={async (name) => {
        try {
          if (name.length > LISTING_TYPE_NAME_MAX) {
            throw new Error(`A type's name can hold ${LISTING_TYPE_NAME_MAX} letters. This one has ${name.length}.`)
          }
          await saveListingType({ id: type.id, name })
        } catch (error) {
          showErrorToast(getListingTypeErrorMessage(error))
          throw error
        }
        onSaved()
      }}
      actions={
        <RecordMenu
          label="Type menu"
          actions={[
            { label: "Duplicate", icon: <CopyIcon className="size-4" />, onSelect: actions.duplicate, disabled: actions.busy },
            {
              label: "Delete type",
              icon: <Trash2Icon className="size-4" />,
              destructive: true,
              onSelect: actions.remove,
              disabled: actions.busy,
            },
          ]}
        />
      }
      bodyClassName="pt-2"
      body={
        <PropertyRows>
          <PropertyMenuRow
            icon={<PaletteIcon />}
            label="Colour"
            value={<ColorChip color={color} />}
            options={LISTING_TYPE_COLORS.map((each) => ({ value: each, label: <ColorChip color={each} /> }))}
            selected={color}
            onPick={(next) => setColor(readListingTypeColor(next))}
          />
          <PropertyFact
            icon={<StoreIcon />}
            label="Listings"
            value={type.listingCount ? type.listingCount.toLocaleString() : "None"}
            tone={type.listingCount ? "plain" : "empty"}
          />
        </PropertyRows>
      }
      footer={
        <FooterState>
          <AutoSaveWords state={auto.state} ready />
        </FooterState>
      }
    />
  )
}

function ColorChip({ color }: { color: ListingTypeColor }) {
  return <PropertyChip className={LISTING_TYPE_COLOR_CHIPS[color]}>{LISTING_TYPE_COLOR_LABELS[color]}</PropertyChip>
}

/** New type: a name and a colour, as a dropdown under its button. */
function NewTypeDropdown({ onCreated }: { onCreated: (id: string) => Promise<void> }) {
  const [open, setOpen] = React.useState(false)
  const [name, setName] = React.useState("")
  const [color, setColor] = React.useState<ListingTypeColor>("slate")
  const [run, saving] = useAsyncAction(getListingTypeErrorMessage)
  return (
    <NewRecordDropdown
      label="New type"
      open={open}
      onOpenChange={setOpen}
      submitLabel="Create type"
      busy={saving}
      onSubmit={() =>
        void run(async () => {
          if (!name.trim()) throw new Error("Give the type a name first.")
          const made = await saveNewListingType({ name: name.trim(), color })
          setName("")
          setColor("slate")
          setOpen(false)
          await onCreated(made.id)
        })
      }
      trigger={
        <DashboardToolbarButton type="button" aria-label="New type">
          <PlusIcon className="size-4" />
          <span className="@max-3xl:sr-only">New type</span>
        </DashboardToolbarButton>
      }
    >
      <div className="grid gap-2">
        <FieldLabel htmlFor="new-type-name">Name</FieldLabel>
        <Input
          id="new-type-name"
          autoFocus
          value={name}
          maxLength={LISTING_TYPE_NAME_MAX}
          placeholder="Restaurant"
          disabled={saving}
          onChange={(event) => setName(event.target.value)}
        />
      </div>
      <div className="grid gap-2">
        <FieldLabel htmlFor="new-type-color">Colour</FieldLabel>
        <Select value={color} disabled={saving} onValueChange={(next) => setColor(readListingTypeColor(next))}>
          <SelectTrigger id="new-type-color" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {LISTING_TYPE_COLORS.map((each) => (
              <SelectItem key={each} value={each}>
                <ColorChip color={each} />
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </NewRecordDropdown>
  )
}
