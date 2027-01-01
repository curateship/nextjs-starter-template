import type * as React from "react"

import { PlainMiddle } from "@/components/content-app/list-header"
import { PhoneJobsPanel } from "@/components/phones/phone-jobs-panel"
import { RackLogPanel } from "@/components/phones/rack-log"
import { RackShelf } from "@/components/phones/rack-shelf"
import { RackWall } from "@/components/phones/rack-wall"
import { DashboardTabs } from "@/components/shared/dashboard-tabs"
import { ScrollArea } from "@/components/ui/scroll-area"
import { getPhoneErrorMessage, savePhoneFields, type PhonesPage } from "@/lib/api/phones/phones"
import type { RackListTab } from "@/lib/phones/rack-search"
import { showErrorToast } from "@/lib/toast/error-toast"

/** A picked rack's tabs over the phones list: its phones, and the four things that are a rack's own. */
export function RackTabs({ tab, count, onTab }: { tab: RackListTab | undefined; count: number; onTab: (tab: RackListTab | undefined) => void }) {
  return (
    <DashboardTabs
      value={tab ?? "phones"}
      onValueChange={(next) => onTab(next === "phones" ? undefined : (next as RackListTab))}
      tabs={[
        { value: "phones", label: "Phones", count },
        { value: "shelf", label: "Shelf" },
        { value: "wall", label: "Wall" },
        { value: "jobs", label: "Jobs" },
        { value: "log", label: "Log" },
      ]}
    />
  )
}

/**
 * A rack's Shelf, Wall, Jobs or Log in the middle panel, in place of its
 * phones (Tyler, 12 Nov 2026: "Shelf can go in the tabs instead of block" and
 * "Logs block goes into tabs").
 */
export function RackTabPanel({
  page,
  rack,
  tab,
  tabs,
  menuItems,
  openId,
  onOpen,
  onChanged,
}: {
  page: PhonesPage
  rack: PhonesPage["racks"][number]
  tab: RackListTab
  tabs: React.ReactNode
  /** The dashboard's ⋮, which is every rack's. */
  menuItems: React.ComponentProps<typeof PlainMiddle>["menuItems"]
  openId: string | undefined
  onOpen: (phoneId: string) => void
  onChanged: () => Promise<void>
}) {
  return (
    <PlainMiddle tabs={tabs} reopen="Show the phone" menuLabel="More for phones" menuItems={menuItems}>
      <ScrollArea className="min-h-0 flex-1" viewportClassName="h-full">
        {tab === "jobs" ? (
          <PhoneJobsPanel rackId={rack.id} flush />
        ) : (
          <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] p-4">
            {tab === "shelf" ? (
              <RackShelf
                phones={page.phones}
                rows={page.shelfRows}
                columns={page.shelfColumns}
                openId={openId}
                onOpen={onOpen}
                onPlace={async (phoneId, slot) => {
                  try {
                    await savePhoneFields(phoneId, { shelfSlot: String(slot) })
                    await onChanged()
                  } catch (error) {
                    showErrorToast(getPhoneErrorMessage(error))
                  }
                }}
              />
            ) : tab === "wall" ? (
              <RackWall rackId={rack.id} onOpenScreen={onOpen} />
            ) : rack.state === "unpaired" ? (
              <p className="text-sm text-muted-foreground">Waiting for the rack program. Its log starts once the program runs.</p>
            ) : (
              <RackLogPanel rack={rack} />
            )}
          </div>
        )}
      </ScrollArea>
    </PlainMiddle>
  )
}
