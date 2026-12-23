import * as React from "react"
import { EyeIcon, EyeOffIcon, InboxIcon, LayoutDashboardIcon, ShapesIcon } from "lucide-react"

import { blockView, useBlockCount, useBlockMenu } from "@/components/shared/notes/block-card"
import { DashboardsRows } from "@/components/shared/notes/dashboards-rows"
import { blockNode, keepOnPage, type AppBlock } from "@/components/shared/notes/note-block-nodes"
import { SideRows } from "@/components/shared/notes/side-rows"
import type { RealEstateKind } from "@/lib/api/real-estate/kinds"
import type { RealEstateNeedsRow } from "@/lib/api/real-estate/real-estate-dashboard"
import { waitedText, waitedTooLong } from "@/lib/directory/listings-dashboard-page"
import { PROPERTY_REPORT_REASON_LABELS } from "@/lib/directory/report-reasons"
import { orderSections } from "@/lib/layout/styling-values"
import {
  REAL_ESTATE_KINDS_NODE,
  REAL_ESTATE_NEEDS_NODE,
  REAL_ESTATE_SECTIONS_NODE,
} from "@/lib/real-estate/real-estate-dashboard-page"
import {
  REAL_ESTATE_LIST_SECTIONS,
  REAL_ESTATE_SECTION_LABELS,
  REAL_ESTATE_SECTIONS,
  type RealEstateListSection,
  type RealEstateSection,
} from "@/lib/real-estate/real-estate-dashboard-search"

/**
 * The Real estate dashboard's own "/" blocks on its left page (task
 * real-estate/01, Part 1), drawn the way the Jobs dashboard's are:
 *
 * - **Dashboards**, fixed: Overview, Properties, Kinds and Custom fields, the
 *   one showing picked, each with its count. Its ⋮ shows and hides every row
 *   but Overview and drags them into order.
 * - **Needs you**: the properties and changes waiting for an answer, longest
 *   first, amber from three days. A click on one opens it under Waiting.
 *   While the Real estate page is switched off its first row says so, and a
 *   click opens the page's switch in Admin → Pages.
 * - **Kinds**: the site's kinds of property. A click on one narrows Properties
 *   to it; a second click lets it go.
 */

export type RealEstateBlocks = {
  section: RealEstateSection
  onPickSection: (section: RealEstateSection) => void
  hiddenSections: readonly RealEstateListSection[]
  sectionOrder: readonly RealEstateListSection[]
  onSectionsChange: (sections: { hidden: RealEstateListSection[]; order: RealEstateListSection[] }) => void
  /** Each row's count. Null while it is read. */
  counts: Record<RealEstateSection, number | null>
  /** What waits for an answer, and how many there are in all. Null while read. */
  needs: { rows: RealEstateNeedsRow[]; total: number } | null
  /** A waiting property opens on the Waiting tab. A report opens on the Reports row of Listings. */
  onOpenNeed: (row: RealEstateNeedsRow) => void
  /** True while the Real estate page is switched off, so visitors see no property. */
  pageOff: boolean
  /** Opens the Real estate page's switch in Admin → Pages. */
  onOpenPageSwitch: () => void
  kinds: RealEstateKind[]
  /** The kind Properties is narrowed to, or "". */
  activeKind: string
  onKind: (kindId: string) => void
}

const Context = React.createContext<RealEstateBlocks | null>(null)

export function RealEstateBlocksProvider({ value, children }: { value: RealEstateBlocks; children: React.ReactNode }) {
  return <Context.Provider value={value}>{children}</Context.Provider>
}

const listOnly = (sections: readonly string[]): RealEstateListSection[] =>
  sections.filter((section): section is RealEstateListSection => (REAL_ESTATE_LIST_SECTIONS as readonly string[]).includes(section))

function NotHere() {
  return <p className="p-3 text-xs text-muted-foreground">This block shows on the Real estate dashboard.</p>
}

export function RealEstateSectionsBlock() {
  const blocks = React.useContext(Context)
  const hidden: readonly RealEstateSection[] = blocks?.hiddenSections ?? []
  const ordered = orderSections(REAL_ESTATE_SECTIONS, blocks?.sectionOrder)
  const change = blocks?.onSectionsChange
  useBlockMenu(
    change
      ? ordered
          .filter((section) => (REAL_ESTATE_LIST_SECTIONS as readonly string[]).includes(section))
          .map((section) => {
            const isHidden = hidden.includes(section)
            return {
              label: REAL_ESTATE_SECTION_LABELS[section],
              ariaLabel: `${isHidden ? "Show" : "Hide"} ${REAL_ESTATE_SECTION_LABELS[section]}`,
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
    <DashboardsRows
      current={blocks.section}
      onPick={blocks.onPickSection}
      sections={ordered
        .filter((section) => section === blocks.section || !hidden.includes(section))
        .map((section) => ({
          key: section,
          label: REAL_ESTATE_SECTION_LABELS[section],
          value: blocks.counts[section]?.toLocaleString(),
        }))}
    />
  )
}

function NeedsYouBlock() {
  const blocks = React.useContext(Context)
  const pageOff = blocks?.pageOff ?? false
  useBlockCount((blocks?.needs?.total ?? 0) + (pageOff ? 1 : 0) || undefined)
  if (!blocks) return <NotHere />
  if (!blocks.needs) return <p className="px-4 py-3 text-sm text-muted-foreground">Reading…</p>
  return (
    <SideRows
      empty="Nothing is waiting."
      rows={[
        // First, because nothing below it reaches a visitor until the page is on.
        ...(pageOff
          ? [
              {
                key: "page-off",
                name: "Real estate page",
                line: "Switched off",
                dot: "bg-amber-500",
                onPress: blocks.onOpenPageSwitch,
              },
            ]
          : []),
        ...blocks.needs.rows.map((row) => ({
          key: row.id,
          name: row.title,
          line: row.report ? `Report: ${PROPERTY_REPORT_REASON_LABELS[row.report]}` : row.change ? "Change" : "New property",
          dot: row.report ? "bg-destructive" : waitedTooLong(row.waitingSince) ? "bg-amber-500" : undefined,
          // A space that never breaks, so "4 days" stays one pill in the narrow panel.
          value: waitedText(row.waitingSince).replace(" ", "\u00a0"),
          onPress: () => blocks.onOpenNeed(row),
        })),
      ]}
    />
  )
}

function KindsBlock() {
  const blocks = React.useContext(Context)
  useBlockCount(blocks?.kinds.length || undefined)
  if (!blocks) return <NotHere />
  return (
    <SideRows
      empty="No kinds yet. Make them in the Kinds row."
      rows={blocks.kinds.map((kind) => ({
        key: kind.id,
        name: kind.name,
        value: kind.propertyCount.toLocaleString(),
        picked: blocks.activeKind === kind.id,
        onPress: () => blocks.onKind(blocks.activeKind === kind.id ? "" : kind.id),
      }))}
    />
  )
}

const SectionsView = blockView({
  kind: "directory-real-estate-sections",
  title: "Dashboards",
  icon: <LayoutDashboardIcon />,
  Draw: RealEstateSectionsBlock,
  fixed: true,
})

const NeedsView = blockView({
  kind: "directory-real-estate-needs",
  title: "Needs you",
  icon: <InboxIcon />,
  Draw: NeedsYouBlock,
})

const KindsView = blockView({
  kind: "directory-real-estate-kinds",
  title: "Kinds",
  icon: <ShapesIcon />,
  Draw: KindsBlock,
})

/** Dashboards (fixed, never in the "/" list), then Needs you and Kinds under Advanced blocks. */
export const REAL_ESTATE_APP_BLOCKS: readonly AppBlock[] = [
  {
    key: "realEstateSections",
    label: "Dashboards",
    icon: LayoutDashboardIcon,
    node: REAL_ESTATE_SECTIONS_NODE,
    extension: keepOnPage(blockNode(REAL_ESTATE_SECTIONS_NODE, {}, SectionsView)),
    offered: false,
  },
  {
    key: "realEstateNeeds",
    label: "Needs you",
    icon: InboxIcon,
    node: REAL_ESTATE_NEEDS_NODE,
    extension: blockNode(REAL_ESTATE_NEEDS_NODE, {}, NeedsView),
  },
  {
    key: "realEstateKinds",
    label: "Kinds",
    icon: ShapesIcon,
    node: REAL_ESTATE_KINDS_NODE,
    extension: blockNode(REAL_ESTATE_KINDS_NODE, {}, KindsView),
  },
]
