import { Link } from "@tanstack/react-router"

import { ReportDialog } from "@/components/pomodoro/report-dialog"
import { reportSharedFile } from "@/lib/api/pomodoro/shared-media"
import { SHARED_FILE_REPORT_REASONS } from "@/lib/pomodoro/shared-media-reports"

/** Report a shared file (uploads-and-sharing task 05, part 2). Anybody may send one, signed in or not. */
export function ReportSharedFileDialog({
  open,
  onOpenChange,
  mediaId,
  name,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  mediaId: string
  name: string
}) {
  return (
    <ReportDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Report ${name}`}
      reasons={SHARED_FILE_REPORT_REASONS}
      send={(reason) => reportSharedFile(mediaId, reason)}
    >
      The Flowfly team reads every report. You do not need an account to send one. If you own the rights to the work, the{" "}
      <Link to="/copyright" className="underline underline-offset-2">
        copyright page
      </Link>{" "}
      lets us answer you by email.
    </ReportDialog>
  )
}
