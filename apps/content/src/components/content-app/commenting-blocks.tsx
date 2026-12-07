import * as React from "react"
import { useRowPlace } from "@/components/content-app/row-places"
import { useNavigate } from "@tanstack/react-router"
import { ListTodoIcon, MegaphoneIcon, MessagesSquareIcon, PauseIcon, PlayIcon, SparklesIcon } from "lucide-react"

import { blockView, useBlockMenu, type BlockMenuItem } from "@/components/shared/notes/block-card"
import { DashboardsRows } from "@/components/shared/notes/dashboards-rows"
import { blockNode, type AppBlock } from "@/components/shared/notes/note-block-nodes"
import { useWriter } from "@/components/video-templates/template-store"
import { commentingAddress, type CommentingWindow } from "@/lib/content-app/commenting-search"
import { NETWORK_NAMES } from "@/lib/social/networks"
import { COMMENTING_BLOCK_NODE } from "@/lib/social/projects-dashboard-page"
import type { CommentingNetwork } from "@/lib/social/sides"
import { withEstimate, writerCostCents } from "@/lib/video/ai-estimates"

/**
 * The Commenting block on the Projects dashboard's left page
 * (`workspace/docs/commenting.md`; Tyler, 28 Nov 2026: "comebine all the
 * commenting block to one block called "Commenting" and just have one link
 * "Reddit, X, Linkedin, Mediun". and all the existing links now will be
 * tabs").
 *
 * - **Its rows:** Reddit, X, Medium and LinkedIn, those a project uses. A row
 *   opens that network's lists in the middle of the Projects dashboard, every
 *   project's posts, with To look at, Replied, Skipped, Today, Sent and
 *   Keywords as tabs in the middle's header. Each row carries how many posts
 *   wait on its To look at, every project's added up (Tyler, 28 Nov 2026:
 *   "there should be an amount of to look at here").
 * - **On a project's page** a row opens the lists with that project in
 *   Filter (Part 25).
 * - **Its ⋮** holds Jobs, Ideas and Reddit's self-promotion threads for the
 *   network showing (the first row's while none is), and Pause commenting
 *   everywhere for each network ("Pause Reddit everywhere"), above Move up,
 *   Move down and Delete block.
 *   Delete block hides it; "/" puts it back, and commenting carries on.
 *
 * It draws what the page hands down through `CommentingBlocksProvider`.
 */

export type CommentingBlocksValue = {
  /** The networks any project uses, in Reddit, X, Medium and LinkedIn's order. */
  inUse: readonly CommentingNetwork[]
  /** How many posts wait on each network's To look at, every project's; null while it is read. */
  toLook: Record<CommentingNetwork, number> | null
  /** The networks whose commenting is paused on every project. */
  pausedEverywhere: readonly CommentingNetwork[]
  /** The network whose lists show in the middle, and which of its lists, or null. */
  showing: { network: CommentingNetwork; list: string } | null
  /** The project whose page this is, which a row opens on; null on the dashboard itself. */
  projectId: string | null
  onPauseEverywhere: (network: CommentingNetwork, paused: boolean) => void
}

const CommentingBlocksContext = React.createContext<CommentingBlocksValue | null>(null)

export const CommentingBlocksProvider = CommentingBlocksContext.Provider

/**
 * What one Ideas press sends and gets back, roughly: the instructions, the
 * project's description and its keywords in, a list of ideas out. Its price
 * is on the row, as on every AI button (`price-before-you-press.md`).
 */
const IDEAS_CHARS_IN = 4_000
const IDEAS_TOKENS_OUT = 1_200

function CommentingRows() {
  const blocks = React.useContext(CommentingBlocksContext)
  const navigate = useNavigate()
  const writer = useWriter()
  const ideasCents = writer ? writerCostCents(writer, IDEAS_CHARS_IN, IDEAS_TOKENS_OUT) : null
  const inUse = blocks?.inUse ?? []
  /** The network the ⋮'s Jobs and Ideas act on: the one showing, or the first row. */
  const acting = blocks?.showing?.network ?? inUse[0] ?? null
  const rowPlace = useRowPlace()
  const open = (network: CommentingNetwork, extra: { list?: string; window?: CommentingWindow } = {}) =>
    void navigate({
      to: "/admin/projects",
      search: commentingAddress(network, extra.list ?? "new", {
        ...(blocks?.projectId ? { project: blocks.projectId } : {}),
        ...(extra.window ? { window: extra.window } : {}),
      }),
    })
  // A window keeps the list showing; on another network it opens on To look at.
  const openWindow = (network: CommentingNetwork, window: CommentingWindow) =>
    open(network, { window, list: blocks?.showing?.network === network ? blocks.showing.list : undefined })

  const menu: BlockMenuItem[] | undefined =
    blocks && acting
      ? [
          { label: "Jobs", icon: <ListTodoIcon className="size-4" />, onSelect: () => openWindow(acting, "jobs") },
          {
            label: withEstimate(`${NETWORK_NAMES[acting]} ideas`, ideasCents),
            icon: <SparklesIcon className="size-4" />,
            onSelect: () => openWindow(acting, "ideas"),
          },
          ...(inUse.includes("reddit")
            ? [{ label: "Self-promotion threads", icon: <MegaphoneIcon className="size-4" />, onSelect: () => openWindow("reddit", "threads") }]
            : []),
          ...inUse.map((network) => {
            const paused = blocks.pausedEverywhere.includes(network)
            const name = NETWORK_NAMES[network]
            return {
              // Commenting is the block's own name, so the row says the network alone (Tyler, 28 Nov 2026).
              label: paused ? `Resume ${name} everywhere` : `Pause ${name} everywhere`,
              icon: paused ? <PlayIcon className="size-4" /> : <PauseIcon className="size-4" />,
              onSelect: () => blocks.onPauseEverywhere(network, !paused),
            }
          }),
        ]
      : undefined
  useBlockMenu(menu)
  if (!blocks) return <p className="p-3 text-xs text-muted-foreground">This block shows on the Projects dashboard.</p>
  // Outside a project that comments the page leaves the block out (`projects-page-panel.tsx`).
  if (!inUse.length) return null
  const paused = inUse.filter((network) => blocks.pausedEverywhere.includes(network))
  return (
    <>
      {paused.length ? (
        <p className="px-2.5 pb-1 text-xs text-muted-foreground">
          {paused.map((network) => NETWORK_NAMES[network]).join(" and ")} paused on every project. Your own posts still go out.
        </p>
      ) : null}
      <DashboardsRows
        current={blocks.showing?.network ?? ""}
        // From the dashboard it reopens the list and post it was left on (coming-back.md); from a project's
        // page it opens that project's To look at, as before.
        onPick={(network) => {
          if (!network) return
          if (blocks?.projectId) open(network)
          else void navigate({ to: "/admin/projects", search: rowPlace(commentingAddress(network, "new", {})) })
        }}
        // Pressed again from a project's page or another project's Filter, it starts afresh on To look at.
        onRepick={(network) => network && open(network)}
        // Its To look at figure, every project's (Tyler, 28 Nov 2026: "there should be an amount of to look at here").
        sections={inUse.map((network) => ({ key: network, label: NETWORK_NAMES[network], value: blocks.toLook ? blocks.toLook[network].toLocaleString() : undefined }))}
      />
    </>
  )
}

const CommentingView = blockView({
  kind: "content-commenting",
  title: "Commenting",
  icon: <MessagesSquareIcon />,
  Draw: CommentingRows,
})

/** The Commenting block and its "/" entry, under Advanced blocks. */
export const COMMENTING_APP_BLOCK: AppBlock = {
  key: "commenting",
  label: "Commenting",
  icon: MessagesSquareIcon,
  node: COMMENTING_BLOCK_NODE,
  extension: blockNode(COMMENTING_BLOCK_NODE, {}, CommentingView),
}
