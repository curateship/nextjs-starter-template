import * as React from "react"
import { Loader2Icon, PlusIcon, Trash2Icon } from "lucide-react"

import { RealEstateTextField } from "@/components/real-estate/real-estate-form-fields"
import { FormDropdown, WIDE_DROPDOWN } from "@/components/shared/clicked-dropdown"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { DatePicker } from "@/components/ui/date-picker"
import { DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { FieldLabel } from "@/components/ui/field-label"
import { FormDialog } from "@/components/ui/form-dialog"
import { Label } from "@/components/ui/label"
import { dayForPicker, dayFromPicker } from "@/lib/events/picker-day"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { readBaths, readBeds, readSize } from "@/lib/real-estate/real-estate-draft"
import {
  priceAmountText,
  readPriceAmount,
  REAL_ESTATE_UNIT_NAME_MAX,
  REAL_ESTATE_UNITS_MAX,
  type RealEstateUnit,
} from "@/lib/real-estate/real-estate-fields"
import type { RealEstateUnitInput } from "@/lib/real-estate/real-estate-input"
import { showErrorToast } from "@/lib/toast/error-toast"

/** One unit as it is being typed: its numbers as the words in their boxes. */
type UnitDraft = {
  /** Stays the same while the row is typed in, so the boxes keep their place. */
  key: string
  id?: string
  name: string
  rent: string
  beds: string
  baths: string
  size: string
  freeFrom: string | null
  rented: boolean
}

const numberText = (value: number | null) => (value === null ? "" : String(value))

const draftOf = (unit: RealEstateUnit): UnitDraft => ({
  key: unit.id,
  id: unit.id,
  name: unit.name,
  rent: priceAmountText(unit.rentCents),
  beds: numberText(unit.beds),
  baths: numberText(unit.baths),
  size: numberText(unit.sizeSqft),
  freeFrom: unit.freeFrom,
  rented: unit.rented,
})

/** A unit's typed boxes, in the order its card shows them. */
const UNIT_BOXES = ["name", "rent", "beds", "baths", "size"] as const
type UnitBox = (typeof UNIT_BOXES)[number]

function readRent(typed: string): number {
  const rentCents = readPriceAmount(typed)
  if (rentCents === null) throw new Error("Add the rent.")
  return rentCents
}

function readName(typed: string): string {
  const name = typed.trim()
  if (!name) throw new Error("Give it a name or a number.")
  return name
}

/** What the server is sent for one typed unit, or what is wrong with each of its boxes. */
function readUnit(unit: UnitDraft): { unit: RealEstateUnitInput | null; wrong: Partial<Record<UnitBox, string>> } {
  const wrong: Partial<Record<UnitBox, string>> = {}
  const read = <Value,>(box: UnitBox, reader: (typed: string) => Value): Value | null => {
    try {
      return reader(unit[box])
    } catch (error) {
      wrong[box] = (error as Error).message
      return null
    }
  }
  const name = read("name", readName)
  const rentCents = read("rent", readRent)
  const beds = read("beds", readBeds)
  const baths = read("baths", readBaths)
  const sizeSqft = read("size", readSize)
  if (name === null || rentCents === null || Object.keys(wrong).length) return { unit: null, wrong }
  return {
    unit: { id: unit.id, name, rentCents, beds, baths, sizeSqft, freeFrom: unit.freeFrom, rented: unit.rented },
    wrong,
  }
}

/** "Unit 204", or "Unit 2" for the second one while it has no name. */
const unitName = (unit: UnitDraft, index: number) => `Unit ${unit.name.trim() || index + 1}`

type UnitsProps = {
  /** The property's title, for the heading. */
  title: string
  units: RealEstateUnit[]
  message: (error: unknown) => string
  onClose: () => void
  onSave: (units: RealEstateUnitInput[]) => Promise<void>
}

/**
 * A building's units (task real-estate/01, Part 8): a building for rent is one
 * property with its units under it. Each unit has its own rent, rooms, size,
 * the day it is free, and whether it is rented. The list is saved whole with
 * Save changes, and the building's rent on the site becomes its cheapest free
 * unit's.
 */
function useUnitsForm({ units, message, onSave }: UnitsProps) {
  const [rows, setRows] = React.useState<UnitDraft[]>(() => units.map(draftOf))
  const [made, setMade] = React.useState(0)
  /** The units a refused Save read, so a box says what is wrong until it is put right, and a unit added after it starts clean. */
  const [checked, setChecked] = React.useState<ReadonlySet<string>>(new Set())
  const [run, busy] = useAsyncAction(message)
  const dirty = JSON.stringify(rows) !== JSON.stringify(units.map(draftOf))

  const change = (key: string, patch: Partial<UnitDraft>) =>
    setRows((current) => current.map((row) => (row.key === key ? { ...row, ...patch } : row)))
  // A building's units are mostly alike, so a new one starts with the last one's rooms and size.
  const add = () => {
    setRows((current) => {
      const { beds = "", baths = "", size = "" } = current.at(-1) ?? {}
      return [...current, { key: `new-${made}`, name: "", rent: "", beds, baths, size, freeFrom: null, rented: false }]
    })
    setMade((count) => count + 1)
  }
  // The new unit's name takes the cursor as soon as its card is there.
  React.useEffect(() => {
    if (made) document.getElementById(`property-unit-new-${made - 1}-name`)?.focus()
  }, [made])

  const save = () => {
    const ready: RealEstateUnitInput[] = []
    // Checked before the save starts, while the boxes can still take the cursor.
    for (const [index, row] of rows.entries()) {
      const { unit, wrong } = readUnit(row)
      if (unit) {
        ready.push(unit)
        continue
      }
      const box = UNIT_BOXES.find((each) => wrong[each])!
      setChecked(new Set(rows.map((each) => each.key)))
      document.getElementById(`property-unit-${row.key}-${box}`)?.focus()
      showErrorToast(`${unitName(row, index)}: ${wrong[box]}`)
      return
    }
    void run(() => onSave(ready))
  }

  const body = (
    <div className="grid gap-6">
        {rows.length === 0 ? <p className="text-sm text-muted-foreground">No units yet. Add the first one.</p> : null}
        {rows.map((row, index) => {
          const id = `property-unit-${row.key}`
          const wrong = checked.has(row.key) ? readUnit(row).wrong : {}
          return (
            <Card key={row.key} size="sm">
              <CardHeader>
                <CardTitle className="wrap-anywhere">{unitName(row, index)}</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <RealEstateTextField
                    id={`${id}-name`}
                    label="Name or number"
                    maxLength={REAL_ESTATE_UNIT_NAME_MAX}
                    placeholder="204"
                    value={row.name}
                    problem={wrong.name}
                    disabled={busy}
                    onChange={(name) => change(row.key, { name })}
                  />
                  <RealEstateTextField
                    id={`${id}-rent`}
                    label="Rent"
                    hint="For one month, in dollars."
                    inputMode="decimal"
                    maxLength={16}
                    placeholder="2100"
                    value={row.rent}
                    problem={wrong.rent}
                    disabled={busy}
                    onChange={(rent) => change(row.key, { rent })}
                  />
                </div>
                <div className="grid gap-4 sm:grid-cols-3">
                  <RealEstateTextField
                    id={`${id}-beds`}
                    label="Beds"
                    hint="0 is a studio."
                    inputMode="numeric"
                    maxLength={6}
                    value={row.beds}
                    problem={wrong.beds}
                    disabled={busy}
                    onChange={(beds) => change(row.key, { beds })}
                  />
                  <RealEstateTextField
                    id={`${id}-baths`}
                    label="Baths"
                    hint="A half counts, such as 1.5."
                    inputMode="decimal"
                    maxLength={4}
                    value={row.baths}
                    problem={wrong.baths}
                    disabled={busy}
                    onChange={(baths) => change(row.key, { baths })}
                  />
                  <RealEstateTextField
                    id={`${id}-size`}
                    label="Size"
                    hint="In square feet."
                    inputMode="numeric"
                    maxLength={10}
                    value={row.size}
                    problem={wrong.size}
                    disabled={busy}
                    onChange={(size) => change(row.key, { size })}
                  />
                </div>
                <div className="grid gap-2">
                  <FieldLabel htmlFor={`${id}-free`} hint={'A day that has come reads "Now" on the site.'}>
                    Free from
                  </FieldLabel>
                  <DatePicker
                    id={`${id}-free`}
                    value={dayForPicker(row.freeFrom ?? "")}
                    disabled={busy}
                    onChange={(day) => change(row.key, { freeFrom: dayFromPicker(day) || null })}
                  />
                </div>
                <div className="flex items-center gap-2">
                  <Checkbox
                    id={`${id}-rented`}
                    checked={row.rented}
                    disabled={busy}
                    onCheckedChange={(next) => change(row.key, { rented: next === true })}
                  />
                  <Label htmlFor={`${id}-rented`} className="font-normal">
                    Rented
                  </Label>
                </div>
                <div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={busy}
                    onClick={() => setRows((current) => current.filter((each) => each.key !== row.key))}
                  >
                    <Trash2Icon className="size-4" />
                    Remove unit
                  </Button>
                </div>
              </CardContent>
            </Card>
          )
        })}
        {rows.length < REAL_ESTATE_UNITS_MAX ? (
          <div>
            <Button type="button" variant="outline" disabled={busy} onClick={add}>
              <PlusIcon className="size-4" />
              Add a unit
            </Button>
          </div>
        ) : null}
    </div>
  )
  return { body, dirty, busy, save }
}

const WHAT = "A building is one property with its units under it. Its rent on the site is its cheapest free unit."

/** For the agent who posted it, over the window they post in. */
export function RealEstateUnitsDialog({ open, ...props }: UnitsProps & { open: boolean }) {
  const { body, dirty, busy, save } = useUnitsForm(props)
  return (
    <FormDialog open={open} dirty={dirty} busy={busy} onClose={props.onClose}>
      {(requestClose) => (
        <DialogContent variant="admin">
          <DialogHeader>
            <DialogTitle>Units at {props.title}</DialogTitle>
            <DialogDescription>{WHAT}</DialogDescription>
          </DialogHeader>
          <form
            className="flex min-h-0 flex-1 flex-col"
            onSubmit={(event) => {
              event.preventDefault()
              save()
            }}
          >
            <DialogBody>{body}</DialogBody>
            <DialogFooter>
              <Button type="button" variant="outline" disabled={busy} onClick={requestClose}>
                Cancel
              </Button>
              <Button type="submit" disabled={busy}>
                {busy ? <Loader2Icon className="size-4 animate-spin" /> : null}
                Save changes
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      )}
    </FormDialog>
  )
}

/** The same on the dashboard, where forms drop from the line that was clicked. */
export function RealEstateUnitsDropdown(props: UnitsProps) {
  const { body, dirty, busy, save } = useUnitsForm(props)
  return (
    <FormDropdown
      open
      title={`Units at ${props.title}`}
      tip={WHAT}
      width={WIDE_DROPDOWN}
      dirty={dirty}
      busy={busy}
      submitLabel="Save changes"
      onSubmit={save}
      onClose={props.onClose}
    >
      {body}
    </FormDropdown>
  )
}
