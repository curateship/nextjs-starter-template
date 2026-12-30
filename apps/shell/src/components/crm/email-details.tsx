import * as React from "react"
import { AtSignIcon } from "lucide-react"

import { PropertyFact, PropertyGroup, PropertyRows } from "@/components/shared/property-rows"
import { PropertyTextRow } from "@/components/shared/property-text-row"
import { RecordSections } from "@/components/shared/record-details"

/**
 * What an email holds besides its words, over it (Tyler, 30 Dec
 * 2026: "All the fields to be out of the 3 dot dropdown into a main block").
 * The subject and the preview line aren't in it: they are the email's own
 * first two lines, right under this, and are typed there.
 */
export function EmailDetails({
  storageId,
  rows,
  children,
}: {
  storageId: string
  /** `PropertyRow`s, the From name first. */
  rows: React.ReactNode
  /** Groups under them, such as who it went to. */
  children?: React.ReactNode
}) {
  return (
    <RecordSections>
      <PropertyGroup storageId={storageId} title="Details">
        <PropertyRows>{rows}</PropertyRows>
      </PropertyGroup>
      {children}
    </RecordSections>
  )
}

/** Who the email says it is from. `onCommit` left out is one that has gone, which only says. */
export function FromNameRow({ value, onCommit }: { value: string; onCommit?: (fromName: string) => void }) {
  const look = { icon: <AtSignIcon />, label: "From name" }
  const named = value.trim()
  if (!onCommit) return <PropertyFact {...look} value={named || "The site's"} tone={named ? "plain" : "empty"} />
  return (
    <PropertyTextRow
      {...look}
      value={value}
      shown={named || "The site's"}
      tone={named ? "plain" : "empty"}
      placeholder="Blank uses the site's"
      onCommit={onCommit}
    />
  )
}
