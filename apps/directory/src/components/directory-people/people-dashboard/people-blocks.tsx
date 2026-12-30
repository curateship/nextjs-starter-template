import * as React from "react"
import { EyeIcon, EyeOffIcon, LayoutDashboardIcon } from "lucide-react"

import { blockView, useBlockMenu } from "@/components/shared/notes/block-card"
import { DashboardsRows } from "@/components/shared/notes/dashboards-rows"
import { blockNode, keepOnPage, type AppBlock } from "@/components/shared/notes/note-block-nodes"
import { PEOPLE_SECTIONS_NODE } from "@/lib/directory-people/people-dashboard-page"
import {
  PEOPLE_LIST_SECTIONS,
  PEOPLE_ROWS,
  PEOPLE_SECTION_LABELS,
  type PeopleListSection,
  type PeopleRow,
  type PeopleSection,
} from "@/lib/directory-people/people-dashboard-search"
import { orderSections } from "@/lib/layout/styling-values"

/**
 * The People dashboard's own block on its left page (task people/01, Part 1),
 * drawn the way the Jobs dashboard's is: **Dashboards**, fixed, with Overview,
 * People and Custom fields, the one showing picked, each with its count. Its ⋮
 * shows and hides every row but Overview and drags them into order.
 *
 * Needs you is a tab of the People row and Roles opens from the left header's
 * ⋮, so neither is a block here (Tyler, 29 Dec 2026).
 */

export type PeopleBlocks = {
  /** Roles is on no row of this block, so nothing is picked while it shows. */
  section: PeopleSection
  onPickSection: (section: PeopleRow) => void
  hiddenSections: readonly PeopleListSection[]
  sectionOrder: readonly PeopleListSection[]
  onSectionsChange: (sections: { hidden: PeopleListSection[]; order: PeopleListSection[] }) => void
  /** Each row's count. Null while it is read. */
  counts: Record<PeopleRow, number | null>
}

const Context = React.createContext<PeopleBlocks | null>(null)

export function PeopleBlocksProvider({ value, children }: { value: PeopleBlocks; children: React.ReactNode }) {
  return <Context.Provider value={value}>{children}</Context.Provider>
}

const listOnly = (sections: readonly string[]): PeopleListSection[] =>
  sections.filter((section): section is PeopleListSection => (PEOPLE_LIST_SECTIONS as readonly string[]).includes(section))

function NotHere() {
  return <p className="p-3 text-xs text-muted-foreground">This block shows on the People dashboard.</p>
}

export function PeopleSectionsBlock() {
  const blocks = React.useContext(Context)
  const hidden: readonly PeopleRow[] = blocks?.hiddenSections ?? []
  const ordered = orderSections(PEOPLE_ROWS, blocks?.sectionOrder)
  const change = blocks?.onSectionsChange
  useBlockMenu(
    change
      ? ordered
          .filter((section) => (PEOPLE_LIST_SECTIONS as readonly string[]).includes(section))
          .map((section) => {
            const isHidden = hidden.includes(section)
            return {
              label: PEOPLE_SECTION_LABELS[section],
              ariaLabel: `${isHidden ? "Show" : "Hide"} ${PEOPLE_SECTION_LABELS[section]}`,
              muted: isHidden,
              keepOpen: true,
              end: isHidden ? <EyeOffIcon aria-hidden /> : <EyeIcon aria-hidden />,
              sortKey: section,
              onSelect: () =>
                change({
                  hidden: listOnly(isHidden ? hidden.filter((other) => other !== section) : [...hidden, section]),
                  order: listOnly(ordered),
                }),
            }
          })
      : undefined,
    change ? (keys) => change({ hidden: listOnly(hidden), order: listOnly(keys) }) : undefined
  )
  if (!blocks) return <NotHere />
  return (
    <DashboardsRows<PeopleSection>
      current={blocks.section}
      onPick={(section) => blocks.onPickSection(section as PeopleRow)}
      sections={ordered
        .filter((section) => section === blocks.section || !hidden.includes(section))
        .map((section) => ({
          key: section,
          label: PEOPLE_SECTION_LABELS[section],
          value: blocks.counts[section]?.toLocaleString(),
        }))}
    />
  )
}

const SectionsView = blockView({
  kind: "directory-people-sections",
  title: "Dashboards",
  icon: <LayoutDashboardIcon />,
  Draw: PeopleSectionsBlock,
  fixed: true,
})

/** Dashboards, fixed and never in the "/" list. */
export const PEOPLE_APP_BLOCKS: readonly AppBlock[] = [
  {
    key: "peopleSections",
    label: "Dashboards",
    icon: LayoutDashboardIcon,
    node: PEOPLE_SECTIONS_NODE,
    extension: keepOnPage(blockNode(PEOPLE_SECTIONS_NODE, {}, SectionsView)),
    offered: false,
  },
]
