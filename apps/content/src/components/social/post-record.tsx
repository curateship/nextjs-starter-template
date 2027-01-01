import type * as React from "react"
import { SkipForwardIcon } from "lucide-react"

import { RecordFrame } from "@/components/crm/record-frame"
import { PropertyRows } from "@/components/shared/property-rows"
import { RecordDetails } from "@/components/shared/record-details"
import { type RecordAction, RecordFooter } from "@/components/shared/record-footer"
import { STATUS_DOT, type StatusTone } from "@/components/shared/status-label"
import type { RecordWork } from "@/components/shared/three-panel/record-actions"
import type { RecordsListState } from "@/components/shared/three-panel/records-list"
import { NetworkIcon } from "@/components/social/network-icon"
import { LoadingRow } from "@/components/ui/loading-row"
import { ScrollArea } from "@/components/ui/scroll-area"
import { PANEL_GUTTER } from "@/lib/layout/panel-gutter"
import type { Network } from "@/lib/social/networks"
import { cn } from "@/lib/utils"

/** How a post stands on every network's lists. */
export const POST_STATUS = {
  new: { label: "To look at", tone: "waiting" },
  commented: { label: "Replied", tone: "live" },
  skipped: { label: "Skipped", tone: "quiet" },
} as const satisfies Record<string, { label: string; tone: StatusTone }>

/** Skip puts posts away. Any already commented on are left alone by the server, and it says so. */
export function skipFindsAction({ ids, leave, list, work, skip }: { ids: readonly string[]; leave: boolean; list: RecordsListState; work: RecordWork; skip: SkipFinds }): RecordAction {
  return {
    tick: "skip",
    label: "Skip",
    icon: SkipForwardIcon,
    primary: true,
    act: () =>
      void work.run(() =>
        list.changeMany(
          ids,
          async () => {
            const { completed, skipped } = await skip([...ids])
            return { done: completed, same: [], kept: skipped.map((id) => ({ id, reason: "it has been commented on" })) }
          },
          { leave, could: "could not be skipped" }
        )
      ),
  }
}
export type SkipFinds = (ids: string[]) => Promise<{ completed: string[]; skipped: string[] }>

/**
 * Somebody else's post on the right of Commenting, the same on Reddit, X,
 * Medium and LinkedIn (Polish/22 Part D12): Details, the post and its replies,
 * which scroll together, then the answer, which stays above the footer where
 * it can always be reached, as in the CRM's Inbox. Skip and Open on are in the
 * footer.
 */
export function PostRecord({
  network,
  openId,
  title,
  status,
  notice,
  details,
  loading,
  box,
  actions,
  children,
}: {
  network: Network
  /** The post shown, so another one starts at its top. */
  openId: string
  title: string
  status: { label: string; tone: StatusTone } | null
  /** `RecordNotice`s, behind the dot. */
  notice?: React.ReactNode
  /** Its lines: where it is from, who wrote it, when. Null while it is read. */
  details: React.ReactNode
  /** "Reading the post", while it is read. */
  loading: string | null
  /** The answer. Always drawn, so a comment's ten seconds of Undo outlive a look at another post. */
  box: React.ReactNode
  actions: RecordAction[]
  /** The post's own words, and the replies under it. */
  children: React.ReactNode
}) {
  return (
    <RecordFrame
      avatar={<NetworkIcon network={network} />}
      title={title}
      status={status ? { label: status.label, dot: STATUS_DOT[status.tone] } : undefined}
      hideLabel="Hide the post"
      bare
      body={
        <>
          {notice}
          <ScrollArea key={openId} className="min-h-0 flex-1">
            {/* One column no wider than the panel, and long words broken, so a post holding a long address wraps
                inside it instead of pushing every line past its edge. */}
            <div data-side-panel-body="" className={cn("grid grid-cols-[minmax(0,1fr)] content-start gap-4 [overflow-wrap:anywhere]", PANEL_GUTTER)}>
              {loading ? (
                <LoadingRow label={loading} />
              ) : (
                <>
                  <RecordDetails storageId="content-commenting-post">
                    <PropertyRows>{details}</PropertyRows>
                  </RecordDetails>
                  {children}
                </>
              )}
            </div>
          </ScrollArea>
          {box}
        </>
      }
      footer={actions.length ? <RecordFooter kind="content-commenting-post" defaults={["skip", "open"]} label="More for this post" actions={actions} /> : undefined}
    />
  )
}
