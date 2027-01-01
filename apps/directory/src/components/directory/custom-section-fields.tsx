import { PlusIcon, XIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { DisabledReason } from "@/components/ui/disabled-reason"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  CUSTOM_FIELD_LABEL_MAX,
  CUSTOM_FIELD_TYPE_LABELS,
  CUSTOM_FIELD_TYPES,
  CUSTOM_SIMPLE_FIELD_TYPES,
  MAX_CUSTOM_OPTIONS,
  MAX_CUSTOM_REPEATER_FIELDS,
  canFilterByType,
  canShowOnCard,
  type CustomField,
  type CustomFieldForKey,
  type CustomFieldOption,
  type CustomFieldType,
  type CustomSimpleField,
  type CustomSimpleFieldType,
} from "@/lib/directory/custom-fields"
import { choiceProblems } from "@/lib/directory/custom-fields-draft"
import { CharacterCount } from "@/components/shared/character-count"

/**
 * The settings of a site's own fields, edited in place in their section's
 * record (`listings-dashboard/records/custom-section-record.tsx`). Each field
 * is a row there, and its settings drop from it.
 */

export function newField(): CustomSimpleField {
  // No key: a field the server has not seen has not been filed under one yet,
  // and letting the server make it is what keeps the two from disagreeing.
  return {
    // Saved with the field, so it has to be its own on every visit.
    id: crypto.randomUUID(),
    key: "",
    label: "",
    type: "text",
    options: [],
    filter: false,
  }
}

function newOption(): CustomFieldOption {
  return { id: crypto.randomUUID(), label: "", value: "" }
}

/** What a field's row says under its name: "Choice, 3 · Filter". */
export function fieldLine(field: CustomField): string {
  const parts = field.type === "repeater" ? field.fields : field.type === "select" ? field.options : null
  return [
    parts?.length ? `${CUSTOM_FIELD_TYPE_LABELS[field.type]}, ${parts.length}` : CUSTOM_FIELD_TYPE_LABELS[field.type],
    field.type !== "repeater" && field.filter ? "Filter" : "",
    field.type !== "repeater" && field.card ? "On the card" : "",
  ]
    .filter(Boolean)
    .join(" · ")
}

/** One field's settings, in the box that drops from its row. */
export function FieldBox({
  field,
  filterHint,
  audience,
  onChange,
}: {
  field: CustomField
  /**
   * What "Use as a filter" narrows, in the words of whose field this is, or
   * null where it is not offered. A listing's fields filter the directory and
   * a property's the Real estate page; an event's and a job's filter nothing.
   */
  filterHint: string | null
  /** Who the field can be for: "For" and "Show on the card" (task people/01, Parts 7 and 21; city-tracker/01, Part 6). */
  audience?: FieldAudience
  onChange: (patch: Partial<CustomField>) => void
}) {
  const labelId = `custom-field-label-${field.id}`
  const typeId = `custom-field-type-${field.id}`
  const filterId = `custom-field-filter-${field.id}`
  return (
    <>
      <div className="grid gap-2">
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor={labelId}>Field name</Label>
          <CharacterCount value={field.label} max={CUSTOM_FIELD_LABEL_MAX} />
        </div>
        <Input
          id={labelId}
          autoFocus
          value={field.label}
          maxLength={CUSTOM_FIELD_LABEL_MAX}
          placeholder="Grape"
          aria-invalid={field.label.trim() === "" ? true : undefined}
          onChange={(event) => onChange({ label: event.target.value })}
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor={typeId}>Type</Label>
        <Select value={field.type} onValueChange={(value) => onChange(patchForType(field, value as CustomFieldType))}>
          <SelectTrigger id={typeId} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {CUSTOM_FIELD_TYPES.map((type) => (
              <SelectItem key={type} value={type}>
                {CUSTOM_FIELD_TYPE_LABELS[type]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {filterHint && field.type !== "repeater" && canFilterByType(field.type) ? (
        <div className="flex items-center gap-2">
          <Checkbox
            id={filterId}
            checked={field.filter}
            onCheckedChange={(checked) => onChange({ filter: checked === true } as Partial<CustomField>)}
          />
          <FieldLabel htmlFor={filterId} hint={filterHint}>
            Use as a filter
          </FieldLabel>
        </div>
      ) : null}
      {audience ? <FieldAudienceChoices field={field} audience={audience} onChange={onChange} /> : null}
      {field.type === "select" ? (
        <OptionsEditor field={field} onChange={(options) => onChange({ options } as Partial<CustomField>)} />
      ) : null}
      {field.type === "repeater" ? (
        <RepeaterEditor field={field} onChange={(rowFields) => onChange({ fields: rowFields } as Partial<CustomField>)} />
      ) : null}
    </>
  )
}

/** The site's roles for a person's field, or its kinds for a City tracker place's. */
export type FieldAudience = { key: CustomFieldForKey; options: { id: string; name: string }[] }

const AUDIENCE_WORDS: Record<CustomFieldForKey, { every: string; gone: string; card: string }> = {
  roles: {
    every: "All roles",
    gone: "Its role was deleted, so nobody has this field now.",
    card: "Under the name, on the card of anybody whose main role this is for. A card has room for one answer.",
  },
  kinds: {
    every: "All types",
    gone: "Its type was deleted, so no place has this field now.",
    card: "On the first line of the card, for every place this is for. A card has room for one answer.",
  },
}

/** Who a field is for, everybody or the ones ticked, and whether the card shows its answer. */
function FieldAudienceChoices({
  field,
  audience: { key, options },
  onChange,
}: {
  field: CustomField
  audience: FieldAudience
  onChange: (patch: Partial<CustomField>) => void
}) {
  const words = AUDIENCE_WORDS[key]
  const picked = field[key]
  const known = picked?.filter((id) => options.some((option) => option.id === id)) ?? []
  const id = `custom-field-for-${field.id}`
  // Everybody leaves the list out. A list with nobody in it would hide the field from everybody.
  const setPicked = (next: string[]) => onChange({ [key]: next.length ? next : undefined })
  return (
    <>
      <div className="grid gap-2">
        <Label id={id}>For</Label>
        <div role="group" aria-labelledby={id} className="flex flex-wrap gap-x-4 gap-y-2">
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={!picked} disabled={!picked} onCheckedChange={() => setPicked([])} />
            {words.every}
          </label>
          {options.map((option) => (
            <label key={option.id} className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={known.includes(option.id)}
                onCheckedChange={(checked) =>
                  setPicked(checked === true ? [...known, option.id] : known.filter((each) => each !== option.id))
                }
              />
              {option.name}
            </label>
          ))}
        </div>
        {picked && !known.length ? (
          <p className="text-xs text-destructive">{words.gone}</p>
        ) : null}
      </div>
      {field.type !== "repeater" && canShowOnCard(field.type) ? (
        <div className="flex items-center gap-2">
          <Checkbox
            id={`custom-field-card-${field.id}`}
            checked={field.card === true}
            onCheckedChange={(checked) => onChange({ card: checked === true ? true : undefined } as Partial<CustomField>)}
          />
          <FieldLabel
            htmlFor={`custom-field-card-${field.id}`}
            hint={words.card}
          >
            Show on the card
          </FieldLabel>
        </div>
      ) : null}
    </>
  )
}

/**
 * Changing a field's kind keeps its name and its key. The parts that only
 * belong to one kind are cleared, because a repeater's rows mean nothing to a
 * number and a choice's options mean nothing to a picture.
 */
function patchForType(
  field: CustomField,
  type: CustomFieldType
): Partial<CustomField> {
  if (type === "repeater") {
    return { type, fields: field.type === "repeater" ? field.fields : [] }
  }
  return {
    type,
    options: type === "select" && field.type === "select" ? field.options : [],
    // Only a yes or no and a choice can be filtered on, so a field turned into
    // anything else stops being a filter rather than keeping a hidden tick.
    filter: canFilterByType(type) && field.type !== "repeater" && field.filter,
    ...(field.type !== "repeater" && field.card && !canShowOnCard(type) ? { card: undefined } : {}),
  } as Partial<CustomField>
}

/** A choice's or a row field's counter, only near the limit: one on every row crowds a narrow panel. */
function NearlyFull({ value }: { value: string }) {
  return CUSTOM_FIELD_LABEL_MAX - value.length <= 20 ? (
    <CharacterCount value={value} max={CUSTOM_FIELD_LABEL_MAX} className="justify-self-end" />
  ) : null
}

function OptionsEditor({
  field,
  onChange,
}: {
  field: CustomSimpleField
  onChange: (options: CustomFieldOption[]) => void
}) {
  const full = field.options.length >= MAX_CUSTOM_OPTIONS
  const problems = choiceProblems(field.options)
  return (
    <div className="grid gap-2">
      <Label>Choices</Label>
      {field.options.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          A choice field with nothing to choose from saves nothing. Add the
          answers to pick from.
        </p>
      ) : null}
      {field.options.map((option, index) => (
        <div key={option.id} className="grid gap-2">
          <div className="flex items-center gap-2">
            <Input
              value={option.label}
              maxLength={CUSTOM_FIELD_LABEL_MAX}
              placeholder="Red"
              aria-label={`Choice ${index + 1}`}
              aria-invalid={problems.has(option.id) || undefined}
              aria-describedby={problems.has(option.id) ? `custom-choice-${option.id}-problem` : undefined}
              onChange={(event) =>
                onChange(
                  field.options.map((entry) =>
                    entry.id === option.id
                      ? { ...entry, label: event.target.value }
                      : entry
                  )
                )
              }
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={`Remove choice ${option.label || index + 1}`}
              onClick={() =>
                onChange(field.options.filter((entry) => entry.id !== option.id))
              }
            >
              <XIcon className="size-4" />
            </Button>
          </div>
          <NearlyFull value={option.label} />
          {problems.has(option.id) ? (
            <p id={`custom-choice-${option.id}-problem`} className="text-xs text-destructive">
              {problems.get(option.id)}
            </p>
          ) : null}
        </div>
      ))}
      <div>
        <DisabledReason
          disabled={full}
          reason={`A choice can offer ${MAX_CUSTOM_OPTIONS} answers.`}
        >
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={full}
            onClick={() => onChange([...field.options, newOption()])}
          >
            <PlusIcon className="size-4" />
            Add choice
          </Button>
        </DisabledReason>
      </div>
    </div>
  )
}

function RepeaterEditor({
  field,
  onChange,
}: {
  field: Extract<CustomField, { type: "repeater" }>
  onChange: (fields: CustomSimpleField[]) => void
}) {
  const full = field.fields.length >= MAX_CUSTOM_REPEATER_FIELDS
  return (
    <div className="grid gap-2">
      <Label>What one row holds</Label>
      {field.fields.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          A repeating field needs at least one thing in a row, such as a class
          name or a time.
        </p>
      ) : null}
      {field.fields.map((rowField, index) => (
        <div key={rowField.id} className="grid gap-2">
          <div className="flex items-center gap-2">
            <Input
              className="min-w-0 flex-1"
              value={rowField.label}
              maxLength={CUSTOM_FIELD_LABEL_MAX}
              placeholder="Class"
              aria-label={`Row field ${index + 1} name`}
              aria-invalid={Boolean(rowField.key) && rowField.label.trim() === "" ? true : undefined}
              onChange={(event) =>
                onChange(
                  field.fields.map((entry) =>
                    entry.id === rowField.id
                      ? { ...entry, label: event.target.value }
                      : entry
                  )
                )
              }
            />
            <div className="flex items-center gap-2">
              <Select
                value={rowField.type}
                onValueChange={(value) =>
                  onChange(
                    field.fields.map((entry) =>
                      entry.id === rowField.id
                        ? {
                            ...entry,
                            type: value as CustomSimpleFieldType,
                            options: value === "select" ? entry.options : [],
                          }
                        : entry
                    )
                  )
                }
              >
                <SelectTrigger
                  className="w-28 shrink-0"
                  aria-label={`Row field ${index + 1} type`}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CUSTOM_SIMPLE_FIELD_TYPES.map((type) => (
                    <SelectItem key={type} value={type}>
                      {CUSTOM_FIELD_TYPE_LABELS[type]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`Remove row field ${rowField.label || index + 1}`}
                onClick={() =>
                  onChange(field.fields.filter((entry) => entry.id !== rowField.id))
                }
              >
                <XIcon className="size-4" />
              </Button>
            </div>
          </div>
          <NearlyFull value={rowField.label} />
        </div>
      ))}
      <div>
        <DisabledReason
          disabled={full}
          reason={`A row holds ${MAX_CUSTOM_REPEATER_FIELDS} things. Remove one before adding another.`}
        >
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={full}
            onClick={() => onChange([...field.fields, newField()])}
          >
            <PlusIcon className="size-4" />
            Add to a row
          </Button>
        </DisabledReason>
      </div>
    </div>
  )
}
