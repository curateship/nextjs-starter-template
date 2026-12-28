import type * as React from "react"

import type { NewActivity } from "@/components/travel/new-activity"
import type { BoardLayout } from "@/components/travel/use-board-layout"

/** The Board's layout for a test that draws the Board without the page around it: nothing folded, hidden or opened. */
export const plainLayout = (patch: Partial<BoardLayout> = {}): BoardLayout => ({
  folded: new Set(),
  toggleFolded: () => {},
  allFolded: false,
  toggleFoldAll: () => {},
  ideasHidden: false,
  setIdeasHidden: () => {},
  ideasPinned: false,
  setIdeasPinned: () => {},
  pastHidden: false,
  setPastHidden: () => {},
  timesHidden: false,
  setTimesHidden: () => {},
  showsTimes: () => !patch.timesHidden,
  toggleTimes: () => {},
  isPartFolded: () => false,
  togglePart: () => {},
  foldEveryPart: () => {},
  isOnlyPartOpen: () => false,
  toggleAllPartsBut: () => {},
  reading: false,
  jump: null,
  jumpTo: () => {},
  unhide: () => {},
  forgetJump: () => {},
  ...patch,
})

/** New activity for a test that never opens it: only what opens it is drawn. */
export const closedNewActivity: NewActivity = Object.assign((_key: string, _day: number | null, trigger: React.ReactNode) => trigger, {
  open: () => {},
  quick: async () => "made" as const,
})
