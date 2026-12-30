import * as React from "react"

import { PropertyGroup } from "@/components/shared/property-rows"

/**
 * A record's sections, straight on the panel under its header with no box
 * round them (Tyler, 30 Dec 2026: "Remove the detail block container"). Each is
 * a heading that folds, and the header's collapse-all button folds them all.
 * The first is always "Details", on every record ("every panels must have a
 * "Details" toggle"), so a folded panel still says what is in it.
 */

/** Several `PropertyGroup`s, the first titled "Details". */
export function RecordSections({ id, children }: { id?: string; children: React.ReactNode }) {
  return (
    <div
      id={id}
      data-record-details=""
      // Edge to edge, with a line only where it meets something else.
      className="scroll-mt-3 -mx-(--panel-gutter,0px) grid min-w-0 grid-cols-[minmax(0,1fr)] px-4 not-first:border-t not-last:border-b [[data-record-details]+&]:border-t-0"
    >
      {/* One child, so the groups draw the lines between themselves. */}
      <div>{children}</div>
    </div>
  )
}

/**
 * One section, such as an announcement's words, never a grey card (Tyler,
 * 30 Dec 2026: "collapse this into a section toggle").
 */
export function RecordSection({
  id,
  ...props
}: React.ComponentProps<typeof PropertyGroup> & {
  /** The section's element id, for a click elsewhere that scrolls to it. */
  id?: string
}) {
  return (
    <RecordSections id={id}>
      <PropertyGroup {...props} />
    </RecordSections>
  )
}

/** A section of fields to fill in, such as a page's Search engines or a step's settings. */
export function FieldSection({ children, ...props }: React.ComponentProps<typeof RecordSection>) {
  return (
    <RecordSection {...props}>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4">{children}</div>
    </RecordSection>
  )
}

/** The first section: the record's own lines. */
export function RecordDetails({
  storageId,
  children,
}: {
  /** Plain characters only; it names what this browser remembers, open or folded. */
  storageId: string
  children: React.ReactNode
}) {
  return (
    <RecordSection storageId={storageId} title="Details">
      {children}
    </RecordSection>
  )
}
