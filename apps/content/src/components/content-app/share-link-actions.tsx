import * as React from "react"
import { CheckIcon, Link2Icon, Link2OffIcon } from "lucide-react"

import { useCopiedFlash } from "@/components/content-app/use-copied-flash"
import { copyShareLink } from "@/components/content-app/use-share-link"
import { DropdownView } from "@/components/shared/dropdown-view"
import type { RecordAction } from "@/components/shared/record-footer"
import { ExportShareFields, shareLinkLine } from "@/components/video-editor/export-share-dialog"
import { newestReadyExport, type DraftExports } from "@/lib/content-app/draft-details"

/**
 * A video's share link in its footer (`workspace/docs/share-links.md`), for its
 * newest finished export: Make a share link, or Copy and Switch off while one
 * is live. None before the first finished export.
 */
export function useShareLinkActions({ exports, onChanged }: { exports: DraftExports | null; onChanged: () => void }): RecordAction[] {
  const [copying, setCopying] = React.useState(false)
  const { copied, flash } = useCopiedFlash()
  const job = exports ? newestReadyExport(exports) : null
  if (!job) return []
  const shared = Boolean(exports?.sharedIds.includes(job.id))
  const copy = async () => {
    setCopying(true)
    if (await copyShareLink(job.id, onChanged)) flash()
    setCopying(false)
  }
  const manage: RecordAction = {
    tick: "share",
    label: shared ? "Switch off share link" : "Make a share link",
    short: shared ? "Switch off link" : "Share",
    icon: shared ? Link2OffIcon : Link2Icon,
    width: "20.4rem",
    view: (dropdown) => (
      <DropdownView title="Share link" back={dropdown.back} onLeave={dropdown.onLeave}>
        <p className="text-sm text-muted-foreground">{shareLinkLine(job.kind)}</p>
        <ExportShareFields item={job} onChanged={onChanged} />
      </DropdownView>
    ),
  }
  if (!shared) return [manage]
  return [
    { tick: "copy-share", label: copied ? "Copied" : "Copy share link", short: copied ? "Copied" : "Copy link", icon: copied ? CheckIcon : Link2Icon, busy: copying, act: () => void copy() },
    manage,
  ]
}
