import { DashboardTabs, type DashboardTab } from "@/components/shared/dashboard-tabs"
import { ViewMenu } from "@/components/shared/view-menu"

/** The header widths a row of tabs can need, as container sizes. Written out whole, or Tailwind never makes them. */
const WIDE_AT = {
  "2xl": { tabs: "hidden @2xl:contents", menu: "shrink-0 @2xl:hidden" },
  "3xl": { tabs: "hidden @3xl:contents", menu: "shrink-0 @3xl:hidden" },
  "5xl": { tabs: "hidden @5xl:contents", menu: "shrink-0 @5xl:hidden" },
} as const

/**
 * A middle header's tabs that still work in a narrow panel: the shell's tabs where the header is wide enough, and
 * the shell's view dropdown where it is not, so a phone reaches every tab beside the search and the buttons. A row
 * of tabs squeezed there shrinks to nothing.
 *
 * The header measures itself (`@container`), so this follows the panel's width, not the window's. `wideAt` is the
 * width the tabs need: "2xl" for two or three short ones, "3xl" for more, "5xl" for a header that also holds a
 * control more than the others.
 *
 * Travel and Fitness each had their own until 1 Jan 2027.
 */
export function SectionTabs({
  value,
  onValueChange,
  tabs,
  label,
  wideAt = "2xl",
}: {
  value: string
  onValueChange: (value: string) => void
  tabs: (DashboardTab & { label: string })[]
  /** What the dropdown picks, read out: "Which trips". */
  label: string
  wideAt?: keyof typeof WIDE_AT
}) {
  return (
    <>
      {/* `contents`, so the tabs sit straight in the header's row and their line reaches the header's bottom edge. */}
      <span data-slot="section-tabs" className={WIDE_AT[wideAt].tabs}>
        <DashboardTabs value={value} onValueChange={onValueChange} tabs={tabs} />
      </span>
      <span data-slot="section-tabs-menu" className={WIDE_AT[wideAt].menu}>
        <ViewMenu value={value} onValueChange={onValueChange} choices={tabs} label={label} />
      </span>
    </>
  )
}
