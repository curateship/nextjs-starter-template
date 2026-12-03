import * as React from "react"

import { PanelCard } from "@/components/shared/panel-card"

/**
 * A card in the Thumbnail editor's left or right panel (thumbnails.md): the
 * shell's `PanelCard`, so Settings → Styling → Panel cards reaches it, its
 * colour, line, corners, shadow, inset, body shade and edge to edge, and the
 * first card in a panel takes Opacity (Tyler, 3 Dec 2026: "revamp the
 * thumbnail editor ui so that the cards are wired to styling settings"). It
 * keeps the old card's shape: a title with an icon before it, then a muted line
 * saying what the card does, then its rows. Open or shut is remembered in this
 * browser per title.
 */
export function ThumbnailCard({
  title,
  icon,
  description,
  storageId,
  children,
}: {
  title: string
  /** Where open or shut is kept, for a title that changes, such as "3 layers picked"; the title's own words otherwise. */
  storageId?: string
  icon: React.ReactNode
  description?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <PanelCard storageId={`thumbnail-${storageId ?? title.toLowerCase().replace(/[^\w-]+/g, "-")}`} title={title} icon={icon}>
      {description ? <p className="text-sm leading-relaxed text-muted-foreground">{description}</p> : null}
      {children}
    </PanelCard>
  )
}
