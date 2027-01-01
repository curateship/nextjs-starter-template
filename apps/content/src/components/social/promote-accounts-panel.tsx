import { AlertTriangleIcon, ClockIcon, KeyRoundIcon, SmartphoneIcon, UsersIcon } from "lucide-react"

import { EmptyRecord, RecordFrame } from "@/components/crm/record-frame"
import { PanelCard } from "@/components/shared/panel-card"
import { PropertyDate, PropertyFact, PropertyRows } from "@/components/shared/property-rows"
import { NETWORK_NAMES, type Network } from "@/lib/social/networks"
import type { PromoteAccountLine } from "@/lib/social/promote-accounts"

/**
 * Promote's right panel while no post is open (Tyler, 2 Dec 2026: "The promote
 * tab new posts button should open up a popover on click to add. The right
 * panel should be something else useful or leave it blank"): the project's
 * accounts on the network, each with where it runs, whether it is signed in
 * and its last post. With no account on the network it says so. New post is the header's + and its popover. The jobs waiting are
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
  const title = `${NETWORK_NAMES[network]} accounts`
  if (!accounts?.length) {
    return (
      <EmptyRecord
        title={title}
        icon={<UsersIcon aria-hidden />}
        line={`This project has no ${NETWORK_NAMES[network]} account yet. Add one in New post.`}
        loading={!accounts}
        hideLabel="Hide the accounts"
      />
    )
  }
  return (
    <RecordFrame
      avatar={<UsersIcon aria-hidden />}
      title={title}
      hideLabel="Hide the accounts"
      body={accounts.map((account) => (
        <PanelCard key={account.id} storageId={`promote-account-${account.id}`} icon={<UsersIcon />} title={account.name}>
          <PropertyRows>
            <PropertyFact icon={<SmartphoneIcon />} label="Runs on" value={account.where ?? "None"} tone={account.where ? "plain" : "empty"} />
            <PropertyFact icon={<KeyRoundIcon />} label="Signed in" value={account.blockedReason ? "Needs a person" : account.signedIn ? "Yes" : "Not yet"} tone={account.blockedReason || !account.signedIn ? "missing" : "plain"} />
            {account.blockedReason ? <PropertyFact icon={<AlertTriangleIcon />} label="Why" value={account.blockedReason} /> : null}
            <PropertyFact icon={<ClockIcon />} label="Last post" value={account.lastPostAt ? <PropertyDate value={account.lastPostAt} /> : "None yet"} tone={account.lastPostAt ? "plain" : "empty"} />
          </PropertyRows>
        </PanelCard>
      ))}
    />
  )
}
