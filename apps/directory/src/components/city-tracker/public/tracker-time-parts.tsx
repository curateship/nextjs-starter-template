import type * as React from "react"

import { DirectoryBreadcrumbs } from "@/components/directory/public/directory-breadcrumbs"
import { DirectoryFrame } from "@/components/directory/public/directory-frame"
import { PublicTitleBand } from "@/components/shared/public-title-band"
import { numberParts, type TrackerCounts } from "@/lib/city-tracker/tracker-numbers"

/**
 * What a month's page and a year's share (task city-tracker/01, Parts 41 and
 * 42): the band with "12 opened, 5 closed, 3 started building." under the
 * heading.
 */
export function TrackerTimePage({
  siteName,
  title,
  counts,
  children,
}: {
  siteName: string
  title: string
  counts: TrackerCounts
  children: React.ReactNode
}) {
  return (
    <DirectoryFrame
      hero={
        <PublicTitleBand
          crumbs={
            <DirectoryBreadcrumbs
              inBand
              crumbs={[{ label: siteName, home: true }, { label: "City tracker", cityTracker: true }, { label: title }]}
            />
          }
          title={title}
          intro={`${numberParts(counts)
            .map((part) => part.text)
            .join(", ")}.`}
        />
      }
    >
      {children}
    </DirectoryFrame>
  )
}
