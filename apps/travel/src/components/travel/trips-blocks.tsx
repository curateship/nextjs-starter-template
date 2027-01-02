import * as React from "react"
import { EllipsisVerticalIcon, PencilIcon, TagsIcon, Trash2Icon } from "lucide-react"

import { CrmRowMenu, type RowMenuItem } from "@/components/crm/crm-row"
import { FoldingMenu, MenuAction } from "@/components/shared/folding-menu"
import { blockView, useBlockCount } from "@/components/shared/notes/block-card"
import { blockNode, type AppBlock } from "@/components/shared/notes/note-block-nodes"
import { SideRows } from "@/components/shared/notes/side-rows"
import { dashboardsBlock } from "@/components/shared/three-panel/dashboards-block"
import type { TagAsked } from "@/components/travel/trip-tag-questions"
import { Button } from "@/components/ui/button"
import { NO_TAGS_LINE } from "@/lib/travel/trips-lists"
import { TRIPS_SECTIONS_NODE, TRIPS_TAGS_NODE } from "@/lib/travel/trips-page"

/**
 * What the Tags block on the Trips dashboard's left page draws, handed down
 * through `TripsBlocksProvider`. The block itself keeps no values.
 */
export type TripsBlocks = {
  /** Every tag on the person's trips with how many trips carry it, A to Z. */
  tags: { tag: string; count: number }[]
  /** The tag the Trips table is narrowed to, or "". */
  activeTag: string
  /** Narrows the Trips table to a tag; "" lets it go. */
  onTag: (tag: string) => void
  /** Opens a tag's Rename or Delete question (Travel features 8, part 9). Null with no signal. */
  onAskTag: ((asked: TagAsked) => void) | null
}

const TripsBlocksContext = React.createContext<TripsBlocks | null>(null)

export function TripsBlocksProvider({ value, children }: { value: TripsBlocks; children: React.ReactNode }) {
  return <TripsBlocksContext.Provider value={value}>{children}</TripsBlocksContext.Provider>
}

/** What a block shows on a page with no Trips dashboard behind it. */
function NotHere() {
  return <p className="p-3 text-xs text-muted-foreground">This block shows on the Trips dashboard.</p>
}

/**
 * Tags: every tag on the person's trips, with how many trips carry it.
 * Pressing one shows the Trips table narrowed to it; pressing it again lets
 * it go. It takes the place of the Trips table's tag dropdown. A right-click
 * on a tag, or its ⋮, has Rename and Delete, which change every trip that has
 * it (Travel features 8, part 9).
 */
export function TagsBlock() {
  const blocks = React.useContext(TripsBlocksContext)
  useBlockCount(blocks?.tags.length || undefined)
  const [clicked, setClicked] = React.useState<{ tag: string; x: number; y: number } | null>(null)
  if (!blocks) return <NotHere />
  const ask = blocks.onAskTag
  const itemsFor = (tag: string): RowMenuItem[] =>
    ask
      ? [
          { label: "Rename", icon: <PencilIcon className="size-4" />, onSelect: () => ask({ tag, what: "rename" }) },
          { label: "Delete", icon: <Trash2Icon className="size-4" />, destructive: true, onSelect: () => ask({ tag, what: "delete" }) },
        ]
      : []
  return (
    // The rows are the shell's and have no right-click, so it is caught round them and the row found by its own ⋮.
    <div
      onContextMenu={(event) => {
        const target = event.target as Node
        const row = [...event.currentTarget.querySelectorAll<HTMLElement>("[data-tag]")].find((each) => each.closest("div")!.contains(target))
        if (!row) return
        event.preventDefault()
        setClicked({ tag: row.dataset.tag!, x: event.clientX, y: event.clientY })
      }}
    >
      <SideRows
        empty={NO_TAGS_LINE}
        rows={blocks.tags.map(({ tag, count }) => ({
          key: tag,
          name: tag,
          value: count.toLocaleString(),
          picked: blocks.activeTag === tag,
          onPress: () => blocks.onTag(blocks.activeTag === tag ? "" : tag),
          menu: ask ? <TagMenu tag={tag} items={itemsFor(tag)} /> : undefined,
        }))}
      />
      {clicked && ask ? (
        <CrmRowMenu
          key={`${clicked.tag}-${clicked.x}-${clicked.y}`}
          at={clicked}
          massSelect={null}
          items={itemsFor(clicked.tag)}
          onClose={() => setClicked(null)}
        />
      ) : null}
    </div>
  )
}

/**
 * A tag's ⋮, in the place of its count while the row is pointed at, as a segment's is in the CRM's own block. It is
 * the shell's menu of actions (`FoldingMenu`), as wide as its longest row.
 */
function TagMenu({ tag, items }: { tag: string; items: RowMenuItem[] }) {
  const [open, setOpen] = React.useState(false)
  return (
    <FoldingMenu
      label={`More for ${tag}`}
      fit
      open={open}
      onOpenChange={setOpen}
      trigger={
        <Button type="button" variant="ghost" size="icon-sm" data-tag={tag} aria-label={`More for ${tag}`} className="text-muted-foreground">
          <EllipsisVerticalIcon className="size-4" />
        </Button>
      }
    >
      {items.map((item) => (
        <MenuAction
          key={item.label}
          icon={item.icon}
          destructive={item.destructive}
          onClick={() => {
            setOpen(false)
            item.onSelect()
          }}
        >
          {item.label}
        </MenuAction>
      ))}
    </FoldingMenu>
  )
}

const TagsBlockView = blockView({
  kind: "trips-tags",
  title: "Tags",
  icon: <TagsIcon />,
  Draw: TagsBlock,
})

/**
 * Every block the Trips page knows: Dashboards (fixed, never in the "/"
 * list), then Tags under Advanced blocks. Their node names are
 * `TRIPS_PAGE_BLOCK_TYPES`, which the server cleans a saved page with.
 */
export const TRIPS_APP_BLOCKS: readonly AppBlock[] = [
  dashboardsBlock({ key: "tripsSections", node: TRIPS_SECTIONS_NODE, kind: "trips-sections" }),
  {
    key: "tripsTags",
    label: "Tags",
    icon: TagsIcon,
    node: TRIPS_TAGS_NODE,
    extension: blockNode(TRIPS_TAGS_NODE, {}, TagsBlockView),
  },
]
