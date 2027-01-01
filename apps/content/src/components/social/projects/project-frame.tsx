import type * as React from "react"

import { type CrmFrame, useCrmFrame } from "@/components/crm/crm-frame"

import { ProjectColumns } from "./project-columns"

/**
 * A project's page for a network whose tabs are the shared lists: each list
 * hands over its middle and its record (`CrmFrame`), and the frame, its left
 * panel and the windows stay put while the tab changes, so nothing flashes
 * (Tyler, 27 Nov 2026: "CLicking on promote tab has a bug that flashes the
 * tab").
 */
export function ProjectFrame({
  section,
  recordLabel,
  left,
  dialogs,
  linked,
  children,
}: {
  /** The tab showing. */
  section: string
  /** What the record is called until the list has said: "Show the post". */
  recordLabel: string
  left: React.ReactNode
  dialogs: React.ReactNode
  /** The record a link named, such as the bell's, which a phone shows on arrival. */
  linked?: string
  children: (frame: CrmFrame) => React.ReactNode
}) {
  const { place, frame, setRightSpot } = useCrmFrame<string>(section)
  const shown = place ? place.showRightFor : linked
  return (
    <ProjectColumns
      left={left}
      middle={children(frame)}
      right={<div ref={setRightSpot} className="flex h-full min-h-0 flex-col" />}
      rightOpen={Boolean(shown)}
      rightId={shown}
      rightLabel={place?.rightShowLabel || recordLabel}
      reopenInHeader
    >
      {dialogs}
    </ProjectColumns>
  )
}
