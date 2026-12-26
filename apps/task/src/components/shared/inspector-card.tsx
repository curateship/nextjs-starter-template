import * as React from "react"

import { PanelCard } from "@/components/shared/panel-card"

// The shut-every-card pieces live in collapse-all.tsx; exported here too, as
// every panel has always imported them from this file.
export {
  InspectorCollapseAllButton,
  InspectorCollapseAllProvider,
  useCollapseAllCommand,
  useInspectorCollapseAll,
} from "@/components/shared/collapse-all"

/**
 * One card in a workspace screen's right-hand options panel.
 *
 * It is a `PanelCard`, so it has every side panel card's look from Settings →
 * Styling → Panel cards, rather than the white
 * `CollapsibleSettingsCard` the Settings screens use. The difference is the
 * background it sits on: a settings page is a column of white cards on a grey
 * canvas, while an options panel is a white panel beside a canvas, and a white
 * card on a white panel reads as one long list rather than as a set of groups.
 *
 * It started in the newsletter editor and moved here on 5 October 2026, when
 * the front page editor's panel became the second to use it. Tyler asked for
 * the two to match; before that the page editor's panel was white cards and the
 * newsletter's was these, side by side in the same app.
 *
 * Until 9 Dec 2026 it drew a grey box of its own, with an arrow always shown;
 * Settings → Styling → Panel cards could not reach it.
 */
export function InspectorCard({
  storageId,
  title,
  icon,
  description,
  children,
}: {
  /**
   * Before the title, 16px and muted, as a panel card draws one (Tyler, 11
   * Nov 2026: every right panel card has an icon).
   */
  icon?: React.ReactNode
  /**
   * Names this card in the remembered open/shut state. Plain characters only:
   * the script that keeps a shut card shut before the first paint skips any
   * key it does not recognise on sight.
   */
  storageId: string
  title: string
  description?: React.ReactNode
  children: React.ReactNode
}) {
  // A real panel card, so Settings → Styling → Panel cards reaches the page
  // editor's and the newsletter editor's cards as it reaches every other
  // side panel's (Tyler, 9 Dec 2026: "the pages settings panel needs to be
  // wired to the panel styling"). The same remembered open or shut state,
  // and the header's shut-everything button, carry over with it.
  return (
    <PanelCard storageId={storageId} icon={icon} title={title}>
      {description ? (
        <p className="text-sm leading-relaxed text-muted-foreground">{description}</p>
      ) : null}
      <div className="grid gap-5">{children}</div>
    </PanelCard>
  )
}
