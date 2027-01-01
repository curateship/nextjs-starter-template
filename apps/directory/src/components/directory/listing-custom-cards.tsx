import {
  AlignLeftIcon,
  FileTextIcon,
  HashIcon,
  ImageIcon,
  LinkIcon,
  ListIcon,
  ListPlusIcon,
  Rows3Icon,
  TagsIcon,
  ToggleRightIcon,
  TypeIcon,
  type LucideIcon,
} from "lucide-react"

import { CustomFieldControl } from "@/components/directory/listing-custom-fields"
import { PanelCard } from "@/components/shared/panel-card"
import { PropertyBoxRow, PropertyRows } from "@/components/shared/property-rows"
import { answerText, isBlankValue, type CustomField, type CustomFieldType, type CustomSection, type CustomFieldValue, type CustomValues } from "@/lib/directory/custom-fields"

/**
 * The fields a site invented, in the open listing or job: the panel's standard
 * folding card for each section (Tyler, 21 Dec 2026: "should be the standard
 * collapsible card"), its fields as lines inside, in the same order as on the
 * public page. A section with no fields yet is left out, and one with nothing
 * filled in starts folded.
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
  noun?: "listing" | "event" | "job" | "property" | "person" | "place" | "post"
}) {
  return sections
    .filter((section) => section.fields.length > 0)
    .map((section) => {
      const answers = values[section.slug] ?? {}
      return (
        <PanelCard
          key={section.id}
          storageId={`${noun}-fields-${section.id}`}
          icon={<ListPlusIcon />}
          title={section.name}
          tip={`Only what is filled in shows on the ${noun}'s page.`}
          startShut={section.fields.every((field) => isEmpty(field, answers[field.key]))}
        >
          <PropertyRows>
            {section.fields.map((field) => {
              const value = answers[field.key]
              const blank = isEmpty(field, value)
              const Icon = FIELD_ICONS[field.type]
              return (
                <PropertyBoxRow
                  key={field.id}
                  icon={<Icon />}
                  label={field.label}
                  value={blank ? "None" : answerText(field, value!)}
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
        </PanelCard>
      )
    })
}

const isEmpty = (field: CustomField, value: CustomFieldValue | undefined) => value === undefined || isBlankValue(field, value)

/** What a field holds, as its icon. */
const FIELD_ICONS: Record<CustomFieldType, LucideIcon> = {
  text: TypeIcon,
  textarea: AlignLeftIcon,
  richText: FileTextIcon,
  image: ImageIcon,
  link: LinkIcon,
  number: HashIcon,
  tags: TagsIcon,
  toggle: ToggleRightIcon,
  select: ListIcon,
  repeater: Rows3Icon,
}
