import type * as React from "react"
import { InfoIcon } from "lucide-react"

import { PanelCard } from "@/components/shared/panel-card"
import { PropertyRows } from "@/components/shared/property-rows"

/**
 * A record's first card: its own lines. Every record has one, titled
 * "Details", so a folded panel still says what is in it (Tyler, 30 Dec 2026:
 * "every panels must have a "Details" toggle"). What comes after it is a
 * `PanelCard` each. Photos are its last line, so their tiles never split the
 * rows (Tyler, 31 Dec 2026).
 */
export function RecordDetails({
  storageId,
  openWhen,
  children,
}: {
  /** Plain characters only; it names what this browser remembers, open or folded. */
  storageId: string
  /** Opens the card when it turns true, such as for a line inside it that stops the save. */
  openWhen?: boolean
  children: React.ReactNode
}) {
  return (
    <PanelCard icon={<InfoIcon />} storageId={storageId} title="Details" openWhen={openWhen}>
      {children}
    </PanelCard>
  )
}

/**
 * Three or more of a record's lines that belong together, in a card of their
 * own after Details: Visit, Contact, Page (Tyler, 31 Dec 2026, of a listing's
 * nineteen lines in one block: "it must be in a toggle like this"). One or two
 * stay in Details, so a record that has fewer of them today leaves the card out
 * and draws them there.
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
