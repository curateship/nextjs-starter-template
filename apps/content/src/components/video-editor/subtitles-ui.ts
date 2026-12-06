import * as React from "react"

/**
 * What the Subtitles tab and the subtitle lane share in the open editor
 * (`workspace/docs/subtitles.md`): whether the tab is open, which line is
 * picked, and which line's words should take the cursor next. The editor
 * holds it; a timeline outside an editor has none.
 */
type SubtitlesUi = {
  tabOpen: boolean
  /** Opens the Subtitles tab in the left panel. */
  openTab: () => void
  picked: string | null
  pick: (id: string | null) => void
  /** The line whose words take the cursor once its row is drawn. */
  focusRequest: string | null
  focusWords: (id: string) => void
  focused: () => void
}

export const SubtitlesUiContext = React.createContext<SubtitlesUi | null>(null)

export function useSubtitlesUi() {
  return React.useContext(SubtitlesUiContext)
}

/** The value the editor hands down, given whether its tab is open and how to open it. */
export function useSubtitlesUiValue(tabOpen: boolean, openTab: () => void): SubtitlesUi {
  const [picked, setPicked] = React.useState<string | null>(null)
  const [focusRequest, setFocusRequest] = React.useState<string | null>(null)
  return React.useMemo<SubtitlesUi>(
    () => ({
      tabOpen,
      openTab,
      picked,
      pick: setPicked,
      focusRequest,
      focusWords: (id) => {
        setPicked(id)
        setFocusRequest(id)
        openTab()
      },
      focused: () => setFocusRequest(null),
    }),
    [tabOpen, openTab, picked, focusRequest]
  )
}
