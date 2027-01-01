import * as React from "react"
import { ExternalLinkIcon, ShapesIcon } from "lucide-react"

import type { CrmFrame } from "@/components/crm/crm-frame"
import { EmptyRecord } from "@/components/crm/record-frame"
import { deleteBulk } from "@/components/directory/record-bulk"
import { NewTypeDropdown } from "@/components/directory/types/new-type-dropdown"
import { type SiteType, type SiteTypes, writtenOn } from "@/components/directory/types/site-types"
import { COLOR_OPTIONS, ColorChip, TypeMark } from "@/components/directory/types/type-mark"
import { TypeRecord } from "@/components/directory/types/type-record"
import type { RecordAction } from "@/components/shared/record-footer"
import { ChoiceCell, LinkCell } from "@/components/shared/table-cells"
import { NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import { deleteAction, duplicateAction, moveActions, useRecordWork } from "@/components/shared/three-panel/record-actions"
import { type ListColumn, RecordsList, useRecordsList } from "@/components/shared/three-panel/records-list"
import { copyName } from "@/lib/directory/copy-name"
import type { ListingTypeColor } from "@/lib/directory/listing-types"
import { plural } from "@/lib/format/plural"
import { useListSearchNavigate } from "@/lib/nav/list-search"

const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1)

/**
 * A site's own short list of names, each with a colour: listing types, job
 * types, post types, property types, place types and People's roles, each a
 * row in the left panel. One list and one record for all six
 * (Tyler's polish pick, 31 Dec 2026); `site-types.ts` holds what differs.
 *
 * The order is the one every filter and public page lists them in, so the
 * columns don't sort. A row drags by its grip, and Move up and Move down are
 * in its right-click menu and the open one's ⋮.
 */
export function SiteTypesSection<Row extends SiteType>({
  types,
  data,
  search,
  frame,
  onChanged,
}: {
  types: SiteTypes<Row>
  data: Row[]
  search: { q?: string; open?: string }
  frame: CrmFrame
  /** Something changed: the counts on the left and the list read again. */
  onChanged: () => Promise<unknown>
}) {
  const { noun, icons, cards, counted, page, api } = types
  const setListSearch = useListSearchNavigate()
  const q = search.q ?? ""
  const rows = React.useMemo(() => {
    const needle = q.trim().toLowerCase()
    return needle ? data.filter((row) => `${row.name} ${row.pluralName ?? ""}`.toLowerCase().includes(needle)) : data
  }, [data, q])
  const openId = search.open
  const openRow = data.find((row) => row.id === openId) ?? null
  const work = useRecordWork({ describeError: api.message, refresh: onChanged })
  const list = useRecordsList({ noun, rows, openId, filterKey: q, listKey: q, work, describeError: api.message })
  const { ticked } = list

  const saveOrder = (ids: string[]) =>
    work.run(async () => {
      await api.order(ids)
      await onChanged()
    })
  /** A copy last in the list, under a free name. Nothing has it yet, and it opens on the right. */
  const duplicate = (id: string) =>
    void work.run(async () => {
      // What is being typed in the open one is saved first, so the copy has it.
      const now = await work.many([id], api.load)
      const row = now.find((each) => each.id === id)
      if (!row) throw new Error(`That ${noun.one} no longer exists.`)
      const made = await api.create({
        ...writtenOn(row),
        name: copyName(row.name, types.nameMax, now.map((each) => each.name)),
        // Guessed again from the copy's own name.
        pluralName: undefined,
      })
      await onChanged()
      setListSearch({ open: made.id, q: undefined })
    })
  const goes = (going: Row[]) => types.goes?.(going) ?? deleteWords(types, going)

  const actionsOf = (row: Row): RecordAction[] => [
    ...(page
      ? [
          {
            tick: "page",
            label: "Open its page",
            short: "Page",
            icon: ExternalLinkIcon,
            refusal: page.isUp(row) ? null : page.why,
            act: () => void window.open(`${page.under}${row.slug}`, "_blank", "noopener"),
          },
        ]
      : []),
    ...moveActions(data.map((each) => each.id), row.id, (ids) => void saveOrder(ids)),
    duplicateAction(() => duplicate(row.id)),
    deleteAction({
      title: `Delete ${row.name}?`,
      description: goes([row]),
      describeError: api.message,
      work: () => list.deleteMany(() => api.remove([row.id])),
    }),
  ]

  const columns: ListColumn<Row, string>[] = [
    {
      key: "count",
      label: counted.label,
      sortable: false,
      cellClassName: "tabular-nums",
      cell: (row) => {
        const count = counted.of(row).toLocaleString("en-US")
        return counted.of(row) ? (
          <LinkCell {...counted.link(row)} aria-label={`${count} ${plural(counted.of(row), counted.one, counted.many)} of ${row.name}`}>
            {count}
          </LinkCell>
        ) : (
          count
        )
      },
    },
    {
      key: "color",
      label: "Colour",
      sortable: false,
      className: "hidden md:hidden @lg:table-cell",
      cell: (row) => (
        <ChoiceCell<ListingTypeColor>
          label={`Colour of ${row.name}`}
          value={row.color}
          options={COLOR_OPTIONS}
          onPick={(color) => work.saves(row.id, () => api.save(row.id, { color } as Partial<Row>))}
        >
          {(color) => <ColorChip small color={color} />}
        </ChoiceCell>
      ),
    },
    ...(cards
      ? [
          {
            key: "cards",
            label: "Cards",
            sortable: false,
            className: "hidden md:hidden @xl:table-cell",
            cell: (row: Row) => (
              <ChoiceCell<string>
                label={`Cards of ${row.name}`}
                value={row.cardStyle ?? ""}
                options={cards}
                onPick={(cardStyle) => work.saves(row.id, () => api.save(row.id, { cardStyle } as Partial<Row>))}
              >
                {(cardStyle) => cards.find((each) => each.value === cardStyle)?.label}
              </ChoiceCell>
            ),
          },
        ]
      : []),
  ]

  const middle = (
    <RecordsList<Row, string>
      name={types.key}
      list={list}
      rows={rows}
      onOrder={saveOrder}
      heading={{ icon: ShapesIcon, label: types.title }}
      search={{ value: q, label: `Search ${noun.many} by name` }}
      primary={
        <NewTypeDropdown
          types={types}
          onCreated={async (id) => {
            await onChanged()
            setListSearch({ open: id, q: undefined })
          }}
        />
      }
      main={{
        key: "name",
        label: capital(noun.one),
        sortable: false,
        cell: (row) => ({ lead: <TypeMark icon={icons?.draw(row.icon) ?? <ShapesIcon />} color={row.color} />, name: row.name }),
      }}
      columns={columns}
      sort="name"
      direction="asc"
      onSort={() => undefined}
      actions={actionsOf}
      bulk={{ actions: [deleteBulk(list, goes(data.filter((row) => ticked.includes(row.id))), () => api.remove(ticked))] }}
      empty={
        q.trim() ? (
          <NoMatches words={q} noun={noun.many} onClear={() => setListSearch({ q: undefined })} />
        ) : (
          `No ${noun.many} yet. Make the first one with New ${noun.one}.`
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
      label: capital(noun.one),
      showLabel: `Show the ${noun.one}`,
      content: openRow ? (
        <TypeRecord
          key={`${openRow.id}-${work.version}`}
          types={types}
          row={openRow}
          work={work}
          actionsOf={actionsOf}
          onSaved={() => void onChanged()}
        />
      ) : (
        <EmptyRecord
          title={capital(noun.one)}
          icon={<ShapesIcon aria-hidden />}
          line={q.trim() ? NO_MATCH_LINE : `Make a ${noun.one} with New ${noun.one} to see it here.`}
          hideLabel={`Hide the ${noun.one}`}
        />
      ),
    },
  })
}

/** What deleting takes with it: the records stay, and lose the name. */
function deleteWords<Row extends SiteType>({ counted, page }: SiteTypes<Row>, rows: Row[]) {
  const one = rows.length === 1
  const used = rows.reduce((sum, row) => sum + counted.of(row), 0)
  const pages = page ? ` ${one ? "Its page stops" : "Their pages stop"} opening.` : ""
  if (!used) return `No ${counted.one} has ${one ? "it" : "them"}.${pages}`
  return `${used.toLocaleString("en-US")} ${plural(used, `${counted.one} goes`, `${counted.many} go`)} back to None. No ${counted.one} is deleted.${pages}`
}
