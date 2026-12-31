import * as React from "react"
import { createPortal } from "react-dom"

/**
 * What a section of a three-panel dashboard hands the frame to draw: the
 * middle's one header and what sits under it, its record for the right panel,
 * and its rows, so a bare address goes back to the line last open and arrival
 * opens the first. Bots and Copy trade are both built on it.
 */
export type SectionContent = {
  header: React.ReactNode
  middle: React.ReactNode
  /** Left out on a section with no record on the right. */
  right?: { label: string; content: React.ReactNode }
  ids: string[]
  openId?: string
  ready?: boolean
  windows?: React.ReactNode
}

export type SectionFrame = (panels: SectionContent) => React.ReactNode

type SectionPlace<View extends string> = {
  view: View
  ids: string[]
  openId?: string
  ready: boolean
  rightLabel?: string
}

function samePlace<View extends string>(a: SectionPlace<View> | null, b: SectionPlace<View>) {
  return (
    a !== null &&
    a.view === b.view &&
    a.openId === b.openId &&
    a.ready === b.ready &&
    a.rightLabel === b.rightLabel &&
    a.ids.join("\n") === b.ids.join("\n")
  )
}

/**
 * The frame stays while the section inside it changes, so the left page is
 * never drawn again. The section's record goes into a spot in the right panel,
 * and what it says about its rows comes back as `place`. `ready` is whether a
 * section that reports nothing, such as Overview, counts as read.
 */
export function useSectionFrame<View extends string>(view: View, ready: boolean) {
  const [rightSpot, setRightSpot] = React.useState<HTMLDivElement | null>(null)
  const [reported, setReported] = React.useState<SectionPlace<View> | null>(null)
  const report = React.useCallback(
    (next: SectionPlace<View>) => setReported((current) => (samePlace(current, next) ? current : next)),
    []
  )
  const place: SectionPlace<View> = reported?.view === view ? reported : { view, ids: [], ready }
  const frame: SectionFrame = (panels) => (
    <SectionPanels view={view} panels={panels} rightSpot={rightSpot} onReport={report} />
  )
  return {
    frame,
    place,
    /** What the right panel holds: the spot a section's record is drawn into. */
    rightContent: <div ref={setRightSpot} className="flex h-full min-h-0 flex-col" />,
  }
}

function SectionPanels<View extends string>({
  view,
  panels,
  rightSpot,
  onReport,
}: {
  view: View
  panels: SectionContent
  rightSpot: HTMLDivElement | null
  onReport: (place: SectionPlace<View>) => void
}) {
  // Compared as text: a section hands over a fresh list every render.
  const idsText = panels.ids.join("\n")
  const rightLabel = panels.right?.label
  const ready = panels.ready ?? true
  React.useEffect(() => {
    onReport({ view, ids: idsText ? idsText.split("\n") : [], openId: panels.openId, ready, rightLabel })
  }, [view, idsText, panels.openId, ready, rightLabel, onReport])

  return (
    <>
      {panels.header}
      {panels.middle}
      {panels.right && rightSpot ? createPortal(panels.right.content, rightSpot) : null}
      {panels.windows}
    </>
  )
}
