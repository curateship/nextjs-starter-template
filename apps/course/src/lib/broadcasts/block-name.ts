import { appEmailBlockKind } from "@/lib/app-options"
import { BROADCAST_BLOCK_META, type BroadcastBlock } from "@/lib/broadcasts/blocks"

/** What the editor calls a block. A kind the app has stopped offering has no name left to use. */
export function emailBlockName(block: BroadcastBlock): string {
  if (block.kind !== "app") return BROADCAST_BLOCK_META[block.kind].name
  const kind = appEmailBlockKind(block.appKind)
  if (!kind) return "Unknown"
  return kind.nameOf?.(block.content) || kind.label
}
