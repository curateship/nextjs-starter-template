import type * as React from "react"
import {
  FileTextIcon,
  MinusIcon,
  MousePointerClickIcon,
  MoveVerticalIcon,
  PanelBottomIcon,
  PanelTopIcon,
} from "lucide-react"

import type { BroadcastBlockKind } from "@/lib/broadcasts/blocks"

/**
 * Each email block's icon, drawn beside its name wherever blocks are listed:
 * the editor's block palette, the + between blocks, and the CRM's
 * right-click list (Tyler, 7 Nov 2026: "these need icons beside it"). The
 * Header's is the top band of a page, the Footer's twin, and never a
 * picture: that is the Image row's in the "/" list (Tyler, 30 Nov 2026:
 * "the header icon is also an image. change that").
 */
export const BROADCAST_BLOCK_ICONS: Record<
  BroadcastBlockKind,
  React.ComponentType<{ className?: string }>
> = {
  header: PanelTopIcon,
  richText: FileTextIcon,
  button: MousePointerClickIcon,
  divider: MinusIcon,
  spacer: MoveVerticalIcon,
  footer: PanelBottomIcon,
}
