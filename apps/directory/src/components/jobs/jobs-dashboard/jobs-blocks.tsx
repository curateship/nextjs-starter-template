import * as React from "react"
import { EyeIcon, EyeOffIcon, InboxIcon, LayoutDashboardIcon, ShapesIcon } from "lucide-react"

import { blockView, useBlockCount, useBlockMenu } from "@/components/shared/notes/block-card"
import { DashboardsRows } from "@/components/shared/notes/dashboards-rows"
import { blockNode, keepOnPage, type AppBlock } from "@/components/shared/notes/note-block-nodes"
import { SideRows } from "@/components/shared/notes/side-rows"
import type { JobNeedsRow } from "@/lib/api/jobs/jobs-dashboard"
import type { JobKind } from "@/lib/api/jobs/kinds"
import { waitedText, waitedTooLong } from "@/lib/directory/listings-dashboard-page"
import { JOBS_KINDS_NODE, JOBS_NEEDS_NODE, JOBS_SECTIONS_NODE } from "@/lib/jobs/jobs-dashboard-page"
import {
  JOBS_LIST_SECTIONS,
  JOBS_SECTION_LABELS,
  JOBS_SECTIONS,
  type JobsListSection,
  type JobsSection,
} from "@/lib/jobs/jobs-dashboard-search"
import { orderSections } from "@/lib/layout/styling-values"

/**
 * The Jobs dashboard's own "/" blocks on its left page (task jobs/01, Part 1),
 * drawn the way the Events dashboard's are:
 *
 * - **Dashboards**, fixed: Overview, Jobs, Applications, Kinds and Custom
 *   fields, the one showing picked, each with its count. Its ⋮ shows and hides
 *   every row but Overview and drags them into order.
 * - **Needs you**: the jobs and changes waiting for an answer, longest first,
 *   amber from three days. Pressing one opens it under Waiting.
 * - **Kinds**: the site's kinds of job. Pressing one narrows Jobs to it;
 *   pressing it again lets it go.
 */

export type JobsBlocks = {
  section: JobsSection
  onPickSection: (section: JobsSection) => void
  hiddenSections: readonly JobsListSection[]
  sectionOrder: readonly JobsListSection[]
  onSectionsChange: (sections: { hidden: JobsListSection[]; order: JobsListSection[] }) => void
  /** Each row's count. Null while it is read. */
  counts: Record<JobsSection, number | null>
  /** What waits for an answer, and how many there are in all. Null while read. */
  needs: { rows: JobNeedsRow[]; total: number } | null
  onOpenNeed: (id: string) => void
  kinds: JobKind[]
  /** The kind Jobs is narrowed to, or "". */
  activeKind: string
  onKind: (kindId: string) => void
}

const Context = React.createContext<JobsBlocks | null>(null)

export function JobsBlocksProvider({ value, children }: { value: JobsBlocks; children: React.ReactNode }) {
  return <Context.Provider value={value}>{children}</Context.Provider>
}

const listOnly = (sections: readonly string[]): JobsListSection[] =>
  sections.filter((section): section is JobsListSection => (JOBS_LIST_SECTIONS as readonly string[]).includes(section))

function NotHere() {
  return <p className="p-3 text-xs text-muted-foreground">This block shows on the Jobs dashboard.</p>
}

export function JobsSectionsBlock() {
  const blocks = React.useContext(Context)
  const hidden: readonly JobsSection[] = blocks?.hiddenSections ?? []
  const ordered = orderSections(JOBS_SECTIONS, blocks?.sectionOrder)
  const change = blocks?.onSectionsChange
  useBlockMenu(
    change
      ? ordered
          .filter((section) => (JOBS_LIST_SECTIONS as readonly string[]).includes(section))
          .map((section) => {
            const isHidden = hidden.includes(section)
            return {
              label: JOBS_SECTION_LABELS[section],
              ariaLabel: `${isHidden ? "Show" : "Hide"} ${JOBS_SECTION_LABELS[section]}`,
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
          label: JOBS_SECTION_LABELS[section],
          value: blocks.counts[section]?.toLocaleString(),
        }))}
    />
  )
}

function NeedsYouBlock() {
  const blocks = React.useContext(Context)
  useBlockCount(blocks?.needs?.total || undefined)
  if (!blocks) return <NotHere />
  if (!blocks.needs) return <p className="px-4 py-3 text-sm text-muted-foreground">Reading…</p>
  return (
    <SideRows
      empty="Nothing is waiting."
      rows={blocks.needs.rows.map((row) => ({
        key: row.id,
        name: row.title,
        line: row.change ? "Change" : "New job",
        dot: waitedTooLong(row.waitingSince) ? "bg-amber-500" : undefined,
        // A space that never breaks, so "4 days" stays one pill in the narrow panel.
        value: waitedText(row.waitingSince).replace(" ", "\u00a0"),
        onPress: () => blocks.onOpenNeed(row.id),
      }))}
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
        value: kind.jobCount.toLocaleString(),
        picked: blocks.activeKind === kind.id,
        onPress: () => blocks.onKind(blocks.activeKind === kind.id ? "" : kind.id),
      }))}
    />
  )
}

const SectionsView = blockView({
  kind: "directory-jobs-sections",
  title: "Dashboards",
  icon: <LayoutDashboardIcon />,
  Draw: JobsSectionsBlock,
  fixed: true,
})

const NeedsView = blockView({
  kind: "directory-jobs-needs",
  title: "Needs you",
  icon: <InboxIcon />,
  Draw: NeedsYouBlock,
})

const KindsView = blockView({
  kind: "directory-jobs-kinds",
  title: "Kinds",
  icon: <ShapesIcon />,
  Draw: KindsBlock,
})

/** Dashboards (fixed, never in the "/" list), then Needs you and Kinds under Advanced blocks. */
export const JOBS_APP_BLOCKS: readonly AppBlock[] = [
  {
    key: "jobsSections",
    label: "Dashboards",
    icon: LayoutDashboardIcon,
    node: JOBS_SECTIONS_NODE,
    extension: keepOnPage(blockNode(JOBS_SECTIONS_NODE, {}, SectionsView)),
    offered: false,
  },
  {
    key: "jobsNeeds",
    label: "Needs you",
    icon: InboxIcon,
    node: JOBS_NEEDS_NODE,
    extension: blockNode(JOBS_NEEDS_NODE, {}, NeedsView),
  },
  {
    key: "jobsKinds",
    label: "Kinds",
    icon: ShapesIcon,
    node: JOBS_KINDS_NODE,
    extension: blockNode(JOBS_KINDS_NODE, {}, KindsView),
  },
]
