import * as React from "react"
import { ArrowDownIcon, ArrowUpIcon, PlusIcon, Building2Icon, Trash2Icon } from "lucide-react"

import { CrmListHeader, CrmRowMenu, type RowMenuItem } from "@/components/crm/crm-row"
import { CrmTable, CrmTableRow } from "@/components/crm/crm-table"
import { EmptyRecord } from "@/components/crm/record-frame"
import type { TrackerSectionProps } from "@/components/city-tracker/tracker-dashboard/load-section"
import { TrackerKindIcon } from "@/components/city-tracker/tracker-icon"
import { KindColorChip, KindRecord } from "@/components/city-tracker/tracker-dashboard/kind-record"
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
import { getTrackerErrorMessage } from "@/lib/api/city-tracker/places"
import {
  loadTrackerKindDeleteImpact,
  removeTrackerKinds,
  saveNewTrackerKind,
  saveTrackerKindOrder,
} from "@/lib/api/city-tracker/kinds"
import { LISTING_TYPE_COLORS, readListingTypeColor, type ListingTypeColor } from "@/lib/directory/listing-types"
import {
  TRACKER_CARD_STYLE_LABELS,
  TRACKER_ICON_LABELS,
  TRACKER_ICONS,
  TRACKER_KIND_NAME_MAX,
  readTrackerIcon,
  type TrackerIcon,
  type TrackerKind,
} from "@/lib/city-tracker/tracker-fields"
import { pluralGuess } from "@/lib/directory-people/person-roles"
import { plural } from "@/lib/format/plural"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useClearSelectionOnListChange } from "@/lib/hooks/use-clear-selection"
import { useLastValue } from "@/lib/hooks/use-last-value"
import { useNeededBoxes } from "@/lib/hooks/use-needed-boxes"
import { useSelection } from "@/lib/hooks/use-selection"
import { useListSearchNavigate, useOpenRecord } from "@/lib/nav/list-search"

/**
 * The site's kinds, such as Condo and Park (task city-tracker/01, Part 5), opened
 * from the ⋮ in the left page's header. The order is the one the filters
 * list them in, so the columns don't sort: a kind moves with Move up and Move
 * down in its right-click menu and its ⋮. Right: the open kind, saving itself.
 */
export function KindsSection({ data, search, frame, onChanged }: TrackerSectionProps<TrackerKind[]>) {
  const setListSearch = useListSearchNavigate()
  const setOpen = useOpenRecord()
  const q = search.q ?? ""
  const needle = q.trim().toLowerCase()
  const rows = needle ? data.filter((kind) => `${kind.name} ${kind.pluralName}`.toLowerCase().includes(needle)) : data
  const ids = rows.map((kind) => kind.id)
  const openId = search.open
  useOpenFirstRow(ids, openId)
  const openKind = data.find((kind) => kind.id === openId) ?? null

  const [massSelect, setMassSelect] = React.useState(false)
  const selection = useSelection()
  const [rightClick, setRightClick] = React.useState<{ id: string; x: number; y: number } | null>(null)
  const [confirm, setConfirm] = React.useState<{ kinds: TrackerKind[]; places: number } | null>(null)
  // Held through the window's closing fade, so its words stay.
  const lastConfirm = useLastValue(confirm)
  const [run, busy] = useAsyncAction(getTrackerErrorMessage)
  const [pressedId, setPressedId] = React.useState<string>()
  useClearSelectionOnListChange(selection.setSelected, q)

  const move = (kind: TrackerKind, by: -1 | 1) => {
    const order = data.map((each) => each.id)
    const index = order.indexOf(kind.id)
    if (index < 0 || index + by < 0 || index + by >= order.length) return
    order.splice(index, 1)
    order.splice(index + by, 0, kind.id)
    void run(async () => {
      await saveTrackerKindOrder(order)
      await onChanged()
    })
  }
  const askToDelete = (kinds: TrackerKind[]) =>
    void run(async () => setConfirm({ kinds, places: await loadTrackerKindDeleteImpact(kinds.map((kind) => kind.id)) }))

  const actionsFor = (kind: TrackerKind): RowMenuItem[] => {
    const index = data.findIndex((each) => each.id === kind.id)
    return [
      ...(index > 0 ? [{ label: "Move up", icon: <ArrowUpIcon className="size-4" />, onSelect: () => move(kind, -1) }] : []),
      ...(index < data.length - 1
        ? [{ label: "Move down", icon: <ArrowDownIcon className="size-4" />, onSelect: () => move(kind, 1) }]
        : []),
      { label: "Delete", icon: <Trash2Icon className="size-4" />, destructive: true, onSelect: () => askToDelete([kind]) },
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
  const ticked = data.filter((kind) => selection.selected.has(kind.id))
  const rightClicked = rightClick ? data.find((kind) => kind.id === rightClick.id) : undefined

  const middle = (
    <div className="@container flex h-full min-h-0 flex-col overflow-hidden bg-card">
      <CrmListHeader
        tabs={<MiddleHeading icon={Building2Icon} label="Kinds" />}
        end={<PanelReopenButton side="right" label="Show the kind" />}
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
        menuLabel="More for kinds"
        search={{
          name: "kind-search",
          label: "Search kinds by name",
          placeholder: "Search kinds",
          value: q,
          onChange: (text) => setListSearch({ q: text.trim() ? text : undefined }),
        }}
        massSelect={{ on: massSelect, onToggle: () => toggleMassSelect() }}
        primary={
          <NewKindDropdown
            onCreated={async (id) => {
              await onChanged()
              setOpen(id)
            }}
          />
        }
      />
      <CrmTable<"name">
        columns={[
          { key: "name", label: "Kind", column: "main", className: "min-w-40", sortable: false },
          { key: "places", label: "Places", column: "meta", sortable: false },
          { key: "cards", label: "Cards", column: "meta", className: "hidden md:hidden @xl:table-cell", sortable: false },
        ]}
        sort="name"
        direction="asc"
        onSort={() => undefined}
        select={
          massSelect
            ? { noun: "kinds", disabled: ids.length === 0, checked: selection.selectAllState(ids), onToggle: () => selection.toggleVisible(ids) }
            : null
        }
        empty={
          rows.length > 0 ? null : needle ? (
            <NoMatches words={q} noun="kinds" onClear={() => setListSearch({ q: undefined })} />
          ) : (
            "No kinds yet. Make the first one with New kind."
          )
        }
      >
        {rows.map((kind) => (
          <CrmTableRow
            key={kind.id}
            open={kind.id === openId}
            label={kind.name}
            tick={{ shown: massSelect, ticked: selection.selected.has(kind.id), onToggle: () => selection.toggle(kind.id) }}
            onOpen={() => {
              setPressedId(kind.id)
              setOpen(kind.id)
            }}
            onDelete={() => askToDelete([kind])}
            onRightClick={(x, y) => setRightClick({ id: kind.id, x, y })}
          >
            <TableCell column="main" className="min-w-40">
              <span className="flex min-w-0 items-center gap-2">
                <TrackerKindIcon icon={kind.icon} className="size-4 shrink-0 text-muted-foreground" />
                <ListingTypeChip type={kind} />
              </span>
            </TableCell>
            <TableCell column="mutedMeta" className="tabular-nums">
              {kind.placeCount.toLocaleString()}
            </TableCell>
            <TableCell column="mutedMeta" className="hidden md:hidden @xl:table-cell">
              {TRACKER_CARD_STYLE_LABELS[kind.cardStyle]}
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
      label: "Kind",
      showLabel: "Show the kind",
      content: openKind ? (
        <KindRecord key={openKind.id} kind={openKind} actions={actionsFor(openKind)} busy={busy} onSaved={() => void onChanged()} />
      ) : (
        <EmptyRecord
          title="Kind"
          icon={<Building2Icon aria-hidden />}
          line={data.length ? "Click a kind to see it here." : "Make a kind with New kind to see it here."}
          hideLabel="Hide the kind"
        />
      ),
    },
    windows: (
      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(open) => {
          if (!open) setConfirm(null)
        }}
        title={lastConfirm && lastConfirm.kinds.length > 1 ? `Delete ${lastConfirm.kinds.length} kinds?` : "Delete this kind?"}
        description={lastConfirm ? deleteWords(lastConfirm) : null}
        confirmLabel={lastConfirm && lastConfirm.kinds.length > 1 ? `Delete ${lastConfirm.kinds.length} kinds` : "Delete kind"}
        destructive
        loading={busy}
        onConfirm={() =>
          void run(async () => {
            if (!confirm) return
            const going = confirm.kinds.map((kind) => kind.id)
            await removeTrackerKinds(going)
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

/** What goes with a kind: its page. The places stay up and read "No kind". */
function deleteWords({ kinds, places }: { kinds: TrackerKind[]; places: number }): string {
  const one = kinds.length === 1
  const goes = one
    ? `${kinds[0]!.name} goes for good, and its page stops existing.`
    : `${kinds.length} kinds go for good, and their pages stop existing.`
  if (!places) return `${goes} No place is of ${one ? "that kind" : "those kinds"}.`
  return `${goes} ${places.toLocaleString()} ${plural(places, "place stays", "places stay")} on City tracker with no kind.`
}

/** New kind: one name, the name for many, an icon and a colour, as a dropdown under its button. */
function NewKindDropdown({ onCreated }: { onCreated: (id: string) => Promise<void> }) {
  const [open, setOpen] = React.useState(false)
  const [name, setName] = React.useState("")
  /** Null until it is typed in, so it follows the name. */
  const [many, setMany] = React.useState<string | null>(null)
  const [icon, setIcon] = React.useState<TrackerIcon>("building")
  const [color, setColor] = React.useState<ListingTypeColor>("slate")
  const [run, saving] = useAsyncAction(getTrackerErrorMessage)
  const needed = useNeededBoxes({ "new-kind-name": name.trim() ? undefined : "Give the kind a name." })
  const manyShown = many ?? pluralGuess(name).slice(0, TRACKER_KIND_NAME_MAX)
  return (
    <NewRecordDropdown
      label="New kind"
      open={open}
      onOpenChange={(next) => {
        needed.startAgain()
        setOpen(next)
      }}
      submitLabel="Create kind"
      busy={saving}
      onSubmit={() => {
        if (needed.refused()) return
        void run(async () => {
          const made = await saveNewTrackerKind({ name: name.trim(), pluralName: manyShown.trim(), icon, color })
          setName("")
          setMany(null)
          setIcon("building")
          setColor("slate")
          needed.startAgain()
          setOpen(false)
          await onCreated(made.id)
        })
      }}
      trigger={
        <DashboardToolbarButton type="button" aria-label="New kind">
          <PlusIcon className="size-4" />
          <span className="@max-3xl:sr-only">New kind</span>
        </DashboardToolbarButton>
      }
    >
      <div className="grid gap-2">
        <div className="flex items-center justify-between gap-2">
          <FieldLabel htmlFor="new-kind-name">Name for one</FieldLabel>
          <CharacterCount value={name} max={TRACKER_KIND_NAME_MAX} />
        </div>
        <Input
          id="new-kind-name"
          autoFocus
          value={name}
          maxLength={TRACKER_KIND_NAME_MAX}
          placeholder="Condo"
          disabled={saving}
          {...needed.mark("new-kind-name")}
          onChange={(event) => setName(event.target.value)}
        />
        <BoxProblem id="new-kind-name" words={needed.words("new-kind-name")} />
      </div>
      <div className="grid gap-2">
        <FieldLabel htmlFor="new-kind-many" hint="Names the kind's own page.">
          Name for many
        </FieldLabel>
        <Input
          id="new-kind-many"
          value={manyShown}
          maxLength={TRACKER_KIND_NAME_MAX}
          placeholder="Condos"
          disabled={saving}
          onChange={(event) => setMany(event.target.value)}
        />
      </div>
      <div className="grid gap-2">
        <FieldLabel htmlFor="new-kind-icon" hint="Drawn on the card of a place with no photo.">
          Icon
        </FieldLabel>
        <Select value={icon} disabled={saving} onValueChange={(next) => setIcon(readTrackerIcon(next))}>
          <SelectTrigger id="new-kind-icon" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {TRACKER_ICONS.map((each) => (
              <SelectItem key={each} value={each}>
                <TrackerKindIcon icon={each} className="size-4" />
                {TRACKER_ICON_LABELS[each]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="grid gap-2">
        <FieldLabel htmlFor="new-kind-color">Colour</FieldLabel>
        <Select value={color} disabled={saving} onValueChange={(next) => setColor(readListingTypeColor(next))}>
          <SelectTrigger id="new-kind-color" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {LISTING_TYPE_COLORS.map((each) => (
              <SelectItem key={each} value={each}>
                <KindColorChip color={each} />
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </NewRecordDropdown>
  )
}
