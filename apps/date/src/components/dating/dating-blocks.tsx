import * as React from "react"
import { EyeIcon, EyeOffIcon, HeartIcon, LayoutDashboardIcon } from "lucide-react"

import { blockView, useBlockCount, useBlockMenu } from "@/components/shared/notes/block-card"
import { DashboardsRows } from "@/components/shared/notes/dashboards-rows"
import { blockNode, keepOnPage, type AppBlock } from "@/components/shared/notes/note-block-nodes"
import { SideRows, type SideRow } from "@/components/shared/notes/side-rows"
import type { DatingDashboard } from "@/lib/api/dating/dashboard"
import { DATING_LEADS_NODE, DATING_SECTIONS_NODE, type DatingSections } from "@/lib/dating/dating-page"
import { LEAD_GROUP_WORDS, LEAD_TAB_WORDS, LEAD_TABS, leadGroupCounts, type LeadGroup, type LeadTab } from "@/lib/dating/leads"
import { orderSections } from "@/lib/layout/styling-values"

import { LEAD_DOT } from "./lead-status-style"

/**
 * The Dating dashboard's own "/" blocks on its left page (task
 * "features/07-three-panel-design"). They keep no values of their own: the
 * dashboard hands everything down through `DatingBlocksProvider`, so the
 * blocks read the same rows the list and the right panel do. Their counts are
 * always every app's together, whichever app's tab the list is on.
 *
 * - **Dashboards**, fixed: Overview, Leads, Matches and Dates, each with its count.
 * - **Leads**: the groups, each narrowing the list in place.
 *
 * Needs you, Phone, Apps, Second Look and My Tinder profile were blocks here
 * until 24 Dec 2026 (task "Misc/misc"): the phone, the apps and the profile
 * are in the ⋮ (`dating-menu.tsx`), and Second Look is part of Waiting on you.
 */
export type DatingBlocks = {
  data: DatingDashboard
  section: LeadTab
  onPickSection: (section: LeadTab) => void
  /** Overview counts its widgets; null while that is read. */
  widgetCount: number | null
  /** The rows of each list section, as the list would show them unfiltered. */
  sectionCounts: Record<Exclude<LeadTab, "overview">, number>
  /** Null while they are read. */
  sections: DatingSections | null
  onHiddenSectionsChange: (hidden: Exclude<LeadTab, "overview">[]) => void
  onSectionOrderChange: (order: string[]) => void
  group: LeadGroup | undefined
  onGroup: (group: LeadGroup) => void
}

const DatingBlocksContext = React.createContext<DatingBlocks | null>(null)

export const DatingBlocksProvider = DatingBlocksContext.Provider

function useDatingBlocks(): DatingBlocks | null {
  return React.useContext(DatingBlocksContext)
}

/** What a block says away from the Dating dashboard, where it has nothing to read. */
function Elsewhere() {
  return <p className="p-3 text-xs text-muted-foreground">This block shows on the Dating dashboard.</p>
}

/** The groups the Leads block lists, in the order a lead needs the member. */
const GROUPS: LeadGroup[] = ["waiting", "new", "liked", "matched", "chatting", "date", "dated"]

/**
 * The fixed Dashboards block: Overview, Leads, Matches and Dates (task
 * "features/07-three-panel-design": the middle header's tabs became these
 * rows). Its ⋮ hides or shows each row and drags them into a new order, as
 * every Dashboards block does (Tyler, 11 Nov 2026: "add this same feature for
 * all apps that has dashboards block"). Overview stays first.
 */
export function DatingSectionsBlock() {
  const blocks = useDatingBlocks()
  const hidden = blocks?.sections?.hidden ?? []
  const change = blocks?.onHiddenSectionsChange
  const ordered = orderSections(LEAD_TABS, blocks?.sections?.order)
  useBlockMenu(
    change
      ? ordered
          .filter((tab): tab is Exclude<LeadTab, "overview"> => tab !== "overview")
          .map((tab) => {
            const isHidden = hidden.includes(tab)
            return {
              label: LEAD_TAB_WORDS[tab],
              ariaLabel: `${isHidden ? "Show" : "Hide"} ${LEAD_TAB_WORDS[tab]}`,
              muted: isHidden,
              keepOpen: true,
              end: isHidden ? <EyeOffIcon aria-hidden /> : <EyeIcon aria-hidden />,
              sortKey: tab,
              onSelect: () => change(isHidden ? hidden.filter((other) => other !== tab) : [...hidden, tab]),
            }
          })
      : undefined,
    blocks?.onSectionOrderChange
  )
  if (!blocks) return <Elsewhere />
  return (
    <DashboardsRows
      current={blocks.section}
      onPick={blocks.onPickSection}
      sections={ordered
        .filter((tab) => tab === blocks.section || tab === "overview" || !(hidden as string[]).includes(tab))
        .map((tab) => ({
          key: tab,
          label: LEAD_TAB_WORDS[tab],
          value:
            tab === "overview"
              ? blocks.widgetCount === null
                ? undefined
                : blocks.widgetCount.toLocaleString()
              : blocks.sectionCounts[tab].toLocaleString(),
        }))}
    />
  )
}

/**
 * The lead groups, each with its dot and count. On a list it narrows the list
 * in place, keeping the other filters; on Overview it opens Leads narrowed.
 * Pressing the picked one again lets go. Over leads are left out of the count.
 */
export function LeadsBlock() {
  const blocks = useDatingBlocks()
  const live = blocks ? blocks.data.leads.filter((lead) => lead.status !== "over").length : undefined
  useBlockCount(live)
  if (!blocks) return <Elsewhere />
  const counts = leadGroupCounts(blocks.data.leads)
  const rows: SideRow[] = GROUPS.map((group) => ({
    key: group,
    name: LEAD_GROUP_WORDS[group],
    dot: LEAD_DOT[group],
    value: counts[group].toLocaleString(),
    picked: blocks.section !== "overview" && blocks.group === group,
    onPress: () => blocks.onGroup(group),
  }))
  return <SideRows rows={rows} empty="" showAll />
}

/** The page's own blocks: Dashboards, fixed and never in the "/" list, then Leads. */
export const DATING_BLOCKS: readonly AppBlock[] = [
  {
    key: "sections",
    label: "Dashboards",
    icon: LayoutDashboardIcon,
    node: DATING_SECTIONS_NODE,
    extension: keepOnPage(
      blockNode(
        DATING_SECTIONS_NODE,
        {},
        blockView({ kind: "dating-sections", title: "Dashboards", icon: <LayoutDashboardIcon />, Draw: DatingSectionsBlock, fixed: true })
      )
    ),
    offered: false,
  },
  {
    key: "leads",
    label: "Leads",
    icon: HeartIcon,
    node: DATING_LEADS_NODE,
    extension: blockNode(DATING_LEADS_NODE, {}, blockView({ kind: "dating-leads", title: "Leads", icon: <HeartIcon />, Draw: LeadsBlock })),
    offered: true,
  },
]
