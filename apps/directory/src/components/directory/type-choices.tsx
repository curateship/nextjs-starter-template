import { ListingTypeChip } from "@/components/directory/listing-type-chip"
import type { Choice } from "@/components/shared/choice-list"
import type { ListFilter } from "@/components/shared/list-filters"
import type { ChoiceChange } from "@/components/shared/picked-value"
import { NoneCell } from "@/components/shared/table-cells"
import { NewChoice, type NewRecordForm } from "@/components/shared/three-panel/new-record"
import { type ListingType, NO_KIND } from "@/lib/directory/listing-types"

/**
 * A type wherever it is picked: a cell, a right-click, Filter, Select and a New
 * box, each in the type's own colour (Tyler's polish pick, 1 Jan 2027).
 */

type Kind = Pick<ListingType, "id" | "name" | "color">

export const typeChoices = (kinds: readonly Kind[]): Choice[] =>
  kinds.map((kind) => ({ value: kind.id, label: <ListingTypeChip small type={kind} />, text: kind.name }))

/** A type as a column draws it. */
export const TypeValue = ({ type }: { type: Pick<Kind, "name" | "color"> | null | undefined }) =>
  type ? <ListingTypeChip small type={type} /> : <NoneCell />

/** The Type cell of a row. A type that isn't there yet is made from its search box, and set. */
export function typeChange({
  of,
  kindId,
  kinds,
  onPick,
  onMake,
}: {
  /** The record's name. */
  of: string
  kindId: string | null
  kinds: readonly Kind[]
  onPick: (kindId: string | null) => Promise<unknown>
  /** Makes a type with this name and gives it to the record. */
  onMake: (name: string) => Promise<unknown>
}): ChoiceChange {
  return {
    label: `Type of ${of}`,
    value: kindId ?? "",
    options: kinds.length ? [{ value: "", label: NO_KIND }, ...typeChoices(kinds)] : [],
    empty: "There are no types yet. Type a name to make one.",
    make: { noun: "type", onMake },
    onPick: (next) => onPick(next || null),
    children: (id) => <TypeValue type={kinds.find((kind) => kind.id === id)} />,
  }
}

/** Filter's Type. */
export function typeFilter(id: string, kinds: readonly Kind[], value: string | undefined, onPick: (kind: string | undefined) => void): ListFilter {
  return { id, label: "Type", all: "All types", value, options: typeChoices(kinds), onPick }
}

/**
 * The type a New box starts with, when the list is filtered to one, or what is
 * made would be missing from the list it was made in (Tyler's polish pick,
 * 1 Jan 2027). Nothing where the list has no such filter.
 */
export function NewType<Values extends { kindId: string }>({ form, kinds, filtered }: { form: NewRecordForm<Values>; kinds: readonly Kind[]; filtered: string | undefined }) {
  if (!filtered) return null
  return (
    <NewChoice
      form={form}
      name={"kindId" as Extract<keyof Values, string>}
      label="Type"
      hint="The one the list is filtered to."
      options={typeChoices(kinds)}
    />
  )
}
