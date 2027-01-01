import * as React from "react"
import type { LinkOptions } from "@tanstack/react-router"
import { ListPlusIcon } from "lucide-react"

import type { CrmFrame } from "@/components/crm/crm-frame"
import { EmptyRecord } from "@/components/crm/record-frame"
import type { FieldAudience } from "@/components/directory/custom-section-fields"
import { CustomSectionRecord, SECTION_NOUNS } from "@/components/directory/listings-dashboard/records/custom-section-record"
import { deleteBulk, oneByOne } from "@/components/directory/record-bulk"
import type { RecordAction } from "@/components/shared/record-footer"
import { oneName } from "@/components/shared/rename-box"
import { LinkCell } from "@/components/shared/table-cells"
import { NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import { NewRecord, NewText } from "@/components/shared/three-panel/new-record"
import { deleteAction, duplicateAction, moveActions, useRecordWork } from "@/components/shared/three-panel/record-actions"
import { RecordsList, useRecordsList } from "@/components/shared/three-panel/records-list"
import {
  type CustomSectionSummary,
  getCustomSectionErrorMessage,
  loadCustomSectionDeleteImpact,
  loadCustomSections,
  removeCustomSection,
  saveCustomSection,
  saveCustomSectionOrder,
  saveNewCustomSection,
} from "@/lib/api/directory/custom-sections"
import { ALL_TAB } from "@/lib/directory/all-tab"
import {
  CUSTOM_SECTION_LAYOUT_LABELS,
  CUSTOM_SECTION_LAYOUTS,
  CUSTOM_SECTION_NAME_MAX,
  type CustomSectionKind,
  type CustomSectionLayout,
  MAX_CUSTOM_SECTIONS,
} from "@/lib/directory/custom-fields"
import { copyName } from "@/lib/directory/copy-name"
import { plural } from "@/lib/format/plural"
import { useListSearchNavigate } from "@/lib/nav/list-search"

const NOUN = { one: "section", many: "sections" }
const FULL = `A site can have ${MAX_CUSTOM_SECTIONS} sections. Delete one to add another.`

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

/** Each kind's own list, on the tab that holds every one of them, with only the ones a section is filled in on. */
const FILLED_LIST = {
  listing: (filled) => ({ to: "/admin/listings", search: { status: ALL_TAB, filled } }),
  event: (filled) => ({ to: "/admin/events", search: { tab: ALL_TAB, filled } }),
  job: (filled) => ({ to: "/admin/jobs", search: { tab: ALL_TAB, filled } }),
  property: (filled) => ({ to: "/admin/real-estate", search: { tab: ALL_TAB, filled } }),
  post: (filled) => ({ to: "/admin/posts", search: { tab: ALL_TAB, filled } }),
  person: (filled) => ({ to: "/admin/people", search: { tab: ALL_TAB, filled } }),
  tracker: (filled) => ({ to: "/admin/city-tracker", search: { tab: ALL_TAB, filled } }),
} satisfies Record<CustomSectionKind, (filled: string) => Pick<LinkOptions, "to" | "search">>

/**
 * The Fields row: the sections of fields a site invents for one kind of
 * record, in the order they sit on its page. Each dashboard has its own list
 * (task events/07; Tyler, 19 Nov 2026: "Own row on Events"), so `kind` picks
 * the list and the words. The order is the page's, so the columns do not
 * sort: a row drags by its grip, and Move up and Move down are in its
 * right-click and in the open one's ⋮. The open one is `records/custom-section-record.tsx`.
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
  const noun = SECTION_NOUNS[kind]
  const setListSearch = useListSearchNavigate()
  const q = search.q ?? ""
  const rows = React.useMemo(() => {
    const needle = q.trim().toLowerCase()
    if (!needle) return data
    return data.filter((section) =>
      `${section.name} ${section.fields.map((field) => field.label).join(" ")}`.toLowerCase().includes(needle)
    )
  }, [data, q])
  const openId = search.open
  const openSection = data.find((section) => section.id === openId) ?? null
  const work = useRecordWork({ describeError: getCustomSectionErrorMessage, refresh: onChanged })
  const list = useRecordsList({ noun: NOUN, rows, openId, filterKey: q, listKey: q, work, describeError: getCustomSectionErrorMessage })
  const { ticked } = list
  const full = data.length >= MAX_CUSTOM_SECTIONS

  const saveOrder = (ids: string[]) =>
    work.run(async () => {
      await saveCustomSectionOrder(ids)
      await onChanged()
    })

  /** A copy below the last: the same fields, a free name. It opens on the right. */
  const duplicate = (id: string) =>
    void work.run(async () => {
      if (full) throw new Error(FULL)
      // What is being typed in the open one is saved first, so the copy has it.
      const section = (await work.many([id], () => loadCustomSections(kind))).find((each) => each.id === id)
      if (!section) throw new Error("That section no longer exists.")
      const made = await saveNewCustomSection({
        name: copyName(section.name, CUSTOM_SECTION_NAME_MAX),
        layout: section.layout,
        kind,
      })
      await saveCustomSection({
        id: made.id,
        // A field the server files under a new key, so the copy's answers never mix with the original's.
        fields: section.fields.map((field) => ({ ...field, key: "" })),
      })
      await onChanged()
      setListSearch({ open: made.id })
    })

  /** What goes with these: their fields, and what was filled in. Read when the question opens. */
  const whatGoes = (ids: string[]) => async () => {
    const sections = data.filter((section) => ids.includes(section.id))
    const impacts = await Promise.all(sections.map((section) => loadCustomSectionDeleteImpact(section.slug, kind)))
    const used = impacts.reduce((sum, impact) => sum + impact.used, 0)
    const goes = `${plural(ids.length, "Its fields go", "Their fields go")} for good.`
    return used ? `${goes} ${used.toLocaleString("en-US")} ${plural(used, `${noun.one} loses`, `${noun.many} lose`)} what was filled in.` : goes
  }
  const remove = (ids: string[]) => oneByOne(ids, removeCustomSection)

  const actionsOf = ({ id, name }: Pick<CustomSectionSummary, "id" | "name">): RecordAction[] => [
    ...moveActions(data.map((each) => each.id), id, (ids) => void saveOrder(ids)),
    duplicateAction(() => duplicate(id)),
    deleteAction({
      title: `Delete ${name}?`,
      description: whatGoes([id]),
      describeError: getCustomSectionErrorMessage,
      work: () => list.deleteMany(() => remove([id])),
    }),
  ]

  const middle = (
    <RecordsList<CustomSectionSummary, "name">
      name="custom-fields"
      list={list}
      rows={rows}
      onOrder={saveOrder}
      heading={{ icon: ListPlusIcon, label: "Fields" }}
      search={{ value: q, label: "Search sections and their fields" }}
      primary={
        <NewSectionDropdown
          kind={kind}
          full={full}
          onCreated={async (id) => {
            await onChanged()
            setListSearch({ open: id })
          }}
        />
      }
      main={{
        key: "name",
        label: "Section",
        sortable: false,
        cell: (section) => ({ name: section.name, line: section.fields.map((field) => field.label).join(" · ") || "No fields yet" }),
      }}
      columns={[
        { key: "fields", label: "Fields", sortable: false, width: 90, cellClassName: "tabular-nums", cell: (section) => section.fields.length },
        {
          key: "layout",
          label: "Arrangement",
          sortable: false,
          width: 150,
          change: (section) => ({
            label: `Arrangement of ${section.name}`,
            value: section.layout,
            options: CUSTOM_SECTION_LAYOUTS.map((value) => ({ value, label: CUSTOM_SECTION_LAYOUT_LABELS[value] })),
            onPick: (layout) => work.saves(section.id, () => saveCustomSection({ id: section.id, layout: layout as CustomSectionLayout })),
            children: (shown) => CUSTOM_SECTION_LAYOUT_LABELS[shown as CustomSectionLayout],
          }),
        },
        {
          key: "used",
          label: "Filled in on",
          sortable: false,
          width: 130,
          cellClassName: "tabular-nums",
          cell: (section) => {
            const words = `${section.used.toLocaleString("en-US")} ${plural(section.used, noun.one, noun.many)}`
            return section.used ? (
              <LinkCell {...FILLED_LIST[kind](section.slug)} aria-label={`Open the ${words} with something in ${section.name}`}>
                {words}
              </LinkCell>
            ) : (
              words
            )
          },
        },
      ]}
      sort="name"
      direction="asc"
      onSort={() => undefined}
      rename={(section) =>
        oneName(section.name, CUSTOM_SECTION_NAME_MAX, (name) => work.saves(section.id, () => saveCustomSection({ id: section.id, name })))
      }
      actions={actionsOf}
      bulk={{ actions: [deleteBulk(list, whatGoes(ticked), () => remove(ticked))] }}
      empty={
        q.trim() ? (
          <NoMatches words={q} noun="sections" onClear={() => setListSearch({ q: undefined })} />
        ) : (
          `No sections yet. A section is a heading of extra fields every ${noun.one} can fill in. Make one with New section.`
        )
      }
    />
  )

  return frame({
    ids: list.ids,
    showMiddleFor: q,
    showRightFor: list.showRightFor,
    middle,
    right: {
      label: "Section",
      showLabel: "Show the section",
      content: openSection ? (
        <CustomSectionRecord
          key={`${openSection.id}-${work.version}`}
          section={openSection}
          others={data.filter((section) => section.id !== openSection.id)}
          audience={audience}
          work={work}
          actions={actionsOf(openSection)}
          onSaved={() => void onChanged()}
        />
      ) : (
        <EmptyRecord
          title="Section"
          icon={<ListPlusIcon aria-hidden />}
          line={q.trim() ? NO_MATCH_LINE : "Make a section with New section to see it here."}
          hideLabel="Hide the section"
        />
      ),
    },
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
  return (
    <NewRecord
      noun="section"
      empty={{ name: "" }}
      missing={({ name }) => ({ name: full || name.trim() ? undefined : "Give the section a name." })}
      describeError={getCustomSectionErrorMessage}
      create={async ({ name }) => {
        if (full) throw new Error(FULL)
        return saveNewCustomSection({ name: name.trim(), kind })
      }}
      onCreated={(made) => onCreated(made.id)}
    >
      {(form) =>
        full ? (
          <p className="text-sm">{FULL}</p>
        ) : (
          <NewText
            form={form}
            name="name"
            label="Name"
            hint={`The heading its fields sit under on ${SECTION_NOUNS[kind].page}.`}
            max={CUSTOM_SECTION_NAME_MAX}
            example={SECTION_EXAMPLES[kind]}
            autoFocus
          />
        )
      }
    </NewRecord>
  )
}
