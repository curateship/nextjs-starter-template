import * as React from "react"

/**
 * Pause commenting for one project on the network whose lists show, drawn at
 * the foot of its keywords dropdown (Tyler, 14 Nov 2026, of the Pause button
 * on the Commenting row in the left panel: "remove this pause thing. that
 * belings in the keyword dropdown"). The Commenting block's lists provide it
 * while Filter names one project (`commenting-page.tsx`, `reddit-module.tsx`);
 * with every project's posts showing there is none.
 */
export type CommentingPause = {
  /** "Reddit", "Medium". */
  networkName: string
  paused: boolean
  /** Pauses commenting on this network alone, or with false resumes it. */
  onToggle: (paused: boolean) => Promise<void>
}

export const CommentingPauseContext = React.createContext<CommentingPause | null>(null)
