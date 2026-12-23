import * as React from "react"
import { Building2Icon } from "lucide-react"

import { CustomFieldControl } from "@/components/directory/listing-custom-fields"
import {
  RealEstateFreeFromField,
  RealEstateIncludesTicks,
  RealEstateLeaseFields,
  RealEstatePriceField,
  RealEstateSelect,
  RealEstateTextField,
  RealEstateTick,
  RealEstateVideoField,
  RealEstateWhereFields,
} from "@/components/real-estate/real-estate-form-fields"
import { RealEstateWriteUpField } from "@/components/real-estate/real-estate-write-up-field"
import { CharacterCount } from "@/components/shared/character-count"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import type { CustomSection } from "@/lib/directory/custom-fields"
import { plural } from "@/lib/format/plural"
import type { RealEstateDraft, RealEstateDraftField } from "@/lib/real-estate/real-estate-draft"
import {
  DEAL_LABELS,
  DEALS,
  emptyRentalDetails,
  PRICE_MISSING,
  REAL_ESTATE_ADDRESS_MAX,
  REAL_ESTATE_TITLE_MAX,
  REAL_ESTATE_UNIT_MAX,
  type Deal,
} from "@/lib/real-estate/real-estate-fields"

const YES_NO = [
  { value: "yes", label: "Yes" },
  { value: "no", label: "No" },
] as const
const yesNoPicked = (value: boolean | null) => (value === null ? null : value ? "yes" : "no")
const readYesNo = (picked: "yes" | "no" | null) => (picked === null ? null : picked === "yes")

/** One card of a poster's form. */
export function PosterCard({
  title,
  size,
  children,
}: {
  title: string
  size?: "default" | "sm"
  children: React.ReactNode
}) {
  return (
    <Card size={size}>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">{children}</CardContent>
    </Card>
  )
}

/**
 * The cards every poster fills in, whoever they are (task real-estate/01,
 * Parts 10 and 13): the property, its price or rent, its rooms, where it is,
 * its photos and the site's own fields. An agent's window and the Post a
 * property page both draw these, and each adds its own card about the poster
 * as `children`.
 */
export function RealEstatePosterCards({
  idPrefix,
  draft,
  update,
  kinds,
  neighbourhoods,
  sections,
  disabled,
  tried,
  problem,
  size,
  deals = DEALS,
  units,
  photos,
  children,
}: {
  idPrefix: string
  draft: RealEstateDraft
  update: (patch: Partial<RealEstateDraft>) => void
  kinds: readonly { id: string; name: string }[]
  /** The site's neighbourhoods. A site with none has no Neighbourhood box. */
  neighbourhoods: readonly { id: string; name: string }[]
  sections: CustomSection[]
  disabled: boolean
  /** Send was clicked, so what is missing is marked. */
  tried: boolean
  /** The typed box that cannot be read yet, and why. */
  problem: { field: RealEstateDraftField; words: string } | null
  size?: "default" | "sm"
  /** The ones this poster may pick. The form for anyone offers only those the site has a price for. */
  deals?: readonly Deal[]
  /** Where a poster can list a building's units: how many it has, and what opens them. */
  units?: { count: number; onOpen: () => void }
  /** The photos' own boxes: the media library's rows for an agent, a file picker for anyone else. */
  photos: React.ReactNode
  children?: React.ReactNode
}) {
  const fields = { idPrefix, draft, update, disabled }
  const wrong = (field: RealEstateDraftField) => (problem?.field === field ? problem.words : undefined)
  const rent = draft.deal === "rent"
  /** A building for rent: its rent, rooms and free days are its units'. */
  const building = rent && (units?.count ?? 0) > 0
  const { customValues } = draft
  return (
    <>
      <PosterCard title="The property" size={size}>
        <div className="grid gap-2">
          <div className="flex items-center justify-between gap-2">
            <FieldLabel htmlFor={`${idPrefix}-title`}>Title</FieldLabel>
            <CharacterCount value={draft.title} max={REAL_ESTATE_TITLE_MAX} />
          </div>
          <Input
            id={`${idPrefix}-title`}
            maxLength={REAL_ESTATE_TITLE_MAX}
            placeholder="Brick semi on a quiet street"
            value={draft.title}
            disabled={disabled}
            aria-invalid={tried && !draft.title.trim()}
            onChange={(event) => update({ title: event.target.value })}
          />
          {tried && !draft.title.trim() ? (
            <p role="status" className="text-xs text-destructive">
              Give the property a title.
            </p>
          ) : null}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {building || deals.length < 2 ? null : (
            <RealEstateSelect
              id={`${idPrefix}-deal`}
              label="For sale or for rent"
              value={draft.deal}
              options={deals.map((deal) => ({ value: deal, label: DEAL_LABELS[deal] }))}
              disabled={disabled}
              onChange={(deal) => {
                if (!deal) return
                // A sale has no rental answers, so none stay behind to show on its page.
                update(deal === "sale" ? { deal, ...emptyRentalDetails(), lease: "" } : { deal })
              }}
            />
          )}
          {kinds.length ? (
            <RealEstateSelect
              id={`${idPrefix}-kind`}
              label="Kind"
              value={draft.kindId}
              options={kinds.map((kind) => ({ value: kind.id, label: kind.name }))}
              none="Not said"
              disabled={disabled}
              onChange={(kindId) => update({ kindId })}
            />
          ) : null}
        </div>
        <RealEstateWriteUpField
          id={`${idPrefix}-write-up`}
          rows={7}
          value={draft.description}
          disabled={disabled}
          onChange={(description) => update({ description })}
        />
      </PosterCard>

      <PosterCard title={rent ? "Rent" : "Price"} size={size}>
        {building ? (
          <p className="text-sm text-muted-foreground">
            A building's rent on the site is its cheapest free unit's.
          </p>
        ) : (
          <RealEstatePriceField
            {...fields}
            problem={wrong("price") ?? (tried && !draft.price.trim() ? PRICE_MISSING : undefined)}
          />
        )}
        {rent && units ? (
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" disabled={disabled} onClick={units.onOpen}>
              <Building2Icon />
              {units.count ? `${units.count} ${plural(units.count, "unit")}` : "Add units"}
            </Button>
            <span className="text-xs text-muted-foreground">
              For a building with more than one unit to rent. Each has its own rent and rooms.
            </span>
          </div>
        ) : null}
        {rent ? (
          <>
            {building ? null : <RealEstateFreeFromField {...fields} />}
            <RealEstateLeaseFields {...fields} problem={wrong("lease")} />
            <div className="grid gap-4 sm:grid-cols-2">
              <RealEstateSelect
                id={`${idPrefix}-furnished`}
                label="Furnished"
                value={yesNoPicked(draft.furnished)}
                options={YES_NO}
                none="Not said"
                disabled={disabled}
                onChange={(picked) => update({ furnished: readYesNo(picked) })}
              />
              <RealEstateSelect
                id={`${idPrefix}-pets`}
                label="Pets"
                value={yesNoPicked(draft.pets)}
                options={YES_NO}
                none="Not said"
                disabled={disabled}
                onChange={(picked) => update({ pets: readYesNo(picked) })}
              />
            </div>
            <div className="grid gap-2">
              <span className="text-sm font-medium">Rent includes</span>
              <RealEstateIncludesTicks {...fields} />
            </div>
            <div className="grid gap-1">
              <RealEstateTick
                id={`${idPrefix}-applications`}
                label="Take rental applications"
                checked={draft.applicationsOn}
                disabled={disabled}
                onChange={(applicationsOn) => update({ applicationsOn })}
              />
              <p className="text-xs text-muted-foreground">
                The page gets an Apply to rent form. Nothing checks the files people send for viruses, so open them with
                care.
              </p>
            </div>
          </>
        ) : null}
      </PosterCard>

      {building ? null : (
        <PosterCard title="Rooms and size" size={size}>
          <div className="grid gap-4 sm:grid-cols-3">
            <RealEstateTextField
              id={`${idPrefix}-beds`}
              label="Beds"
              hint="Leave it empty for land or a shop. 0 is a studio."
              inputMode="numeric"
              maxLength={6}
              value={draft.beds}
              problem={wrong("beds")}
              disabled={disabled}
              onChange={(beds) => update({ beds })}
            />
            <RealEstateTextField
              id={`${idPrefix}-baths`}
              label="Baths"
              hint="A half counts, such as 2.5."
              inputMode="decimal"
              maxLength={4}
              value={draft.baths}
              problem={wrong("baths")}
              disabled={disabled}
              onChange={(baths) => update({ baths })}
            />
            <RealEstateTextField
              id={`${idPrefix}-size`}
              label="Size"
              hint="In square feet."
              inputMode="numeric"
              maxLength={10}
              value={draft.size}
              problem={wrong("size")}
              disabled={disabled}
              onChange={(size) => update({ size })}
            />
          </div>
        </PosterCard>
      )}

      <PosterCard title="Where it is" size={size}>
        <RealEstateTextField
          id={`${idPrefix}-address`}
          label="Street address"
          hint="End it with the city, the province and the postal code, so the map finds the right street."
          maxLength={REAL_ESTATE_ADDRESS_MAX}
          placeholder="48 Sample Ave, Toronto, ON M6J 1G3"
          value={draft.address}
          problem={tried && !draft.address.trim() ? "Add the street address, so people know where it is." : undefined}
          disabled={disabled}
          onChange={(address) => update({ address })}
        />
        <RealEstateTextField
          id={`${idPrefix}-unit`}
          label="Unit"
          maxLength={REAL_ESTATE_UNIT_MAX}
          placeholder="3"
          value={draft.unit}
          disabled={disabled}
          onChange={(unit) => update({ unit })}
        />
        <RealEstateWhereFields {...fields} neighbourhoods={neighbourhoods} />
      </PosterCard>

      <PosterCard title="Photos and video" size={size}>
        {photos}
        <RealEstateVideoField {...fields} problem={wrong("video")} />
      </PosterCard>

      {sections
        .filter((section) => section.fields.length > 0)
        .map((section) => {
          const answers = customValues[section.slug] ?? {}
          return (
            <PosterCard key={section.id} title={section.name} size={size}>
              {section.fields.map((field) => (
                <CustomFieldControl
                  key={field.id}
                  section={section}
                  field={field}
                  value={answers[field.key]}
                  disabled={disabled}
                  onChange={(next) =>
                    update({ customValues: { ...customValues, [section.slug]: { ...answers, [field.key]: next } } })
                  }
                />
              ))}
            </PosterCard>
          )
        })}

      {/* Who is sending it comes last, after everything about the property. */}
      {children}
    </>
  )
}
