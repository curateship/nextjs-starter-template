import { CustomFieldControl } from "@/components/directory/listing-custom-fields"
import { PickGroup, PickRow } from "@/components/shared/notes/pick-rows"
import {
  answerText,
  isBlankValue,
  type CustomSection,
  type CustomValues,
} from "@/lib/directory/custom-fields"

/**
 * The site's own fields in an event's ⋮ (task events/07), and a post's: one
 * grey list per section, named after it, and one row per field showing its
 * answer. A row opens a small box with the field's control, the same as Title
 * in the list above. Every card of an event lives in its ⋮ (Tyler, 19 Nov
 * 2026: "Move all these blocks into the right panel header 3 dot dropdown"),
 * so these do too. A section with no fields yet is left out. A listing draws
 * the same fields as lines in its panel (`listing-custom-cards.tsx`).
 */
export function CustomFieldGroups({
  sections,
  values,
  page = "the event's page",
  onChange,
}: {
  sections: CustomSection[]
  values: CustomValues
  /** Where readers see them: "the post's page". */
  page?: string
  onChange: (values: CustomValues) => void
}) {
  return sections
    .filter((section) => section.fields.length > 0)
    .map((section) => (
      <PickGroup
        key={section.id}
        title={section.name}
        after={<p className="px-0.5 text-xs text-muted-foreground">Only what is filled in shows on {page}.</p>}
      >
        {section.fields.map((field) => {
          const value = values[section.slug]?.[field.key]
          const blank = value === undefined || isBlankValue(field, value)
          return (
            <PickRow key={field.id} label={field.label} value={blank ? "None" : answerText(field, value)} empty={blank}>
              {/* A number's message is 16px tall, and this box leaves 12px under the last field. */}
              <div className={field.type === "number" ? "pb-1" : undefined}>
                <CustomFieldControl
                  section={section}
                  field={field}
                  value={value}
                  disabled={false}
                  onChange={(next) =>
                    onChange({ ...values, [section.slug]: { ...(values[section.slug] ?? {}), [field.key]: next } })
                  }
                />
              </div>
            </PickRow>
          )
        })}
      </PickGroup>
    ))
}
