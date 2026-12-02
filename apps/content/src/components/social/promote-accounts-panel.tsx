import { UsersIcon } from "lucide-react"

import { CoveredPanel } from "@/components/content-app/covered-panel"
import { DetailNote, DetailRow, DetailRows } from "@/components/dashboard-page/detail-rows"
import { DashboardCardHeader, DashboardCardHeaderIcon, dashboardCardHeadingClassName } from "@/components/shared/dashboard-card-header"
import { PanelCard } from "@/components/shared/panel-card"
import { useCoveredHeaderClass } from "@/components/content-app/use-covered-header"
import { LoadingRow } from "@/components/ui/loading-row"
import { ScrollArea } from "@/components/ui/scroll-area"
import { NETWORK_NAMES, type Network } from "@/lib/social/networks"
import type { PromoteAccountLine } from "@/lib/social/promote-accounts"
import { postedDateText } from "@/lib/social/wording"
import { cn } from "@/lib/utils"

/**
 * Promote's right panel while no post is open (Tyler, 2 Dec 2026: "The promote
 * tab new posts button should open up a popover on click to add. The right
 * panel should be something else useful or leave it blank"): the project's
 * accounts on the network, each with where it runs, whether it is signed in
 * and its last post. With no account on the network it is blank under its
 * header. New post is the header's + and its popover. The jobs waiting are
 * left to Jobs on the project's ⋮: the count covers every project, not this
 * network's accounts.
 */
export function PromoteAccountsPanel({
  network,
  accounts,
}: {
  network: Network
  /** Null while the network is read. */
  accounts: PromoteAccountLine[] | null
}) {
  const coveredHeader = useCoveredHeaderClass()
  const networkName = NETWORK_NAMES[network]
  return (
    <CoveredPanel>
      <DashboardCardHeader className={coveredHeader}>
        {/* No arrow back: nothing is open here, and on a phone the panel row above goes back to the list. */}
        <DashboardCardHeaderIcon>
          <UsersIcon className="size-4" />
        </DashboardCardHeaderIcon>
        <span className={cn("min-w-0 flex-1 truncate", dashboardCardHeadingClassName)}>{networkName} accounts</span>
      </DashboardCardHeader>
      <ScrollArea className="min-h-0 flex-1">
        {!accounts ? (
          <LoadingRow label={`Reading the ${networkName} accounts`} />
        ) : (
          <div data-side-panel-body="" className="grid grid-cols-[minmax(0,1fr)] gap-0">
            {accounts.map((account) => (
              <PanelCard key={account.id} storageId={`promote-account-${account.id}`} icon={<UsersIcon />} title={account.name}>
                <DetailRows>
                  <DetailRow label="Runs on" value={account.where ?? "Nothing yet"} />
                  <DetailRow
                    label="Signed in"
                    value={
                      account.blockedReason ? (
                        <span className="text-amber-600 dark:text-amber-400">Needs a person</span>
                      ) : account.signedIn ? (
                        "Yes"
                      ) : (
                        "Not yet"
                      )
                    }
                  />
                  <DetailRow label="Last post" value={account.lastPostAt ? postedDateText(new Date(account.lastPostAt)) : "None yet"} />
                </DetailRows>
                {account.blockedReason ? <DetailNote>{account.blockedReason}</DetailNote> : null}
              </PanelCard>
            ))}
          </div>
        )}
      </ScrollArea>
    </CoveredPanel>
  )
}
