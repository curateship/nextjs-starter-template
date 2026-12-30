import * as React from "react"
import { ArrowDownIcon, ArrowUpIcon, CopyIcon, ListPlusIcon, PlusIcon, TextCursorInputIcon, Trash2Icon } from "lucide-react"

import { CrmListHeader, CrmRowMenu, type RowMenuItem } from "@/components/crm/crm-row"
import { Chip, CrmTable, CrmTableRow, MainCell } from "@/components/crm/crm-table"
import { EmptyRecord, RecordFrame } from "@/components/crm/record-frame"
import { FieldRow, newField, type FieldAudience } from "@/components/directory/custom-section-fields"
import {
  AutoSaveWords,
  PickGroup,
  RecordMenu,
  useAutoSave,
  useOpenFirstRow,
} from "@/components/directory/listings-dashboard/section-parts"
import type { CrmFrame } from "@/components/crm/crm-frame"
import { BoxProblem } from "@/components/shared/box-problem"
import { fieldsProblem, fieldsToSave, storedNames, withStoredNames } from "@/lib/directory/custom-fields-draft"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { SelectedMenu, SelectedMenuRow } from "@/components/shared/mass-select"
import { NewRecordDropdown } from "@/components/shared/new-record-dropdown"
import { PickMenuRow } from "@/components/shared/notes/pick-rows"
import { PanelCard } from "@/components/shared/panel-card"
import { MiddleHeading, PanelReopenButton } from "@/components/shared/three-panels"
import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { CharacterCount } from "@/components/shared/character-count"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { TableCell } from "@/components/ui/table"
import {
  getCustomSectionErrorMessage,
  loadCustomFieldsRemovalImpact,
  loadCustomSectionDeleteImpact,
  removeCustomSection,
  saveCustomSection,
  saveCustomSectionOrder,
  saveNewCustomSection,
  type CustomSectionSummary,
} from "@/lib/api/directory/custom-sections"
import {
  CUSTOM_SECTION_LAYOUT_LABELS,
  CUSTOM_SECTION_LAYOUTS,
  CUSTOM_SECTION_NAME_MAX,
  MAX_CUSTOM_FIELDS_PER_SECTION,
  MAX_CUSTOM_SECTIONS,
  cardRivals,
  kindHasFieldFilters,
  type CustomField,
  type CustomSectionKind,
  type CustomSectionLayout,
} from "@/lib/directory/custom-fields"
import { plural } from "@/lib/format/plural"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useClearSelectionOnListChange } from "@/lib/hooks/use-clear-selection"
import { useSelection } from "@/lib/hooks/use-selection"
import { useLastValue } from "@/lib/hooks/use-last-value"
import { useNeededBoxes } from "@/lib/hooks/use-needed-boxes"
import { useListSearchNavigate, useOpenRecord } from "@/lib/nav/list-search"
import { showErrorToast } from "@/lib/toast/error-toast"

/** The words that change with whose fields these are. */
const NOUNS: Record<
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

/** An example name for a new section. */
const SECTION_EXAMPLES: Record<CustomSectionKind, string> = {
  listing: "The wine",
  event: "Good to know",
  job: "Perks",
  property: "The building",
  post: "Before you go",
  person: "Training",
  tracker: "The building",
}

/**
 * The Custom fields row: the sections of fields a site invents for its
 * listings, in the order they sit on a listing's page. It was the Listing
 * fields page, whose rows opened a window with Save. The Events dashboard
 * has the same row for the event fields, a list of their own (task
 * events/07; Tyler, 19 Nov 2026: "Own row on Events"), and so has the Jobs
 * dashboard (task jobs/01), so `kind` picks the list and the words.
 *
 * - **Header:** "N selected" (Delete), search, Select, New section. At the
 *   most a site may have, New section still opens, and says so (Tyler's
 *   polish pick, 18 Nov 2026: "At 12 sections the New button stays live").
 * - **Rows:** the cog and the bin. The order is the page's, so the columns
 *   do not sort; a row moves with Move up and Move down in its right-click
 *   menu and its ⋮, beside Mass select, Duplicate and Delete.
 * - **Right:** the open section, its name, arrangement and fields, saving by
 *   themselves. Removing a field listings have filled in asks first.
 */
export function FieldsSection({
  kind,
  data,
  audience,
  search,
  frame,
  onChanged,
}: {
  kind: CustomSectionKind
  data: CustomSectionSummary[]
  /** The site's roles for people's fields, or its kinds for City tracker's: each field says who it is for. */
  audience?: FieldAudience
  search: { q?: string; open?: string }
  frame: CrmFrame
  onChanged: () => Promise<unknown>
}) {
  const noun = NOUNS[kind]
  const setListSearch = useListSearchNavigate()
  const setOpen = useOpenRecord()
  const q = search.q ?? ""
  const rows = React.useMemo(() => {
    const needle = q.trim().toLowerCase()
    if (!needle) return data
    return data.filter((section) =>
      `${section.name} ${section.fields.map((field) => field.label).join(" ")}`.toLowerCase().includes(needle)
    )
  }, [data, q])
  const ids = rows.map((section) => section.id)
  const openId = search.open
  useOpenFirstRow(ids, openId)
  const openSection = data.find((section) => section.id === openId) ?? null

  const [massSelect, setMassSelect] = React.useState(false)
  const selection = useSelection()
  const [rightClick, setRightClick] = React.useState<{ id: string; x: number; y: number } | null>(null)
  const [confirm, setConfirm] = React.useState<{ sections: CustomSectionSummary[]; used: number } | null>(null)
  // Held through the window's closing fade, so its words stay.
  const lastConfirm = useLastValue(confirm)
  const [run, busy] = useAsyncAction(getCustomSectionErrorMessage)
  const [pressedId, setPressedId] = React.useState<string>()
  useClearSelectionOnListChange(selection.setSelected, q)

  const full = data.length >= MAX_CUSTOM_SECTIONS

  const move = (section: CustomSectionSummary, by: -1 | 1) => {
    const order = data.map((each) => each.id)
    const index = order.indexOf(section.id)
    const next = index + by
    if (index < 0 || next < 0 || next >= order.length) return
    order.splice(index, 1)
    order.splice(next, 0, section.id)
    void run(async () => {
      await saveCustomSectionOrder(order)
      await onChanged()
    })
  }

  /** A copy below the last: the same fields, a free name. It opens on the right. */
  const duplicate = (section: CustomSectionSummary) =>
    void run(async () => {
      if (full) throw new Error(`A site can have ${MAX_CUSTOM_SECTIONS} sections. Delete one to add another.`)
      const made = await saveNewCustomSection({
        name: `${section.name} copy`.slice(0, CUSTOM_SECTION_NAME_MAX),
        layout: section.layout,
        kind,
      })
      await saveCustomSection({
        id: made.id,
        // A field the server files under a new key, so the copy's answers never mix with the original's.
        fields: section.fields.map((field) => ({ ...field, key: "" })),
      })
      await onChanged()
      setOpen(made.id)
    })

  const askToDelete = (list: CustomSectionSummary[]) =>
    void run(async () => {
      const impacts = await Promise.all(list.map((section) => loadCustomSectionDeleteImpact(section.slug, kind)))
      setConfirm({ sections: list, used: impacts.reduce((sum, impact) => sum + impact.used, 0) })
    })

  const actionsFor = (section: CustomSectionSummary): RowMenuItem[] => {
    const index = data.findIndex((each) => each.id === section.id)
    return [
      ...(index > 0 ? [{ label: "Move up", icon: <ArrowUpIcon className="size-4" />, onSelect: () => move(section, -1) }] : []),
      ...(index < data.length - 1
        ? [{ label: "Move down", icon: <ArrowDownIcon className="size-4" />, onSelect: () => move(section, 1) }]
        : []),
      { label: "Duplicate", icon: <CopyIcon className="size-4" />, onSelect: () => duplicate(section) },
      { label: "Delete", icon: <Trash2Icon className="size-4" />, destructive: true, onSelect: () => askToDelete([section]) },
    ]
  }

  const toggleMassSelect = (tickId?: string) => {
    if (massSelect) {
      selection.clear()
      setMassSelect(false)
      return
    }
    setMassSelect(true)
    if (tickId) selection.setSelected(new Set([tickId]))
  }
  const ticked = data.filter((section) => selection.selected.has(section.id))
  const rightClicked = rightClick ? data.find((section) => section.id === rightClick.id) : undefined

  const middle = (
    <div className="@container flex h-full min-h-0 flex-col overflow-hidden bg-card">
      <CrmListHeader
        tabs={<MiddleHeading icon={ListPlusIcon} label="Custom fields" />}
        end={<PanelReopenButton side="right" label="Show the section" />}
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
                    askToDelete(ticked)
                  }}
                >
                  <Trash2Icon className="size-4" />
                  Delete
                </SelectedMenuRow>
              )}
            />
          ) : null
        }
        menuLabel="More for custom fields"
        search={{
          name: "custom-field-search",
          label: "Search sections and their fields",
          placeholder: "Search fields",
          value: q,
          onChange: (text) => setListSearch({ q: text.trim() ? text : undefined }),
        }}
        massSelect={{ on: massSelect, onToggle: () => toggleMassSelect() }}
        primary={
          <NewSectionDropdown
            kind={kind}
            full={full}
            onCreated={async (id) => {
              await onChanged()
              setOpen(id)
            }}
          />
        }
      />
      <CrmTable<"name">
        columns={[
          { key: "name", label: "Section", column: "main", className: "min-w-40", sortable: false },
          { key: "fields", label: "Fields", column: "meta", sortable: false },
          { key: "layout", label: "Arrangement", column: "meta", className: "hidden md:hidden @2xl:table-cell", sortable: false },
          { key: "used", label: "Filled in on", column: "meta", className: "hidden md:hidden @xl:table-cell", sortable: false },
        ]}
        sort="name"
        direction="asc"
        onSort={() => undefined}
        select={
          massSelect
            ? { noun: "sections", disabled: ids.length === 0, checked: selection.selectAllState(ids), onToggle: () => selection.toggleVisible(ids) }
            : null
        }
        empty={
          rows.length > 0 ? null : q.trim() ? (
            <span className="grid justify-items-center gap-2">
              {`No sections match "${q.trim()}".`}
              <Button type="button" variant="outline" size="sm" onClick={() => setListSearch({ q: undefined })}>
                Clear filters
              </Button>
            </span>
          ) : (
            `No sections yet. A section is a heading of extra fields every ${noun.one} can fill in. Make one with New section.`
          )
        }
      >
        {rows.map((section) => (
          <CrmTableRow
            key={section.id}
            open={section.id === openId}
            label={section.name}
            tick={{ shown: massSelect, ticked: selection.selected.has(section.id), onToggle: () => selection.toggle(section.id) }}
            onOpen={() => {
              setPressedId(section.id)
              setOpen(section.id)
            }}
            onDelete={() => askToDelete([section])}
            onRightClick={(x, y) => setRightClick({ id: section.id, x, y })}
          >
            <MainCell name={section.name} line={section.fields.map((field) => field.label).join(" · ") || "No fields yet"} />
            <TableCell column="mutedMeta" className="tabular-nums">
              {section.fields.length}
            </TableCell>
            <TableCell column="meta" className="hidden md:hidden @2xl:table-cell">
              <Chip muted>{CUSTOM_SECTION_LAYOUT_LABELS[section.layout]}</Chip>
            </TableCell>
            <TableCell column="mutedMeta" className="hidden tabular-nums md:hidden @xl:table-cell">
              {section.used.toLocaleString()} {plural(section.used, noun.one, noun.many)}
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
      label: "Section",
      showLabel: "Show the section",
      content: openSection ? (
        <SectionRecord
          key={openSection.id}
          section={openSection}
          others={data.filter((section) => section.id !== openSection.id)}
          noun={noun}
          audience={audience}
          actions={actionsFor(openSection)}
          busy={busy}
          onSaved={() => void onChanged()}
        />
      ) : (
        <EmptyRecord
          title="Section"
          icon={<ListPlusIcon aria-hidden />}
          line={data.length ? "Click a section to see it here." : "Make a section with New section to see it here."}
          hideLabel="Hide the section"
        />
      ),
    },
    windows: (
      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(open) => {
          if (!open) setConfirm(null)
        }}
        title={lastConfirm && lastConfirm.sections.length > 1 ? `Delete ${lastConfirm.sections.length} sections?` : "Delete this section?"}
        description={
          lastConfirm
            ? [
                lastConfirm.sections.length === 1
                  ? `${lastConfirm.sections[0]!.name} and its fields go for good.`
                  : `${lastConfirm.sections.length} sections and their fields go for good.`,
                lastConfirm.used
                  ? `${lastConfirm.used} ${plural(lastConfirm.used, `${noun.one} loses`, `${noun.many} lose`)} what was filled in.`
                  : null,
              ]
                .filter(Boolean)
                .join(" ")
            : null
        }
        confirmLabel={lastConfirm && lastConfirm.sections.length > 1 ? `Delete ${lastConfirm.sections.length} sections` : "Delete section"}
        destructive
        loading={busy}
        onConfirm={() =>
          void run(async () => {
            if (!confirm) return
            // One that fails does not stop the rest, and stays ticked
            // (`workspace/docs/changing-many-records.md`).
            const asked = confirm.sections
            const kept: typeof asked = []
            let reason: unknown
            for (const section of asked) {
              try {
                await removeCustomSection(section.id)
              } catch (error) {
                kept.push(section)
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

/**
 * New section: a name, as a dropdown under its button. At the most a site
 * may have it still opens, and says why nothing more can be made, rather than
 * a greyed button that says nothing (Tyler's polish pick, 18 Nov 2026).
 */
function NewSectionDropdown({
  kind,
  full,
  onCreated,
}: {
  kind: CustomSectionKind
  full: boolean
  onCreated: (id: string) => Promise<void>
}) {
  const [open, setOpen] = React.useState(false)
  const [name, setName] = React.useState("")
  const [run, saving] = useAsyncAction(getCustomSectionErrorMessage)
  const needed = useNeededBoxes({ "new-section-name": name.trim() ? undefined : "Give the section a name." })
  return (
    <NewRecordDropdown
      label="New section"
      open={open}
      onOpenChange={(next) => {
        needed.startAgain()
        setOpen(next)
      }}
      submitLabel="Create section"
      busy={saving}
      onSubmit={() => {
        if (!full && needed.refused()) return
        void run(async () => {
          if (full) throw new Error(`A site can have ${MAX_CUSTOM_SECTIONS} sections. Delete one to add another.`)
          const made = await saveNewCustomSection({ name: name.trim(), kind })
          setName("")
          needed.startAgain()
          setOpen(false)
          await onCreated(made.id)
        })
      }}
      trigger={
        <DashboardToolbarButton type="button" aria-label="New section">
          <PlusIcon className="size-4" />
          <span className="@max-3xl:sr-only">New section</span>
        </DashboardToolbarButton>
      }
    >
      {full ? (
        <p className="text-sm">
          A site can have {MAX_CUSTOM_SECTIONS} sections. Delete one to add another.
        </p>
      ) : (
        <div className="grid gap-2">
          <div className="flex items-center justify-between gap-2">
            <FieldLabel htmlFor="new-section-name" hint={`The heading its fields sit under on ${NOUNS[kind].page}.`}>
              Name
            </FieldLabel>
            <CharacterCount value={name} max={CUSTOM_SECTION_NAME_MAX} />
          </div>
          <Input
            id="new-section-name"
            autoFocus
            maxLength={CUSTOM_SECTION_NAME_MAX}
            placeholder={SECTION_EXAMPLES[kind]}
            value={name}
            disabled={saving}
            {...needed.mark("new-section-name")}
            onChange={(event) => setName(event.target.value)}
          />
          <BoxProblem id="new-section-name" words={needed.words("new-section-name")} />
        </div>
      )}
    </NewRecordDropdown>
  )
}

/** One section on the right: its name and fields, saving by themselves; its arrangement in the ⋮. */
function SectionRecord({
  section,
  others,
  noun,
  audience,
  actions,
  busy,
  onSaved,
}: {
  section: CustomSectionSummary
  /** The site's other sections of the same kind. */
  others: CustomSectionSummary[]
  noun: (typeof NOUNS)[CustomSectionKind]
  audience?: FieldAudience
  actions: RowMenuItem[]
  busy: boolean
  onSaved: () => void
}) {
  const [name, setName] = React.useState(section.name)
  const [layout, setLayout] = React.useState<CustomSectionLayout>(section.layout)
  const [fields, setFields] = React.useState<CustomField[]>(section.fields)
  const [dropping, setDropping] = React.useState<{ field: CustomField; used: number } | null>(null)
  // Held through the window's closing fade, so its words stay.
  const lastDropping = useLastValue(dropping)
  const names = React.useRef(storedNames(section.fields))
  const problem = fieldsProblem(fields)
  const ready = name.trim().length > 0 && !problem
  const auto = useAutoSave({
    // Without the choices and row fields that are still empty, so adding one is not an edit.
    value: { name, layout, fields: fieldsToSave(fields) },
    ready,
    message: getCustomSectionErrorMessage,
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
  const lastReplacing = useLastValue(replacing)
  const change = (field: CustomField, patch: Partial<CustomField>) => {
    const next = { ...field, ...patch } as CustomField
    const rivals =
      ("card" in patch || (audience && audience.key in patch)) && next.type !== "repeater" && next.card
        ? cardRivals(next, [...fields, ...others.flatMap((section) => section.fields)])
        : []
    if (rivals.length) setReplacing({ field: next, patch, rivals })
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
  const moveField = (id: string, by: -1 | 1) =>
    setFields((current) => {
      const index = current.findIndex((field) => field.id === id)
      const next = index + by
      if (index === -1 || next < 0 || next >= current.length) return current
      const reordered = [...current]
      const [moved] = reordered.splice(index, 1)
      reordered.splice(next, 0, moved!)
      return reordered
    })

  /** Removing a field listings or events have filled in asks first; one nobody used goes at once. */
  const askToRemove = async (field: CustomField) => {
    if (!field.key) {
      setFields((current) => current.filter((each) => each.id !== field.id))
      return
    }
    try {
      const { removed } = await loadCustomFieldsRemovalImpact(
        section.id,
        fields.filter((each) => each.id !== field.id)
      )
      const used = removed.reduce((sum, entry) => sum + entry.used, 0)
      if (used) setDropping({ field, used })
      else setFields((current) => current.filter((each) => each.id !== field.id))
    } catch (error) {
      showErrorToast(getCustomSectionErrorMessage(error))
    }
  }

  const full = fields.length >= MAX_CUSTOM_FIELDS_PER_SECTION

  return (
    <>
      <RecordFrame
        avatar={<ListPlusIcon aria-hidden />}
        title={name.trim() || "Untitled section"}
        line={`${fields.length} ${plural(fields.length, "field", "fields")}`}
        hideLabel="Hide the section"
        actions={
          <RecordMenu
            label="Section menu"
            groups={
              <PickGroup title="Section">
                <PickMenuRow
                  label="Arrangement"
                  value={CUSTOM_SECTION_LAYOUT_LABELS[layout]}
                  options={CUSTOM_SECTION_LAYOUTS.map((value) => ({ value, label: CUSTOM_SECTION_LAYOUT_LABELS[value] }))}
                  selected={layout}
                  onPick={(value) => setLayout(value as CustomSectionLayout)}
                />
              </PickGroup>
            }
            actions={actions.map((action) => ({ ...action, disabled: busy }))}
          />
        }
        body={
          <>
            <PanelCard storageId="custom-section-basics" icon={<ListPlusIcon />} title="The section" openWhen={!name.trim()}>
              <div className="grid gap-2">
                <div className="flex items-center justify-between gap-2">
                  <FieldLabel htmlFor="custom-section-name" hint={`The heading its fields sit under on ${noun.page}.`}>
                    Name
                  </FieldLabel>
                  <CharacterCount value={name} max={CUSTOM_SECTION_NAME_MAX} />
                </div>
                <Input
                  id="custom-section-name"
                  value={name}
                  maxLength={CUSTOM_SECTION_NAME_MAX}
                  aria-invalid={!name.trim()}
                  onChange={(event) => setName(event.target.value)}
                />
              </div>
            </PanelCard>
            <PanelCard storageId="custom-section-fields" icon={<TextCursorInputIcon />} title="Fields" meta={fields.length || undefined} openWhen={Boolean(problem)}>
              <div className="grid gap-4">
                <p className="text-sm text-muted-foreground">
                  {fields.length ? noun.shows : "No fields yet. Add the first one."}
                </p>
                {fields.map((field, index) => (
                  <FieldRow
                    key={field.id}
                    field={field}
                    index={index}
                    count={fields.length}
                    filterHint={kindHasFieldFilters(section.kind) ? (noun.filter ?? null) : null}
                    audience={audience}
                    disabled={false}
                    onChange={(patch) => change(field, patch)}
                    onMove={(by) => moveField(field.id, by)}
                    onRemove={() => void askToRemove(field)}
                  />
                ))}
                <div>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      if (full) {
                        showErrorToast(`A section holds ${MAX_CUSTOM_FIELDS_PER_SECTION} fields. Remove one to add another.`)
                        return
                      }
                      setFields((current) => [...current, newField()])
                    }}
                  >
                    <PlusIcon className="size-4" />
                    Add field
                  </Button>
                </div>
              </div>
            </PanelCard>
          </>
        }
        state={
          <>
            <AutoSaveWords
              state={auto.state}
              ready={ready}
              why={!name.trim() ? "Give it a name to save" : (problem ?? undefined)}
            />
            <span className="text-muted-foreground">
              Filled in on {section.used.toLocaleString()} {plural(section.used, noun.one, noun.many)}
            </span>
          </>
        }
      />
      <ConfirmDialog
        open={replacing !== null}
        onOpenChange={(open) => {
          if (!open) setReplacing(null)
        }}
        title={`Show "${lastReplacing?.field.label || "this field"}" on the card instead?`}
        description={`A card has room for one answer. ${(lastReplacing?.rivals ?? []).map((rival) => `"${rival.label}"`).join(", ")} ${plural(lastReplacing?.rivals.length ?? 1, "comes", "come")} off every card.`}
        confirmLabel="Replace"
        destructive={false}
        onConfirm={replace}
      />
      <ConfirmDialog
        open={dropping !== null}
        onOpenChange={(open) => {
          if (!open) setDropping(null)
        }}
        title="Throw these answers away?"
        description={
          lastDropping
            ? `Removing ${lastDropping.field.label || "this field"} takes away what ${lastDropping.used} ${plural(lastDropping.used, noun.one, noun.many)} typed in for it.`
            : null
        }
        confirmLabel="Remove the field"
        cancelLabel="Keep it"
        destructive
        onConfirm={() => {
          if (dropping) setFields((current) => current.filter((each) => each.id !== dropping.field.id))
          setDropping(null)
        }}
      />
    </>
  )
}
