import type * as React from "react"
import { InfoIcon } from "lucide-react"

import { PanelCard } from "@/components/shared/panel-card"
import { PropertyRows } from "@/components/shared/property-rows"
import { RecordTabs, type RecordTabList } from "@/components/shared/record-tabs"

/**
 * A record's first card: its own lines. Every record has one, titled
 * "Details", so a folded panel still says what is in it (Tyler, 30 Dec 2026:
 * "every panels must have a "Details" toggle"). What comes after it is a
 * `PanelCard` each. Photos are its last line, so their tiles never split the
 * rows (Tyler, 31 Dec 2026).
 *
 * A record with more than fits one list of lines hands over `tabs` in place of
 * children (`RecordTabs`). The first is General, with Name, Status and the
 * lines that belong to no other.
 */
export function RecordDetails({
  storageId,
  openWhen,
  startShut,
  tabs,
  children,
}: {
  /** Plain characters only; it names what this browser remembers, open or folded. */
  storageId: string
  /** Opens the card when it turns true, such as for a line inside it that stops the save. */
  openWhen?: boolean
  /** Folded until somebody opens it, as the Details over a conversation is. */
  startShut?: boolean
} & ({ tabs: RecordTabList; children?: undefined } | { tabs?: undefined; children: React.ReactNode })) {
  if (tabs) {
    return <RecordTabs icon={<InfoIcon />} storageId={storageId} title="Details" tabs={tabs} openWhen={openWhen} startShut={startShut} />
  }
  return (
    <PanelCard icon={<InfoIcon />} storageId={storageId} title="Details" openWhen={openWhen} startShut={startShut}>
      {children}
    </PanelCard>
  )
}

/**
 * Three or more of a record's lines that belong together, in a card of their
 * own after Details (Tyler, 31 Dec 2026, of a listing's nineteen lines in one
 * block: "it must be in a toggle like this"). Since 1 Jan 2027 they are a tab
 * of Details instead. This is for the records that have not moved theirs yet.
 */
export function RecordGroup({
  storageId,
  icon,
  title,
  openWhen,
  children,
}: {
  /** As for `RecordDetails`. */
  storageId: string
  icon: React.ReactNode
  title: string
  openWhen?: boolean
  children: React.ReactNode
}) {
  return (
    <PanelCard icon={icon} storageId={storageId} title={title} openWhen={openWhen}>
      <PropertyRows>{children}</PropertyRows>
    </PanelCard>
  )
}
