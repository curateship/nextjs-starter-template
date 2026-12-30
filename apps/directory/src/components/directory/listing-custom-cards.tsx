import { ListPlusIcon, TextCursorInputIcon } from "lucide-react"

import { CustomFieldControl } from "@/components/directory/listing-custom-fields"
import { PropertyBoxRow, PropertyRows, PropertyText } from "@/components/directory/property-rows"
import { PanelCard } from "@/components/shared/panel-card"
import { answerText, isBlankValue, type CustomSection, type CustomValues } from "@/lib/directory/custom-fields"

/**
 * The fields a site invented, in the open listing or job: the panel's standard
 * folding card for each section (Tyler, 21 Dec 2026: "should be the standard
 * collapsible card"), its fields as lines inside, in the same order as on the
 * public page. A section with no fields yet is left out.
 */
export function ListingCustomCards({
  sections,
  values,
  onChange,
  noun = "listing",
}: {
  sections: CustomSection[]
  values: CustomValues
  onChange: (values: CustomValues) => void
  noun?: "listing" | "job" | "property" | "person" | "place"
}) {
  return sections
    .filter((section) => section.fields.length > 0)
    .map((section) => {
      const answers = values[section.slug] ?? {}
      return (
        <PanelCard key={section.id} storageId={`${noun}-fields-${section.id}`} icon={<ListPlusIcon />} title={section.name}>
          <PropertyRows>
            {section.fields.map((field) => {
              const value = answers[field.key]
              const blank = value === undefined || isBlankValue(field, value)
              return (
                <PropertyBoxRow
                  key={field.id}
                  icon={<TextCursorInputIcon />}
                  label={field.label}
                  value={blank ? "None" : <PropertyText>{answerText(field, value)}</PropertyText>}
                  tone={blank ? "empty" : "plain"}
                  wide={field.type === "richText" || field.type === "repeater"}
                >
                  {/* A number's message is 16px tall, and this box leaves 12px under the last field. */}
                  <div className={field.type === "number" ? "pb-1" : undefined}>
                    <CustomFieldControl
                      section={section}
                      field={field}
                      value={value}
                      disabled={false}
                      onChange={(next) => onChange({ ...values, [section.slug]: { ...answers, [field.key]: next } })}
                    />
                  </div>
                </PropertyBoxRow>
              )
            })}
          </PropertyRows>
          <p className="text-xs text-muted-foreground">Only what is filled in shows on the {noun}'s page.</p>
        </PanelCard>
      )
    })
}
