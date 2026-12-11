import { isBoolean, keptKey, useKept, useKeptOwner } from "@/lib/content-app/kept-in-browser"

/**
 * Whether the player draws its guides: YouTube's end screen boxes over the last 20 seconds and the caption
 * platform's safe box (youtube/end-screen.md, safe-box.md). Neither is ever in the export. On to begin with, and
 * kept per person in this browser, so a reload comes back the same (Tyler, 11 Dec 2026: "Add a Guides toggle";
 * Polish/13 Part 4).
 */
export function usePlayerGuides(): [boolean, (next: boolean) => void] {
  const owner = useKeptOwner()
  const [shown, setShown] = useKept(keptKey("player-guides", owner), true, isBoolean)
  return [shown, setShown]
}
