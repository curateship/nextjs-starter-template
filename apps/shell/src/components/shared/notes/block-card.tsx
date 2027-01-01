import * as React from "react"
import { createPortal } from "react-dom"
import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react"
import { DndContext, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core"
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import { ArrowDownIcon, ArrowUpIcon, EllipsisVerticalIcon, GripVerticalIcon, Trash2Icon } from "lucide-react"

import { FoldHeading } from "@/components/shared/notes/fold-heading"
import { QuestionDropdown } from "@/components/shared/clicked-dropdown"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Collapsible,
  CollapsibleContent,
} from "@/components/ui/collapsible"
import {
  collapseStorageKey,
  useRememberedCollapse,
} from "@/lib/remembered-choice"
import { cn } from "@/lib/utils"

/**
 * The card every app's "/" block draws in, copied from Trade's
 * `trade-block-views.tsx` (Tyler, 7 Nov 2026: "Add this card styling to the
 * skill", and for the CRM the same day: "we need to use trade's card design
 * though"). A solid light grey block, its title on a heading band, and what
 * it shows on one white tile 3px inside it. An app's block keeps no values:
 * it draws what the app's screen already knows, which the screen hands down
 * through a context of the app's own around the page.
 */

/**
 * What a panel inside a block can reach of the block's heading row: a spot
 * for its own buttons (the scanner's cog, the folder plus), the count beside
 * the title, and whether the block is open.
 */
export type BlockHeading = {
  actions: HTMLElement | null
  setCount: (count: number | undefined) => void
  setMenu: (items: BlockMenuItem[] | undefined) => void
  /** Called with the rows' `sortKey`s in their new order after a drag. */
  setReorder: (reorder: ((keys: string[]) => void) | undefined) => void
  open: boolean
}

/** One row a panel adds to its block's ⋮, above Delete block. */
export type BlockMenuItem = {
  label: string
  icon?: React.ReactNode
  onSelect: () => void
  /** At the row's end, such as the eye on a show-or-hide row. */
  end?: React.ReactNode
  /** Greyed, such as a section that is hidden. */
  muted?: boolean
  /** Pressing it leaves the menu open, for the next press (a show-or-hide list). */
  keepOpen?: boolean
  /** Read out in place of the label, such as "Hide Users". */
  ariaLabel?: string
  /**
   * Given, the row has a grip and drags into a new order among the other
   * rows that have one (Tyler, 9 Nov 2026: "I want to be able to drag and
   * drop dashboard item positions", of the Dashboards block's ⋮).
   */
  sortKey?: string
}

/** Exported so a panel's tests can stand in for the block around it. */
export const BlockHeadingContext = React.createContext<BlockHeading | null>(null)

/** Puts its children in the block's heading row, before the ⋮. Outside a block it draws them where it is. */
export function BlockHeadingActions({
  children,
}: {
  children: React.ReactNode
}) {
  const heading = React.useContext(BlockHeadingContext)
  if (!heading) return <>{children}</>
  if (!heading.actions) return null
  return createPortal(children, heading.actions)
}

/**
 * The count beside the block's title, such as the alerts that fired since the
 * block was last open. `undefined` shows none.
 */
export function useBlockCount(count: number | undefined) {
  const heading = React.useContext(BlockHeadingContext)
  const setCount = heading?.setCount
  React.useEffect(() => {
    setCount?.(count)
  }, [count, setCount])
}

/**
 * Rows for the block's ⋮, above Delete block (Tyler, 7 Nov 2026, on the CRM's
 * Segments block: "a vertical 3 dot to open a dropdown that show add a
 * segment and delete block"). The rows are read when the menu opens, so a
 * caller may hand a new array every render.
 */
export function useBlockMenu(items: BlockMenuItem[] | undefined, onReorder?: (keys: string[]) => void) {
  const heading = React.useContext(BlockHeadingContext)
  const setMenu = heading?.setMenu
  const setReorder = heading?.setReorder
  const latestReorder = React.useRef(onReorder)
  React.useEffect(() => {
    latestReorder.current = onReorder
  })
  const canReorder = Boolean(onReorder)
  React.useEffect(() => {
    if (!setReorder || !canReorder) return
    setReorder(() => (keys: string[]) => latestReorder.current?.(keys))
    return () => setReorder(undefined)
  }, [setReorder, canReorder])
  const latest = React.useRef(items)
  React.useEffect(() => {
    latest.current = items
  })
  // Keyed on the labels and whether each is greyed, so a new array with the
  // same rows changes nothing, and a row shown or hidden redraws its eye.
  const labels = JSON.stringify(items?.map((item) => [item.label, item.muted === true, item.sortKey]) ?? [])
  React.useEffect(() => {
    if (!setMenu) return
    // The effect above has already stored this render's rows.
    const rows = latest.current
    setMenu(
      rows?.length
        ? rows.map((item, index) => ({
            ...item,
            onSelect: () => latest.current?.[index]?.onSelect(),
          }))
        : undefined
    )
    return () => setMenu(undefined)
  }, [setMenu, labels])
}

/**
 * What a locked page lets its blocks do: be deleted, after asking, by
 * unlocking the page and saving it without them (Tyler, 9 Nov 2026: "every
 * bloick must have a delete block option except dashboard block", then "Ask,
 * then unlock and delete"). The page panel provides it; a page that cannot be
 * locked leaves it out, and its blocks only offer Delete block while the
 * editor is editable.
 */
export const LockedPageContext = React.createContext<{
  /** True while the page is locked. */
  locked: boolean
  /** Unlocks the page and saves it without this block's node. */
  removeBlock: (nodeName: string) => Promise<void>
  /**
   * Saves the page with this block's node swapped with the one above (-1) or
   * below (1), and leaves it locked.
   */
  moveBlock: (nodeName: string, direction: -1 | 1) => Promise<void>
} | null>(null)

/** Whether the block holding this panel is open, or true outside a block. */
export function useBlockOpen() {
  return React.useContext(BlockHeadingContext)?.open ?? true
}

/**
 * The blocks that stay on the page but are not drawn now, by their node's name,
 * such as Content's Commenting while no project comments. Nothing counts them:
 * the block before one has the last block's line under it, and Move up and Move
 * down go past them.
 */
export const HiddenBlocksContext = React.createContext<readonly string[]>([])

/** The frame each block sits in, as every other "/" block's. */
export function BlockFrame({
  selected,
  name,
  children,
}: {
  selected: boolean
  name: string
  children: React.ReactNode
}) {
  return (
    <NodeViewWrapper
      data-selected={selected || undefined}
      data-page-block={name}
      data-note-block=""
      // Edge to edge, from Settings → Styling → Blocks: the block reaches
      // past the panel's side space to its edges (Tyler, 9 Nov 2026: "edge
      // to edge but for advanced blocks only"). Only app blocks draw this
      // frame, so basic blocks keep the space. Outside a panel that sets
      // --panel-gutter it moves nothing.
      className="group/block relative mx-[calc(var(--panel-gutter,0px)*var(--shell-block-bleed,0)*-1)] [&_a]:text-inherit! [&_a:hover]:text-foreground!"
    >
      {children}
    </NodeViewWrapper>
  )
}

/**
 * Every block is one card, as Project's team blocks are: a solid light
 * grey box whose heading row holds the title, the panel's own buttons and
 * the ⋮, with no fold arrow. Pressing the title folds it, and the fold is
 * remembered in this browser per block. The panel sits in one white tile.
 */
export function BlockCard({
  editable,
  onRemove,
  onRemoveLocked,
  moves,
  kind,
  title,
  icon,
  children,
}: {
  editable: boolean
  /** Left out for a fixed block, which has no Delete block. */
  onRemove?: () => void
  /**
   * Delete block on a locked page: asked first, then the page is unlocked
   * and saved without the block. Left out where the page has no lock.
   */
  onRemoveLocked?: () => Promise<void>
  /**
   * The block's Move up and Move down, worked out as its ⋮ opens, so only a
   * move that can happen is offered. Left out where the block cannot move,
   * such as a locked page that cannot save one. Every block has them (Tyler, 15 Nov
   * 2026: "Every block should have this function"); a fixed block has them
   * in place of Delete block.
   */
  moves?: () => BlockMenuItem[]
  kind: string
  title: string
  icon: React.ReactNode
  children: React.ReactNode
}) {
  const [open, setOpen, noFlashKey] = useRememberedCollapse(
    collapseStorageKey.settingsCard(`page-block-${kind}`)
  )
  const [actions, setActions] = React.useState<HTMLSpanElement | null>(null)
  const [count, setCount] = React.useState<number | undefined>(undefined)
  const [menu, setMenu] = React.useState<BlockMenuItem[] | undefined>(undefined)
  const [reorder, setReorder] = React.useState<((keys: string[]) => void) | undefined>(undefined)
  // Worked out each time the ⋮ opens, since the block's neighbours change.
  const [moveRows, setMoveRows] = React.useState<BlockMenuItem[]>([])
  const [askingDelete, setAskingDelete] = React.useState(false)
  const [deleting, setDeleting] = React.useState(false)
  // Delete block shows on every block but a fixed one: straight away while
  // the page can be written on, and after asking while it is locked.
  const canDelete = Boolean(onRemove && (editable || onRemoveLocked))
  const heading = React.useMemo(
    () => ({ actions, setCount, setMenu, setReorder, open }),
    [actions, open]
  )
  return (
    <Collapsible
      open={open}
      onOpenChange={setOpen}
      // Found by Panel cards → Opacity's rule in theme.css when it opens a side panel.
      data-block-card=""
      // Corners, grey and edge from Settings → Styling → Blocks; the
      // fallbacks are the look blocks had before the setting existed. The
      // grey is a little see-through, 60% of the solid one, so a page's
      // cover shows faintly through it, as through the CRM email box's
      // header (Tyler, 8 Nov 2026: "I like how the email box header as a bit
      // of transparent, can you do that to the dashboard block", then of
      // the muted grey alone: "thats too transparent"; 75% then, and "a bit
      // more see through" made it 60%). On a plain panel it
      // reads a shade lighter than the solid grey. What shows through is
      // blurred, like frosted glass ("how about we make it gassuan blur like
      // a glass effect"). The white tile under the heading stays solid.
      // Border and Shadow, also from Settings → Styling → Blocks, put a line
      // round the block, as dark as Border shade sets, and a soft shadow under
      // it; both are off unless changed (Tyler, 9 Nov 2026: "add a border and
      // shade around the block").
      className="grid grid-cols-[minmax(0,1fr)] overflow-hidden rounded-[var(--shell-block-radius,1rem)] border-solid border-[length:var(--shell-block-border,0px)] [border-color:color-mix(in_oklab,var(--foreground)_var(--shell-block-border-shade,10%),transparent)] [box-shadow:var(--shell-block-shadow,none)] backdrop-blur-md [background:color-mix(in_oklab,color-mix(in_oklab,var(--muted)_var(--shell-block-shade,50%),var(--card))_60%,transparent)]"
    >
      <BlockHeadingContext.Provider value={heading}>
        <FoldHeading
          band
          icon={icon}
          title={title}
          count={count || undefined}
          open={open}
          // As tall as the panel's own header, its title dark grey (Tyler,
          // 8 Nov 2026: "Make the block header the same height as the
          // panel's header", then "blocks header should be dark gray").
          // 14px at its right, not the band's 10px, so the block's ⋮ (28px)
          // has its dots under the panel header's ⋮ (32px, 12px in) when the
          // block reaches the panel's edges (Tyler, 9 Nov 2026: "the right
          // padding here should be the same so its aligned").
          className="min-h-[var(--dashboard-card-header-height,57px)] !pr-3.5 [&>button[aria-hidden]]:hidden [&>h2]:!m-0 [&>h2]:!p-0 [&>h2]:!text-base [&>h2]:!leading-tight [&>h2]:!font-semibold [&>h2]:!text-foreground/75"
        >
          {/* The panel's own buttons, shown while the block is open. */}
          <span
            ref={setActions}
            className={cn("flex shrink-0 items-center gap-1", !open && "hidden")}
          />
          {/* Every block's ⋮, in place of the bin it had (Tyler, 7 Nov 2026:
              "All blocks should be replaed with the 3 dot dropdown"): the
              block's own rows, then Delete block. Shown only while the
              heading is pointed at, never for a row inside the tile ("hover
              over the item should only show the item 3 dot, not the header
              too"). */}
          {menu?.length || canDelete || moves ? (
            <DropdownMenu
              modal={false}
              onOpenChange={(opening) => setMoveRows(opening && moves ? moves() : [])}
            >
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`More for ${title}`}
                  // It takes room only while it shows, so the title is read whole in a narrow panel.
                  className="hidden text-muted-foreground group-hover/fold:flex group-has-[:focus-visible]/fold:flex data-[state=open]:flex [@media(hover:none)]:flex"
                >
                  <EllipsisVerticalIcon className="size-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className={"w-max max-w-72 min-w-44"}>
                {reorder && menu?.some((item) => item.sortKey) ? (
                  <SortableMenuRows items={menu.filter((item) => item.sortKey)} onReorder={reorder} />
                ) : null}
                {(menu ?? []).filter((item) => !(reorder && item.sortKey)).map((item) => (
                  <DropdownMenuItem
                    key={item.label}
                    aria-label={item.ariaLabel}
                    onSelect={(event) => {
                      if (item.keepOpen) event.preventDefault()
                      item.onSelect()
                    }}
                  >
                    {item.icon}
                    <span className={cn("min-w-0 flex-1 truncate", item.muted && "text-muted-foreground")}>
                      {item.label}
                    </span>
                    {item.end ? <span className="ml-auto flex text-muted-foreground [&_svg]:size-4">{item.end}</span> : null}
                  </DropdownMenuItem>
                ))}
                {moveRows.length ? (
                  <>
                    {menu?.length ? <DropdownMenuSeparator /> : null}
                    {moveRows.map((item) => (
                      <DropdownMenuItem key={item.label} onSelect={item.onSelect}>
                        {item.icon}
                        {item.label}
                      </DropdownMenuItem>
                    ))}
                  </>
                ) : null}
                {canDelete ? (
                  <>
                    {menu?.length || moveRows.length ? <DropdownMenuSeparator /> : null}
                    <DropdownMenuItem
                      variant="destructive"
                      onSelect={() => (editable ? onRemove?.() : setAskingDelete(true))}
                    >
                      <Trash2Icon className="size-4" />
                      Delete block
                    </DropdownMenuItem>
                  </>
                ) : null}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
        </FoldHeading>
        {/* Kept mounted while folded, so a panel inside keeps its count and its
            live reads. */}
        <CollapsibleContent
          forceMount
          data-collapse-key={noFlashKey}
          // 3px of the grey block round its white tile, 70% less than the 10px
          // it was (Tyler, 7 Nov 2026: "reduce the padding ehre by 50%", "try
          // 100%", "try 90%", then "Make padding 70% instead").
          className="min-w-0 px-[var(--shell-block-inset,3px)] pb-[var(--shell-block-inset,3px)] data-[state=closed]:hidden"
        >
          {/* One white tile with rounded corners (Tyler, 7 Nov 2026: "THis should
              be rounded corner"). A table's grey heading and totals rows turn
              white inside it, or they melt into the grey block around the tile
              and its corners read as square. Their line is then the Divider
              lines colour alone: the table line's grey band, there to match a
              grey heading row, goes clear, or it drew a grey line Settings
              could not change (Tyler, 8 Nov 2026: "this border here is not
              wired to the styling setting"). The tile's own shade comes from
              Settings → Styling → Blocks → Body shade, white unless changed
              (Tyler, 9 Nov 2026: "change the shade of the block body bg"),
              and the table rows follow it. */}
          {/* Capped at 28rem, except while a list in it is shown in full:
              one opened by its "Show all" (`data-side-rows-all` in
              side-rows.tsx), or a Dashboards block's rows, which always are
              (dashboards-rows.tsx). Then it grows to the list's full length
              and the panel scrolls. */}
          <div data-block-tile="" className="flex max-h-[28rem] min-h-0 has-[[data-side-rows-all]]:max-h-none flex-col overflow-hidden rounded-[calc(var(--shell-block-radius,1rem)-var(--shell-block-inset,3px)-var(--shell-block-border,0px))] [--block-body:color-mix(in_oklab,var(--muted)_var(--shell-block-body-shade,0%),var(--card))] bg-[var(--block-body)] text-sm [&_tfoot_td]:!bg-[var(--block-body)] [&_tfoot_tr]:!bg-[var(--block-body)] [&_thead_th]:!bg-[var(--block-body)] [&_thead_th]:![--shell-table-band:transparent] [&_[data-slot=table-footer]]:![--shell-table-band:transparent]">
            {children}
          </div>
        </CollapsibleContent>
      </BlockHeadingContext.Provider>
      {onRemoveLocked ? (
        <QuestionDropdown
          open={askingDelete}
          onOpenChange={(open) => {
            if (!open) setAskingDelete(false)
          }}
          title="This page is locked"
          description={`Unlock it and delete the ${title} block?`}
          confirmLabel="Unlock and delete"
          loading={deleting}
          onConfirm={async () => {
            setDeleting(true)
            try {
              await onRemoveLocked()
              setAskingDelete(false)
            } finally {
              setDeleting(false)
            }
          }}
        />
      ) : null}
    </Collapsible>
  )
}

/**
 * Rows of a block's ⋮ that drag into a new order: a grip, the name and its
 * end mark. A press still does the row's own thing; a drag of 6px or more
 * moves it instead, and the press that ends a drag is not taken as one.
 */
function SortableMenuRows({
  items,
  onReorder,
}: {
  items: BlockMenuItem[]
  onReorder: (keys: string[]) => void
}) {
  const keys = items.map((item) => item.sortKey ?? item.label)
  const [order, setOrder] = React.useState(keys)
  // A new order from outside, such as the save landing, replaces the one shown.
  const keysText = keys.join("\n")
  const [seen, setSeen] = React.useState(keysText)
  if (seen !== keysText) {
    setSeen(keysText)
    setOrder(keys)
  }
  const dragged = React.useRef(false)
  // The pointer only: the menu's own keys move between rows and press one.
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }))
  const byKey = new Map(items.map((item) => [item.sortKey ?? item.label, item]))
  const end = (event: DragEndEvent) => {
    window.setTimeout(() => {
      dragged.current = false
    }, 0)
    const from = order.indexOf(String(event.active.id))
    const to = event.over ? order.indexOf(String(event.over.id)) : -1
    if (from < 0 || to < 0 || from === to) return
    const next = [...order]
    const [moved] = next.splice(from, 1)
    if (moved !== undefined) next.splice(to, 0, moved)
    setOrder(next)
    onReorder(next)
  }
  return (
    <DndContext
      id="block-menu-rows"
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragStart={() => {
        dragged.current = true
      }}
      onDragCancel={() => {
        dragged.current = false
      }}
      onDragEnd={end}
    >
      <SortableContext items={order} strategy={verticalListSortingStrategy}>
        {order.map((key) => {
          const item = byKey.get(key)
          return item ? <SortableMenuRow key={key} id={key} item={item} dragged={dragged} /> : null
        })}
      </SortableContext>
    </DndContext>
  )
}

function SortableMenuRow({
  id,
  item,
  dragged,
}: {
  id: string
  item: BlockMenuItem
  dragged: React.RefObject<boolean>
}) {
  const { listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id })
  return (
    <DropdownMenuItem
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn("touch-none", isDragging && "relative z-10 bg-accent")}
      aria-label={item.ariaLabel}
      // Only the pointer handlers: the drag's own role and tab stop would
      // take the row's place in the menu for a screen reader.
      {...listeners}
      onSelect={(event) => {
        if (item.keepOpen || dragged.current) event.preventDefault()
        if (dragged.current) return
        item.onSelect()
      }}
    >
      <GripVerticalIcon aria-hidden className="-ml-1 size-3.5 text-muted-foreground/60" />
      <span className={cn("min-w-0 flex-1 truncate", item.muted && "text-muted-foreground")}>{item.label}</span>
      {item.end ? <span className="ml-auto flex text-muted-foreground [&_svg]:size-4">{item.end}</span> : null}
    </DropdownMenuItem>
  )
}

type BlockSpec = {
  /** The block's own name, which its fold is remembered under. */
  kind: string
  title: string
  icon: React.ReactNode
  /** What the tile holds, drawn by the app from its own context. */
  Draw: React.ComponentType
  /**
   * A block the page always keeps, such as Admin's Dashboards (Tyler,
   * 8 Nov 2026: "It can be a fixed block but I'd need to be able to move it
   * too"). Its ⋮ has Move up and Move down but no Delete block. The
   * node itself refuses to be taken off; see `keepOnPage`.
   */
  fixed?: boolean
}

/**
 * Move up or Move down for the top-level block at `pos`: it swaps places
 * with the line or block beside it. Null when there is nothing on that side.
 */
export function moveBlock(
  editor: NodeViewProps["editor"],
  pos: number,
  direction: -1 | 1,
  lockedPage: React.ContextType<typeof LockedPageContext>,
  hidden: readonly string[]
) {
  const { doc } = editor.state
  const $pos = doc.resolve(pos)
  if ($pos.depth !== 0) return null
  const index = $pos.index(0)
  const node = doc.child(index)
  // Past the blocks that are not drawn now, to the one somebody can see.
  let neighbourIndex = index + direction
  let passed = 0
  while (neighbourIndex >= 0 && neighbourIndex < doc.childCount && hidden.includes(doc.child(neighbourIndex).type.name)) {
    passed += doc.child(neighbourIndex).nodeSize
    neighbourIndex += direction
  }
  if (neighbourIndex < 0 || neighbourIndex >= doc.childCount) return null
  passed += doc.child(neighbourIndex).nodeSize
  // A locked page's editor cannot change itself, so the page panel saves the
  // moved page and draws it afresh, still locked.
  if (lockedPage?.locked) return () => void lockedPage.moveBlock(node.type.name, direction)
  return () => {
    // One step, so the editor never sees the page without the block.
    const tr = editor.state.tr.delete(pos, pos + node.nodeSize)
    editor.view.dispatch(tr.insert(pos + direction * passed, node).scrollIntoView())
  }
}

/**
 * The editor view for one app block: the frame, the card, and the app's
 * `Draw` on the tile. Pass the result to `blockNode`.
 */
export function blockView({ kind, title, icon, Draw, fixed = false }: BlockSpec) {
  return function PageBlockView({ editor, node, selected, deleteNode, getPos }: NodeViewProps) {
    const lockedPage = React.useContext(LockedPageContext)
    const hidden = React.useContext(HiddenBlocksContext)
    // It keeps its place on the page for when it is drawn again.
    if (hidden.includes(node.type.name)) return <NodeViewWrapper data-page-block={kind} data-block-hidden="" className="hidden" />
    const moves = () => {
      const pos = getPos()
      if (typeof pos !== "number") return []
      const up = moveBlock(editor, pos, -1, lockedPage, hidden)
      const down = moveBlock(editor, pos, 1, lockedPage, hidden)
      return [
        ...(up ? [{ label: "Move up", icon: <ArrowUpIcon className="size-4" />, onSelect: up }] : []),
        ...(down ? [{ label: "Move down", icon: <ArrowDownIcon className="size-4" />, onSelect: down }] : []),
      ]
    }
    return (
      <BlockFrame selected={selected} name={kind}>
        <BlockCard
          editable={editor.isEditable}
          onRemove={fixed ? undefined : deleteNode}
          onRemoveLocked={
            !fixed && lockedPage?.locked ? () => lockedPage.removeBlock(node.type.name) : undefined
          }
          moves={editor.isEditable || lockedPage?.locked ? moves : undefined}
          kind={kind}
          title={title}
          icon={icon}
        >
          <Draw />
        </BlockCard>
      </BlockFrame>
    )
  }
}
