import * as React from "react"
import { CopyIcon, ExternalLinkIcon, LinkIcon, PaletteIcon, PlusIcon, ShapesIcon, Trash2Icon, type LucideIcon } from "lucide-react"

import type { CrmFrame } from "@/components/crm/crm-frame"
import { CrmListHeader, CrmRowMenu, type RowMenuItem } from "@/components/crm/crm-row"
import { CrmTable, CrmTableRow } from "@/components/crm/crm-table"
import { EmptyRecord, RecordFrame } from "@/components/crm/record-frame"
import { ListingTypeChip } from "@/components/directory/listing-type-chip"
import { AddressPartBox, useAddressPart } from "@/components/directory/listings-dashboard/address-part"
import {
  AutoSaveWords,
  NoMatches,
  RecordMenu,
  useAutoSave,
  useOpenFirstRow,
} from "@/components/directory/listings-dashboard/section-parts"
import {
  PropertyBoxRow,
  PropertyChip,
  PropertyFact,
  PropertyMenuRow,
  PropertyRows,
  PropertyText,
} from "@/components/directory/property-rows"
import { BoxProblem } from "@/components/shared/box-problem"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { SelectedMenu, SelectedMenuRow } from "@/components/shared/mass-select"
import { NewRecordDropdown } from "@/components/shared/new-record-dropdown"
import { MiddleHeading, PanelReopenButton } from "@/components/shared/three-panels"
import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { CharacterCount } from "@/components/shared/character-count"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { TableCell } from "@/components/ui/table"
import {
  LISTING_TYPE_COLOR_CHIPS,
  LISTING_TYPE_COLOR_LABELS,
  LISTING_TYPE_COLORS,
  readListingTypeColor,
  type ListingTypeColor,
} from "@/lib/directory/listing-types"
import { plural } from "@/lib/format/plural"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useClearSelectionOnListChange } from "@/lib/hooks/use-clear-selection"
import { useSelection } from "@/lib/hooks/use-selection"
import { useLastValue } from "@/lib/hooks/use-last-value"
import { useNeededBoxes } from "@/lib/hooks/use-needed-boxes"
import { useListSearchNavigate, useOpenRecord } from "@/lib/nav/list-search"
import { showErrorToast } from "@/lib/toast/error-toast"

export type ColorName = { id: string; name: string; color: ListingTypeColor }

/** What makes one of these lists itself: its words, what it counts and its doors. */
export type ColorNames<Row extends ColorName> = {
  /** "type" and "types", as they read in a sentence. */
  one: string
  many: string
  nameMax: number
  /** An example name in the New dropdown. */
  example: string
  /** What has one: a type's listings, a kind's jobs. */
  counted: { one: string; many: string; label: string; icon: LucideIcon; of: (row: Row) => number }
  api: {
    create: (input: { name: string; color: ListingTypeColor }) => Promise<{ id: string }>
    save: (input: { id: string; name?: string; color?: ListingTypeColor }) => Promise<unknown>
    copy: (id: string) => Promise<{ id: string }>
    remove: (id: string) => Promise<unknown>
    message: (error: unknown) => string
  }
  /** Names with a page of their own, such as a post's kinds: its address on the site, with a box to change it. */
  page?: {
    /** "/posts/kind/". */
    under: string
    slugOf: (row: Row) => string
    /** Whether the page is up now. */
    isUp: (row: Row) => boolean
    /** Said when it isn't, such as "It has a page once a post of this kind is published." */
    why: string
    save: (id: string, slug: string) => Promise<string>
  }
}

const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1)

/**
 * A dashboard row that is a site's own short list of names, each with a
 * colour: a listing's Types on Listings, and a job's Kinds on Jobs.
 *
 * - **Header:** "N selected" (Delete), search, Select, New.
 * - **Rows:** the name as its chip and how many records have it; a
 *   right-click menu of Mass select, Duplicate and Delete.
 * - **Right:** the open one, its name typed in the header and its colour a
 *   line, saving by itself.
 */
export function ColorNamesSection<Row extends ColorName>({
  names,
  data,
  search,
  frame,
  onChanged,
}: {
  names: ColorNames<Row>
  data: Row[]
  search: { q?: string; open?: string }
  frame: CrmFrame
  /** Something changed: the counts on the left and the list read again. */
  onChanged: () => Promise<unknown>
}) {
  const { one, many, counted, api } = names
  const setListSearch = useListSearchNavigate()
  const setOpen = useOpenRecord()
  const q = search.q ?? ""
  const rows = React.useMemo(() => {
    const needle = q.trim().toLowerCase()
    return needle ? data.filter((each) => each.name.toLowerCase().includes(needle)) : data
  }, [data, q])
  const ids = rows.map((each) => each.id)
  const openId = search.open
  useOpenFirstRow(ids, openId)
  const openRow = data.find((each) => each.id === openId) ?? null

  const [massSelect, setMassSelect] = React.useState(false)
  const selection = useSelection()
  const [rightClick, setRightClick] = React.useState<{ id: string; x: number; y: number } | null>(null)
  const [confirm, setConfirm] = React.useState<Row[] | null>(null)
  // Held through the window's closing fade, so its words stay.
  const lastConfirm = useLastValue(confirm)
  const [run, busy] = useAsyncAction(api.message)
  const [pressedId, setPressedId] = React.useState<string>()
  useClearSelectionOnListChange(selection.setSelected, q)

  const duplicate = (row: Row) =>
    void run(async () => {
      const made = await api.copy(row.id)
      await onChanged()
      setOpen(made.id)
    })

  const actionsFor = (row: Row): RowMenuItem[] => [
    { label: "Duplicate", icon: <CopyIcon className="size-4" />, onSelect: () => duplicate(row) },
    { label: "Delete", icon: <Trash2Icon className="size-4" />, destructive: true, onSelect: () => setConfirm([row]) },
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
  const ticked = data.filter((each) => selection.selected.has(each.id))
  const rightClicked = rightClick ? data.find((each) => each.id === rightClick.id) : undefined

  const middle = (
    <div className="@container flex h-full min-h-0 flex-col overflow-hidden bg-card">
      <CrmListHeader
        tabs={<MiddleHeading icon={ShapesIcon} label={capital(many)} />}
        end={<PanelReopenButton side="right" label={`Show the ${one}`} />}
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
        menuLabel={`More for ${many}`}
        search={{
          name: `${one}-search`,
          label: `Search ${many} by name`,
          placeholder: `Search ${many}`,
          value: q,
          onChange: (text) => setListSearch({ q: text.trim() ? text : undefined }),
        }}
        massSelect={{ on: massSelect, onToggle: () => toggleMassSelect() }}
        primary={
          <NewNameDropdown
            names={names}
            onCreated={async (id) => {
              await onChanged()
              setOpen(id)
            }}
          />
        }
      />
      <CrmTable<"name">
        columns={[
          { key: "name", label: capital(one), column: "main", className: "min-w-40", sortable: false },
          { key: "count", label: counted.label, column: "meta", sortable: false },
        ]}
        sort="name"
        direction="asc"
        onSort={() => undefined}
        select={
          massSelect
            ? { noun: many, disabled: ids.length === 0, checked: selection.selectAllState(ids), onToggle: () => selection.toggleVisible(ids) }
            : null
        }
        empty={
          rows.length > 0 ? null : q.trim() ? (
            <NoMatches words={q} noun={many} onClear={() => setListSearch({ q: undefined })} />
          ) : (
            `No ${many} yet. Make the first one with New ${one}.`
          )
        }
      >
        {rows.map((row) => (
          <CrmTableRow
            key={row.id}
            open={row.id === openId}
            label={row.name}
            tick={{ shown: massSelect, ticked: selection.selected.has(row.id), onToggle: () => selection.toggle(row.id) }}
            onOpen={() => {
              setPressedId(row.id)
              setOpen(row.id)
            }}
            onDelete={() => setConfirm([row])}
            onRightClick={(x, y) => setRightClick({ id: row.id, x, y })}
          >
            <TableCell column="main" className="min-w-40">
              <ListingTypeChip type={row} />
            </TableCell>
            <TableCell column="mutedMeta" className="tabular-nums">
              {counted.of(row).toLocaleString()}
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
      label: capital(one),
      showLabel: `Show the ${one}`,
      content: openRow ? (
        <NameRecord
          key={openRow.id}
          names={names}
          row={openRow}
          actions={{ duplicate: () => duplicate(openRow), remove: () => setConfirm([openRow]), busy }}
          onSaved={() => void onChanged()}
        />
      ) : (
        <EmptyRecord
          title={capital(one)}
          icon={<ShapesIcon aria-hidden />}
          line={data.length ? `Click a ${one} to see it here.` : `Make a ${one} with New ${one} to see it here.`}
          hideLabel={`Hide the ${one}`}
        />
      ),
    },
    windows: (
      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(open) => {
          if (!open) setConfirm(null)
        }}
        title={lastConfirm && lastConfirm.length > 1 ? `Delete ${lastConfirm.length} ${many}?` : `Delete this ${one}?`}
        description={lastConfirm ? deleteWords(names, lastConfirm) : null}
        confirmLabel={lastConfirm && lastConfirm.length > 1 ? `Delete ${lastConfirm.length} ${many}` : `Delete ${one}`}
        loading={busy}
        onConfirm={() =>
          void run(async () => {
            if (!confirm) return
            // One that fails does not stop the rest, and stays ticked
            // (`workspace/docs/changing-many-records.md`).
            const asked = confirm
            const kept: Row[] = []
            let reason: unknown
            for (const row of asked) {
              try {
                await api.remove(row.id)
              } catch (error) {
                kept.push(row)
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

/** What deleting takes with it: the records stay, and lose the name. */
function deleteWords<Row extends ColorName>({ many, counted }: ColorNames<Row>, rows: Row[]) {
  const used = rows.reduce((sum, row) => sum + counted.of(row), 0)
  const goes = rows.length === 1 ? `${rows[0]!.name} goes for good.` : `${rows.length} ${many} go for good.`
  if (!used) return `${goes} No ${counted.one} has ${rows.length === 1 ? "it" : "them"}.`
  return `${goes} ${used.toLocaleString()} ${plural(used, `${counted.one} goes`, `${counted.many} go`)} back to None. No ${counted.one} is deleted.`
}

function NameRecord<Row extends ColorName>({
  names: { one, nameMax, counted, api, page },
  row,
  actions,
  onSaved,
}: {
  names: ColorNames<Row>
  row: Row
  actions: { duplicate: () => void; remove: () => void; busy: boolean }
  onSaved: () => void
}) {
  const [color, setColor] = React.useState(row.color)
  const count = counted.of(row)
  const auto = useAutoSave({
    value: color,
    ready: true,
    message: api.message,
    delay: 0,
    save: async (next) => {
      await api.save({ id: row.id, color: next })
      onSaved()
    },
  })
  return (
    <RecordFrame
      avatar={<ShapesIcon aria-hidden />}
      title={row.name}
      line={capital(one)}
      hideLabel={`Hide the ${one}`}
      // Saved as the name is left, not with the colour, so a name already
      // taken keeps the box open on what was typed.
      onRename={async (name) => {
        try {
          if (name.length > nameMax) {
            throw new Error(`A ${one}'s name can hold ${nameMax} letters. This one has ${name.length}.`)
          }
          await api.save({ id: row.id, name })
        } catch (error) {
          showErrorToast(api.message(error))
          throw error
        }
        onSaved()
      }}
      actions={
        <RecordMenu
          label={`${capital(one)} menu`}
          actions={[
            { label: "Duplicate", icon: <CopyIcon className="size-4" />, onSelect: actions.duplicate, disabled: actions.busy },
            {
              label: `Delete ${one}`,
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
          {page ? <PageRow page={page} row={row} message={api.message} onSaved={onSaved} /> : null}
          <PropertyMenuRow
            icon={<PaletteIcon />}
            label="Colour"
            value={<ColorChip color={color} />}
            options={LISTING_TYPE_COLORS.map((each) => ({ value: each, label: <ColorChip color={each} /> }))}
            selected={color}
            onPick={(next) => setColor(readListingTypeColor(next))}
          />
          <PropertyFact
            icon={<counted.icon />}
            label={counted.label}
            value={count ? count.toLocaleString() : "None"}
            tone={count ? "plain" : "empty"}
          />
        </PropertyRows>
      }
      state={
        <AutoSaveWords state={auto.state} ready />
      }
    />
  )
}

/** Its page's address: a line that opens the box, with a link to the page while it is up. */
function PageRow<Row extends ColorName>({
  page,
  row,
  message,
  onSaved,
}: {
  page: NonNullable<ColorNames<Row>["page"]>
  row: Row
  message: (error: unknown) => string
  onSaved: () => void
}) {
  const part = useAddressPart({
    id: "name-slug",
    saved: page.slugOf(row),
    save: async (slug) => {
      const now = await page.save(row.id, slug)
      onSaved()
      return now
    },
    message,
  })
  const path = `${page.under}${part.address}`
  return (
    <PropertyBoxRow
      icon={<LinkIcon />}
      label="Address"
      value={part.problem ? "Not saved" : <PropertyText>{path}</PropertyText>}
      tone={part.problem ? "wrong" : "plain"}
    >
      <AddressPartBox
        part={part}
        title={row.name}
        hint={`The part after ${page.under} in its page's address. Old links forward to the new one.`}
      />
      {page.isUp(row) ? (
        <Button asChild variant="outline" size="sm" className="justify-self-start">
          <a href={path} target="_blank" rel="noreferrer">
            <ExternalLinkIcon className="size-4" />
            Open the page
          </a>
        </Button>
      ) : (
        <p className="text-sm text-muted-foreground">{page.why}</p>
      )}
    </PropertyBoxRow>
  )
}

function ColorChip({ color }: { color: ListingTypeColor }) {
  return <PropertyChip className={LISTING_TYPE_COLOR_CHIPS[color]}>{LISTING_TYPE_COLOR_LABELS[color]}</PropertyChip>
}

/** New type, New kind: a name and a colour, as a dropdown under its button. */
function NewNameDropdown<Row extends ColorName>({
  names: { one, nameMax, example, api },
  onCreated,
}: {
  names: ColorNames<Row>
  onCreated: (id: string) => Promise<void>
}) {
  const [open, setOpen] = React.useState(false)
  const [name, setName] = React.useState("")
  const [color, setColor] = React.useState<ListingTypeColor>("slate")
  const [run, saving] = useAsyncAction(api.message)
  const needed = useNeededBoxes({ "new-name": name.trim() ? undefined : `Give the ${one} a name.` })
  return (
    <NewRecordDropdown
      label={`New ${one}`}
      open={open}
      onOpenChange={(next) => {
        needed.startAgain()
        setOpen(next)
      }}
      submitLabel={`Create ${one}`}
      busy={saving}
      onSubmit={() => {
        if (needed.refused()) return
        void run(async () => {
          const made = await api.create({ name: name.trim(), color })
          setName("")
          needed.startAgain()
          setColor("slate")
          setOpen(false)
          await onCreated(made.id)
        })
      }}
      trigger={
        <DashboardToolbarButton type="button" aria-label={`New ${one}`}>
          <PlusIcon className="size-4" />
          <span className="@max-3xl:sr-only">New {one}</span>
        </DashboardToolbarButton>
      }
    >
      <div className="grid gap-2">
        <div className="flex items-center justify-between gap-2">
          <FieldLabel htmlFor="new-name">Name</FieldLabel>
          <CharacterCount value={name} max={nameMax} />
        </div>
        <Input
          id="new-name"
          autoFocus
          value={name}
          maxLength={nameMax}
          placeholder={example}
          disabled={saving}
          {...needed.mark("new-name")}
          onChange={(event) => setName(event.target.value)}
        />
        <BoxProblem id="new-name" words={needed.words("new-name")} />
      </div>
      <div className="grid gap-2">
        <FieldLabel htmlFor="new-color">Colour</FieldLabel>
        <Select value={color} disabled={saving} onValueChange={(next) => setColor(readListingTypeColor(next))}>
          <SelectTrigger id="new-color" className="w-full">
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
