import type { ProjectsSections } from "@/lib/api/social/projects-dashboard"
import type { DashboardsBlockRows } from "@/components/shared/three-panel/dashboards-block"
import { orderSections } from "@/lib/layout/styling-values"
import {
  RESEARCH_SECTIONS,
  PROJECTS_LIST_SECTIONS,
  PROJECTS_SECTION_LABELS,
  type ProjectsListSection,
  type ProjectsSection,
} from "@/lib/social/projects-dashboard-search"

/** The one row that stands for Vault, Hooks and Formats. */
const VIRAL = "viral"

const isViral = (section: string) => (RESEARCH_SECTIONS as readonly string[]).includes(section)
const rowOf = (section: string) => (isViral(section) ? VIRAL : section)
/** A row's sections, in the order they were saved in. */
const sectionsOf = (row: string, ordered: readonly ProjectsListSection[]): ProjectsListSection[] => ordered.filter((section) => rowOf(section) === row)

/** Viral's list last shown, which its row opens again. */
let lastViral: ProjectsListSection | null = null

/**
 * The rows of the Projects dashboard's Dashboards block: Overview, then a row
 * per list. Viral is one row for Vault, Hooks and Formats, which are tabs in
 * the middle (Tyler, 27 Nov 2026: "remove the viral block and add a "Viral"
 * link in the dashboard. Clicking on that link will show 3 middle tabs"). It
 * is picked while any of them shows, and opens the one last shown.
 *
 * What is hidden and the dragged order are saved by section, so the one row's
 * eye and place are written back as its three sections.
 */
export function projectsRows({
  section,
  noSection,
  sections,
  counts,
  onPick,
  onRepick,
  onSections,
}: {
  section: ProjectsSection
  /** Something outside the sections shows, such as a commenting block's list, so no row is picked. */
  noSection: boolean
  sections: ProjectsSections
  counts: Partial<Record<ProjectsSection, number | null>>
  onPick: (section: ProjectsSection) => void
  onRepick?: (section: ProjectsSection) => void
  /** Left out until the saved rows are read. */
  onSections?: (next: ProjectsSections) => void
}): DashboardsBlockRows {
  if (isViral(section)) lastViral = section as ProjectsListSection
  const ordered = orderSections(PROJECTS_LIST_SECTIONS, sections.order)
  const hidden = new Set<string>(sections.hidden)
  const keys = [...new Set(ordered.map(rowOf))]
  const open = (row: string): ProjectsSection => {
    if (row !== VIRAL) return row as ProjectsSection
    if (lastViral && !hidden.has(lastViral)) return lastViral
    const inRow = sectionsOf(VIRAL, ordered)
    return inRow.find((one) => !hidden.has(one)) ?? inRow[0]
  }
  return {
    current: noSection ? "" : rowOf(section),
    rows: [
      { key: "overview", label: PROJECTS_SECTION_LABELS.overview, count: counts.overview ?? null, fixed: true },
      ...keys.map((key) => ({
        key,
        label: key === VIRAL ? "Viral" : PROJECTS_SECTION_LABELS[key as ProjectsSection],
        count: key === VIRAL ? null : (counts[key as ProjectsSection] ?? null),
      })),
    ],
    hidden: keys.filter((key) => sectionsOf(key, ordered).every((one) => hidden.has(one))),
    order: keys,
    onPick: (key) => onPick(open(key)),
    onRepick: onRepick && ((key) => onRepick(open(key))),
    onHide: onSections && ((rows) => onSections({ hidden: rows.flatMap((row) => sectionsOf(row, ordered)), order: ordered })),
    onReorder: onSections && ((rows) => onSections({ hidden: sections.hidden, order: rows.flatMap((row) => sectionsOf(row, ordered)) })),
  }
}
