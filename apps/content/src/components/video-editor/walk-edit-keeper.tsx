import { useCutTimestamps } from "@/components/video-editor/use-cut-timestamps"

/**
 * What walk editing does with no panel open, for the owner's editor: the
 * description's Timestamps follow every cut (timestamps.md).
 */
export function WalkEditKeeper() {
  useCutTimestamps(true)
  return null
}
