import { panelLayoutKey } from "@/lib/layout/panel-layout"

/**
 * The shared dashboard frame keeps one pair of side panel widths for every
 * dashboard. The first time it is drawn in a browser that only knows the widths
 * this app's dashboards had of their own, it starts from those.
 */
export function carryPanelWidths(own: { three: string; overview: string }) {
  if (typeof window === "undefined") return
  try {
    for (const [from, to] of [
      [own.three, panelLayoutKey.dashboards],
      [own.overview, panelLayoutKey.dashboardsOverview],
    ]) {
      const kept = localStorage.getItem(from)
      if (kept && localStorage.getItem(to) === null) localStorage.setItem(to, kept)
    }
  } catch {
    // A browser that keeps nothing opens the panels at their usual widths.
  }
}
