import { DashboardTabs } from "@/components/shared/dashboard-tabs"
import { ViewMenu } from "@/components/shared/view-menu"

/**
 * A middle header's tabs: the shell's, where the header is wide enough, and
 * its view dropdown where it is not, so a phone still reaches every tab beside
 * the search and the buttons. The header measures itself, as Travel's does.
 */
export function SectionTabs({
  value,
  onValueChange,
  tabs,
  label,
}: {
  value: string
  onValueChange: (value: string) => void
  tabs: { value: string; label: string; count?: number }[]
  /** What the dropdown picks, read out: "Which programs". */
  label: string
}) {
  return (
    <>
      {/* `contents`, so the tabs' line reaches the header's bottom edge. */}
      <span className="hidden @3xl:contents">
        <DashboardTabs value={value} onValueChange={onValueChange} tabs={tabs} />
      </span>
      <span className="shrink-0 @3xl:hidden">
        <ViewMenu value={value} onValueChange={onValueChange} choices={tabs} label={label} />
      </span>
    </>
  )
}
