import { CharacterCount } from "@/components/shared/character-count"
import { Checkbox } from "@/components/ui/checkbox"
import { DatePicker } from "@/components/ui/date-picker"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { dayForPicker, dayFromPicker } from "@/lib/events/picker-day"
import type { RealEstateDraft } from "@/lib/real-estate/real-estate-draft"
import {
  addressWithoutNumber,
  REAL_ESTATE_EMAIL_MAX,
  REAL_ESTATE_VIDEO_MAX,
  RENT_INCLUDE_LABELS,
  RENT_INCLUDES,
  readRentIncludes,
} from "@/lib/real-estate/real-estate-fields"

/**
 * The boxes a property's lines open, drawn once for the open property on the
 * dashboard and for a poster's window (task real-estate/01, Parts 1, 2 and 5).
 */

export type RealEstateFieldsProps = {
  /** Unique on the page: "property", "owner-property". */
  idPrefix: string
  draft: RealEstateDraft
  update: (patch: Partial<RealEstateDraft>) => void
  disabled?: boolean
}

/** What is wrong with what was typed, under its box. */
export function Problem({ id, words }: { id: string; words?: string }) {
  return words ? (
    <p id={`${id}-problem`} role="status" className="text-xs text-destructive">
      {words}
    </p>
  ) : null
}

/**
 * One typed box with its name, a hint beside the name, and what is wrong with
 * it underneath. A box of words says how much room is left. A box for a
 * number doesn't: it is short, and its own rule is what stops it.
 */
export function RealEstateTextField({
  id,
  label,
  hint,
  value,
  placeholder,
  inputMode,
  maxLength,
  type,
  problem,
  disabled,
  onChange,
}: {
  id: string
  label: string
  hint?: string
  value: string
  placeholder?: string
  inputMode?: "decimal" | "numeric" | "email" | "url"
  maxLength?: number
  type?: "email" | "url"
  problem?: string
  disabled?: boolean
  onChange: (value: string) => void
}) {
  const holdsNumber = inputMode === "numeric" || inputMode === "decimal"
  const name = (
    <FieldLabel htmlFor={id} hint={hint}>
      {label}
    </FieldLabel>
  )
  return (
    <div className="grid content-start gap-2">
      {maxLength && !holdsNumber ? (
        <div className="flex items-center justify-between gap-2">
          {name}
          <CharacterCount value={value} max={maxLength} />
        </div>
      ) : (
        name
      )}
      <Input
        id={id}
        type={type}
        inputMode={inputMode}
        maxLength={maxLength}
        placeholder={placeholder}
        value={value}
        disabled={disabled}
        aria-invalid={Boolean(problem)}
        aria-describedby={problem ? `${id}-problem` : undefined}
        onChange={(event) => onChange(event.target.value)}
      />
      <Problem id={id} words={problem} />
    </div>
  )
}

const NONE = "none"

/** One choice from a short list, with a named "none" where it may be left open. */
export function RealEstateSelect<Value extends string>({
  id,
  label,
  hint,
  value,
  options,
  none,
  problem,
  disabled,
  onChange,
}: {
  id: string
  label: string
  hint?: string
  value: Value | null
  options: readonly { value: Value; label: string }[]
  /** What leaving it open is called, such as "Not said". Left out, one has to be picked. */
  none?: string
  problem?: string
  disabled?: boolean
  onChange: (value: Value | null) => void
}) {
  return (
    <div className="grid content-start gap-2">
      <FieldLabel htmlFor={id} hint={hint}>
        {label}
      </FieldLabel>
      <Select
        value={value ?? NONE}
        disabled={disabled}
        onValueChange={(next) => onChange(options.find((option) => option.value === next)?.value ?? null)}
      >
        <SelectTrigger
          id={id}
          className="w-full"
          aria-invalid={Boolean(problem)}
          aria-describedby={problem ? `${id}-problem` : undefined}
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {none || value === null ? <SelectItem value={NONE}>{none ?? "Pick one"}</SelectItem> : null}
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Problem id={id} words={problem} />
    </div>
  )
}

/** A tick with its words beside it, and why it is needed underneath. */
export function RealEstateTick({
  id,
  label,
  checked,
  problem,
  disabled,
  onChange,
}: {
  id: string
  label: string
  checked: boolean
  problem?: string
  disabled?: boolean
  onChange: (checked: boolean) => void
}) {
  const tick = (
    <div className="flex items-center gap-2">
      <Checkbox
        id={id}
        checked={checked}
        disabled={disabled}
        aria-invalid={problem ? true : undefined}
        aria-describedby={problem ? `${id}-problem` : undefined}
        onCheckedChange={(next) => onChange(next === true)}
      />
      <Label htmlFor={id} className="font-normal">
        {label}
      </Label>
    </div>
  )
  return problem ? (
    <div className="grid gap-2">
      {tick}
      <Problem id={id} words={problem} />
    </div>
  ) : (
    tick
  )
}

/**
 * Which neighbourhood a property is in, and whether its exact address is
 * kept off the site (task real-estate/01, Parts 18 and 19). The same two
 * boxes for an admin, an agent and somebody on the Post a property page.
 */
export function RealEstateWhereFields({
  idPrefix,
  draft,
  update,
  disabled,
  neighbourhoods,
}: RealEstateFieldsProps & { neighbourhoods: readonly { id: string; name: string }[] }) {
  return (
    <>
      {neighbourhoods.length ? (
        <RealEstateSelect
          id={`${idPrefix}-neighbourhood`}
          label="Neighbourhood"
          hint="Left as Not said, it is filled in from the street address when the map knows the area."
          value={draft.neighbourhoodId}
          options={neighbourhoods.map((each) => ({ value: each.id, label: each.name }))}
          none="Not said"
          disabled={disabled}
          onChange={(neighbourhoodId) => update({ neighbourhoodId })}
        />
      ) : null}
      <div className="grid gap-1">
        <RealEstateTick
          id={`${idPrefix}-hide-address`}
          label="Hide the exact address"
          checked={draft.hideAddress}
          disabled={disabled}
          onChange={(hideAddress) => update({ hideAddress })}
        />
        <p className="text-xs text-muted-foreground">
          {draft.hideAddress && draft.address.trim()
            ? // What they will read, so a number the rule did not find is seen before it is sent.
              `Visitors see "${addressWithoutNumber(draft.address)}" and a circle on the map near it, never the door.`
            : "Visitors see the street with no number and a circle on the map near it, never the door."}
        </p>
      </div>
    </>
  )
}

/** The asking price, or the rent for one month. */
export function RealEstatePriceField({ idPrefix, draft, update, disabled, problem }: RealEstateFieldsProps & { problem?: string }) {
  const rent = draft.deal === "rent"
  return (
    <RealEstateTextField
      id={`${idPrefix}-price`}
      label={rent ? "Rent" : "Price"}
      hint={rent ? "For one month, in dollars." : "The asking price, in dollars."}
      inputMode="decimal"
      maxLength={16}
      placeholder={rent ? "2400" : "899000"}
      value={draft.price}
      problem={problem}
      disabled={disabled}
      onChange={(price) => update({ price })}
    />
  )
}

/** The day a rental is free. A day that has passed reads "Now" on the site. */
export function RealEstateFreeFromField({ idPrefix, draft, update, disabled }: RealEstateFieldsProps) {
  return (
    <div className="grid gap-2">
      <FieldLabel htmlFor={`${idPrefix}-free-from`} hint={'A day that has come reads "Now" on the site. Clear it when nobody has said.'}>
        Free from
      </FieldLabel>
      <DatePicker
        id={`${idPrefix}-free-from`}
        value={dayForPicker(draft.freeFrom ?? "")}
        disabled={disabled}
        onChange={(day) => update({ freeFrom: dayFromPicker(day) || null })}
      />
    </div>
  )
}

/** A number of months, or month to month, never both. */
export function RealEstateLeaseFields({ idPrefix, draft, update, disabled, problem }: RealEstateFieldsProps & { problem?: string }) {
  return (
    <div className="grid gap-4">
      {draft.leaseMonthly ? null : (
        <RealEstateTextField
          id={`${idPrefix}-lease`}
          label="Lease, in months"
          inputMode="numeric"
          maxLength={3}
          placeholder="12"
          value={draft.lease}
          problem={problem}
          disabled={disabled}
          onChange={(lease) => update({ lease })}
        />
      )}
      <RealEstateTick
        id={`${idPrefix}-lease-monthly`}
        label="Month to month"
        checked={draft.leaseMonthly}
        disabled={disabled}
        onChange={(leaseMonthly) => update(leaseMonthly ? { leaseMonthly, lease: "" } : { leaseMonthly })}
      />
    </div>
  )
}

/** What the rent includes, a tick each. */
export function RealEstateIncludesTicks({ idPrefix, draft, update, disabled }: RealEstateFieldsProps) {
  return (
    <div role="group" aria-label="Rent includes" className="grid gap-3">
      {RENT_INCLUDES.map((item) => (
        <RealEstateTick
          key={item}
          id={`${idPrefix}-includes-${item}`}
          label={RENT_INCLUDE_LABELS[item]}
          checked={draft.includes.includes(item)}
          disabled={disabled}
          onChange={(on) =>
            update({ includes: readRentIncludes(on ? [...draft.includes, item] : draft.includes.filter((each) => each !== item)) })
          }
        />
      ))}
    </div>
  )
}

/** One link to a video tour. */
export function RealEstateVideoField({ idPrefix, draft, update, disabled, problem }: RealEstateFieldsProps & { problem?: string }) {
  return (
    <RealEstateTextField
      id={`${idPrefix}-video`}
      label="Video tour"
      hint="A YouTube, TikTok or Instagram link. It plays on the property's page."
      type="url"
      inputMode="url"
      maxLength={REAL_ESTATE_VIDEO_MAX}
      placeholder="https://www.youtube.com/watch?v=…"
      value={draft.videoUrl}
      problem={problem}
      disabled={disabled}
      onChange={(videoUrl) => update({ videoUrl })}
    />
  )
}

/** Where enquiries go. No visitor ever sees it. */
export function RealEstateEnquiryEmailField({ idPrefix, draft, update, disabled, problem }: RealEstateFieldsProps & { problem?: string }) {
  return (
    <RealEstateTextField
      id={`${idPrefix}-enquiry-email`}
      label="Enquiries go to"
      hint="Visitors never see this address. The site sends their questions to it."
      type="email"
      inputMode="email"
      maxLength={REAL_ESTATE_EMAIL_MAX}
      placeholder="agent@example.com"
      value={draft.enquiryEmail}
      problem={problem}
      disabled={disabled}
      onChange={(enquiryEmail) => update({ enquiryEmail })}
    />
  )
}
