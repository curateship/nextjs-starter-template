import { ReportDialog } from "@/components/pomodoro/report-dialog"
import { reportGroupByInvite, reportTeamPage } from "@/lib/api/pomodoro/group-reports"
import { GROUP_REPORT_REASONS } from "@/lib/pomodoro/group-reports"

/** Reporting a group's name or line (groups task 01, part 24), from its invite page or its public page. */
export function GroupReportDialog({
  open,
  onOpenChange,
  groupName,
  target,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  groupName: string
  /** The invite link's secret, or the group page's address. */
  target: { token: string } | { handle: string }
}) {
  return (
    <ReportDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Report ${groupName}`}
      reasons={GROUP_REPORT_REASONS}
      send={(reason) =>
        "token" in target ? reportGroupByInvite(target.token, reason) : reportTeamPage(target.handle, reason)
      }
    >
      The Flowfly team reads every report. The group&apos;s owner is never told who sent it.
    </ReportDialog>
  )
}
