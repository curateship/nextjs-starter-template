import { savedViewScreen, type SavedView } from "@/lib/saved-views"

/** The Traders table in the shell's saved views. A trader scan is one of its views. */
export const TRADER_VIEWS_KIND = "copy-traders"
export const TRADER_VIEWS_SCREEN = savedViewScreen(TRADER_VIEWS_KIND, "")

export type TraderScan = SavedView & {
  /** Traders who pass it now. */
  passing: number
  /** Of those, the ones who did not when it was last opened. */
  fresh: number
}
