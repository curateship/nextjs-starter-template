import * as React from "react"
import { EyeIcon, EyeOffIcon, LayoutDashboardIcon } from "lucide-react"

import { blockView, useBlockMenu } from "@/components/shared/notes/block-card"
import { DashboardsRows } from "@/components/shared/notes/dashboards-rows"
import { blockNode, keepOnPage, type AppBlock } from "@/components/shared/notes/note-block-nodes"
import { NEWSLETTER_SECTIONS_NODE } from "@/lib/newsletters/dashboard-page"
import {
  NEWSLETTER_LIST_SECTIONS,
  NEWSLETTER_SECTIONS,
  NEWSLETTER_SECTION_LABELS,
  type NewsletterListSection,
  type NewsletterSection,
} from "@/lib/newsletters/dashboard-search"
import { orderSections } from "@/lib/layout/styling-values"

/**
 * The Newsletters dashboard's own block on its left page (task newsletters/01,
 * Part 4), drawn the way the City tracker dashboard's is: **Dashboards**, fixed,
 * with Overview, Newsletters and Subscribers, the one showing picked, each with
 * its count. Its ⋮ shows and hides every row but Overview and drags them into
 * order. Needs you and Templates are tabs of the Newsletters row, not rows here.
 */

export type NewsletterBlocks = {
  section: NewsletterSection
  onPickSection: (section: NewsletterSection) => void
  hiddenSections: readonly NewsletterListSection[]
  sectionOrder: readonly NewsletterListSection[]
  onSectionsChange: (sections: { hidden: NewsletterListSection[]; order: NewsletterListSection[] }) => void
  /** Each row's count. Null while it is read. */
  counts: Record<NewsletterSection, number | null>
}

const Context = React.createContext<NewsletterBlocks | null>(null)

export function NewsletterBlocksProvider({ value, children }: { value: NewsletterBlocks; children: React.ReactNode }) {
  return <Context.Provider value={value}>{children}</Context.Provider>
}

const listOnly = (sections: readonly string[]): NewsletterListSection[] =>
  sections.filter((section): section is NewsletterListSection => (NEWSLETTER_LIST_SECTIONS as readonly string[]).includes(section))

function NotHere() {
  return <p className="p-3 text-xs text-muted-foreground">This block shows on the Newsletters dashboard.</p>
}

export function NewsletterSectionsBlock() {
  const blocks = React.useContext(Context)
  const hidden: readonly NewsletterSection[] = blocks?.hiddenSections ?? []
  const ordered = orderSections(NEWSLETTER_SECTIONS, blocks?.sectionOrder)
  const change = blocks?.onSectionsChange
  useBlockMenu(
    change
      ? ordered
          .filter((section) => (NEWSLETTER_LIST_SECTIONS as readonly string[]).includes(section))
          .map((section) => {
            const isHidden = hidden.includes(section)
            return {
              label: NEWSLETTER_SECTION_LABELS[section],
              ariaLabel: `${isHidden ? "Show" : "Hide"} ${NEWSLETTER_SECTION_LABELS[section]}`,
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
    <DashboardsRows<NewsletterSection>
      current={blocks.section}
      onPick={blocks.onPickSection}
      sections={ordered
        .filter((section) => section === blocks.section || !hidden.includes(section))
        .map((section) => ({
          key: section,
          label: NEWSLETTER_SECTION_LABELS[section],
          value: blocks.counts[section]?.toLocaleString(),
        }))}
    />
  )
}

const SectionsView = blockView({
  kind: "newsletter-sections",
  title: "Dashboards",
  icon: <LayoutDashboardIcon />,
  Draw: NewsletterSectionsBlock,
  fixed: true,
})

/** Dashboards, fixed and never in the "/" list. */
export const NEWSLETTER_APP_BLOCKS: readonly AppBlock[] = [
  {
    key: "newsletterSections",
    label: "Dashboards",
    icon: LayoutDashboardIcon,
    node: NEWSLETTER_SECTIONS_NODE,
    extension: keepOnPage(blockNode(NEWSLETTER_SECTIONS_NODE, {}, SectionsView)),
    offered: false,
  },
]
