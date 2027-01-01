import * as React from "react"
import { CheckCheckIcon, HeadingIcon, LayoutGridIcon, ListPlusIcon, PlusIcon, TextCursorInputIcon } from "lucide-react"

import { RecordFrame } from "@/components/crm/record-frame"
import { type FieldAudience, FieldBox, fieldLine, newField } from "@/components/directory/custom-section-fields"
import { RecordRows } from "@/components/directory/record-rows"
import { QuestionDropdown } from "@/components/shared/clicked-dropdown"
import { PanelCard } from "@/components/shared/panel-card"
import { PropertyFact, PropertyMenuRow, PropertyRows, PropertySaveRow } from "@/components/shared/property-rows"
import { PropertyTextRow } from "@/components/shared/property-text-row"
import { RecordDetails } from "@/components/shared/record-details"
import { type RecordAction, RecordFooter } from "@/components/shared/record-footer"
import { type RecordWork, useOpenForm } from "@/components/shared/three-panel/record-actions"
import { Button } from "@/components/ui/button"
import {
  type CustomSectionSummary,
  getCustomSectionErrorMessage,
  loadCustomFieldsRemovalImpact,
  saveCustomSection,
} from "@/lib/api/directory/custom-sections"
import {
  cardRivals,
  CUSTOM_SECTION_LAYOUT_LABELS,
  CUSTOM_SECTION_LAYOUTS,
  CUSTOM_SECTION_NAME_MAX,
  type CustomField,
  type CustomSectionKind,
  type CustomSectionLayout,
  kindHasFieldFilters,
  MAX_CUSTOM_FIELDS_PER_SECTION,
} from "@/lib/directory/custom-fields"
import { fieldsProblem, fieldsToSave, storedNames, withStoredNames } from "@/lib/directory/custom-fields-draft"
import { plural } from "@/lib/format/plural"
import { useFormAutoSave } from "@/lib/hooks/use-auto-save"
import { showErrorToast } from "@/lib/toast/error-toast"

/** The words that change with whose fields these are. */
export const SECTION_NOUNS: Record<
  CustomSectionKind,
  { one: string; many: string; page: string; shows: string; filter?: string }
> = {
  listing: {
    one: "listing",
    many: "listings",
    page: "a listing's page",
    shows: "A listing shows only the ones it has filled in.",
    filter: "Visitors can narrow the directory and category pages to the listings that gave this answer.",
  },
  event: {
    one: "event",
    many: "events",
    page: "an event's page",
    shows: "An event shows only the ones it has filled in.",
  },
  job: {
    one: "job",
    many: "jobs",
    page: "a job's page",
    shows: "A job shows only the ones it has filled in.",
  },
  property: {
    one: "property",
    many: "properties",
    page: "a property's page",
    shows: "A property shows only the ones it has filled in.",
    filter: "Visitors can narrow the Real estate page to the properties that gave this answer.",
  },
  post: {
    one: "post",
    many: "posts",
    page: "a post's page",
    shows: "A post shows only the ones it has filled in.",
  },
  person: {
    one: "person",
    many: "people",
    page: "a person's page",
    shows: "A person shows only the ones they have filled in.",
    filter: "Visitors can narrow the People page to those who gave this answer.",
  },
  tracker: {
    one: "place",
    many: "places",
    page: "a place's page",
    shows: "A place shows only the ones it has filled in.",
    filter: "Visitors can narrow the City tracker page to the places that gave this answer.",
  },
}

/** The first field that stops the save, which the red words open. */
const stuckField = (fields: CustomField[]) => fields.find((field) => fieldsProblem([field]))

/**
 * One section of a site's own fields: its name, how its fields are arranged,
 * and the fields, dragged into the order a page shows them. It saves itself.
 * Removing a field somebody has filled in asks first.
 */
export function CustomSectionRecord({
  section,
  others,
  audience,
  work,
  actions,
  onSaved,
}: {
  section: CustomSectionSummary
  /** The site's other sections of the same kind. */
  others: CustomSectionSummary[]
  audience?: FieldAudience
  work: RecordWork
  actions: RecordAction[]
  onSaved: () => void
}) {
  const noun = SECTION_NOUNS[section.kind]
  const [name, setName] = React.useState(section.name)
  const [layout, setLayout] = React.useState<CustomSectionLayout>(section.layout)
  const [fields, setFields] = React.useState<CustomField[]>(section.fields)
  /** What is open: "name", or a field's id. */
  const [openRow, setOpenRow] = React.useState<string | null>(null)
  const [dropping, setDropping] = React.useState<{ field: CustomField; used: number } | null>(null)
  const names = React.useRef(storedNames(section.fields))
  const problem = fieldsProblem(fields)
  const ready = name.trim().length > 0 && !problem
  const auto = useFormAutoSave({
    // Without the choices and row fields that are still empty, so adding one is not an edit.
    value: { name, layout, fields: fieldsToSave(fields) },
    ready,
    describeError: getCustomSectionErrorMessage,
    save: async (next) => {
      const saved = await saveCustomSection({ id: section.id, ...next, fields: withStoredNames(next.fields, names.current) })
      // The server files new fields and choices under names. Only those are
      // taken, so nothing being typed is ever replaced.
      names.current = storedNames(saved.fields, names.current)
      setFields((current) => withStoredNames(current, names.current))
      onSaved()
    },
  })

  const update = (id: string, patch: Partial<CustomField>) =>
    setFields((current) => current.map((field) => (field.id === id ? ({ ...field, ...patch } as CustomField) : field)))
  /** A card has room for one answer, so a second one asks to take the first one's place (task people/01, Part 21). */
  const [replacing, setReplacing] = React.useState<{ field: CustomField; patch: Partial<CustomField>; rivals: CustomField[] } | null>(null)
  const change = (field: CustomField, patch: Partial<CustomField>) => {
    const next = { ...field, ...patch } as CustomField
    const rivals =
      ("card" in patch || (audience && audience.key in patch)) && next.type !== "repeater" && next.card
        ? cardRivals(next, [...fields, ...others.flatMap((section) => section.fields)])
        : []
    if (rivals.length) {
      setOpenRow(null)
      setReplacing({ field: next, patch, rivals })
    }
    else update(field.id, patch)
  }
  const replace = () => {
    if (!replacing) return
    const gone = new Set(replacing.rivals.map((rival) => rival.id))
    // One in another section comes off when this one is saved, on the server.
    setFields((current) =>
      current.map((field) => {
        if (field.id === replacing.field.id) return { ...field, ...replacing.patch } as CustomField
        return gone.has(field.id) ? ({ ...field, card: undefined } as CustomField) : field
      })
    )
    setReplacing(null)
  }
  const drop = (id: string) => setFields((current) => current.filter((each) => each.id !== id))

  /** Removing a field listings or events have filled in asks first; one nobody used goes at once. */
  const askToRemove = async (field: CustomField) => {
    if (openRow === field.id) setOpenRow(null)
    if (!field.key) return drop(field.id)
    try {
      const { removed } = await loadCustomFieldsRemovalImpact(
        section.id,
        fields.filter((each) => each.id !== field.id)
      )
      const used = removed.reduce((sum, entry) => sum + entry.used, 0)
      if (used) setDropping({ field, used })
      else drop(field.id)
    } catch (error) {
      showErrorToast(getCustomSectionErrorMessage(error))
    }
  }
  useOpenForm(work.openForm, section.id, auto.flush)
  const full = fields.length >= MAX_CUSTOM_FIELDS_PER_SECTION
  const stuck = stuckField(fields)

  return (
    <>
      <RecordFrame
        avatar={<ListPlusIcon aria-hidden />}
        title={name.trim() || "Untitled section"}
        line={`${fields.length} ${plural(fields.length, "field", "fields")}`}
        onRename={async (next) => setName(next.slice(0, CUSTOM_SECTION_NAME_MAX))}
        hideLabel="Hide the section"
        body={
          <>
            <RecordDetails storageId="custom-section-details">
              <PropertyRows>
                <PropertyTextRow
                  open={openRow === "name"}
                  onOpenChange={(open) => setOpenRow(open ? "name" : null)}
                  icon={<HeadingIcon />}
                  label="Name"
                  value={name}
                  shown={name.trim() ? undefined : "Missing"}
                  tone={name.trim() ? "plain" : "wrong"}
                  tip={`The heading its fields sit under on ${noun.page}.`}
                  maxLength={CUSTOM_SECTION_NAME_MAX}
                  counted
                  onType={setName}
                />
                <PropertyMenuRow
                  icon={<LayoutGridIcon />}
                  label="Arrangement"
                  value={CUSTOM_SECTION_LAYOUT_LABELS[layout]}
                  options={CUSTOM_SECTION_LAYOUTS.map((value) => ({ value, label: CUSTOM_SECTION_LAYOUT_LABELS[value] }))}
                  selected={layout}
                  onPick={(value) => setLayout(value as CustomSectionLayout)}
                />
                <PropertyFact
                  icon={<CheckCheckIcon />}
                  label="Filled in on"
                  value={`${section.used.toLocaleString("en-US")} ${plural(section.used, noun.one, noun.many)}`}
                  tone={section.used ? "plain" : "empty"}
                />
                <PropertySaveRow
                  state={auto.state}
                  stopped={
                    !name.trim()
                      ? { words: "Give it a name to save", fix: () => setOpenRow("name") }
                      : problem && stuck
                        ? { words: problem, fix: () => setOpenRow(stuck.id) }
                        : null
                  }
                />
              </PropertyRows>
            </RecordDetails>
            <PanelCard
              storageId="custom-section-fields"
              icon={<TextCursorInputIcon />}
              title="Fields"
              meta={fields.length || undefined}
              tip={noun.shows}
              openWhen={Boolean(stuck)}
            >
              {fields.length ? (
                <RecordRows
                  id={`section-fields-${section.id}`}
                  rows={fields.map((field) => ({
                    id: field.id,
                    name: field.label.trim() || "No name",
                    line: fieldLine(field),
                    wrong: Boolean(fieldsProblem([field])),
                  }))}
                  onOrder={(ids) => setFields((current) => ids.flatMap((id) => current.find((field) => field.id === id) ?? []))}
                  box={{
                    openId: openRow,
                    onOpenChange: setOpenRow,
                    content: (id) => {
                      const field = fields.find((each) => each.id === id)!
                      return (
                        <FieldBox
                          field={field}
                          filterHint={kindHasFieldFilters(section.kind) ? (noun.filter ?? null) : null}
                          audience={audience}
                          onChange={(patch) => change(field, patch)}
                        />
                      )
                    },
                  }}
                  onRemove={(id) => void askToRemove(fields.find((field) => field.id === id)!)}
                  removeLabel={(row) => `Remove ${row.name === "No name" ? "this field" : row.name}`}
                />
              ) : (
                <p className="text-sm text-muted-foreground">No fields yet. Add the first one.</p>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-fit"
                onClick={() => {
                  if (full) {
                    showErrorToast(`A section holds ${MAX_CUSTOM_FIELDS_PER_SECTION} fields. Remove one to add another.`)
                    return
                  }
                  const made = newField()
                  setFields((current) => [...current, made])
                  setOpenRow(made.id)
                }}
              >
                <PlusIcon className="size-4" />
                Add field
              </Button>
            </PanelCard>
          </>
        }
        footer={<RecordFooter kind="custom-section" defaults={["copy", "delete"]} label="More for this section" actions={actions} />}
      />
      <QuestionDropdown
        open={replacing !== null}
        onOpenChange={(open) => {
          if (!open) setReplacing(null)
        }}
        title={`Show "${replacing?.field.label || "this field"}" on the card instead?`}
        description={`A card has room for one answer. ${(replacing?.rivals ?? []).map((rival) => `"${rival.label}"`).join(", ")} ${plural(replacing?.rivals.length ?? 1, "comes", "come")} off every card.`}
        confirmLabel="Replace"
        onConfirm={replace}
      />
      <QuestionDropdown
        open={dropping !== null}
        onOpenChange={(open) => {
          if (!open) setDropping(null)
        }}
        title={`Remove ${dropping?.field.label || "this field"}?`}
        description={`${dropping?.used} ${plural(dropping?.used ?? 0, `${noun.one} loses`, `${noun.many} lose`)} what was filled in for it.`}
        confirmLabel="Remove the field"
        destructive
        onConfirm={() => {
          if (dropping) drop(dropping.field.id)
          setDropping(null)
        }}
      />
    </>
  )
}
