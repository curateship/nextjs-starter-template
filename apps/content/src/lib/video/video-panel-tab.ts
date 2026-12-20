import { keptKey, oneOf, useKept, useKeptOwner } from "@/lib/content-app/kept-in-browser"

/** The editor's right panel with no clip picked: the video's files, or everything else about the video. */
export type VideoPanelTab = "media" | "summary"

export const VIDEO_PANEL_TABS: { value: VideoPanelTab; label: string }[] = [
  { value: "media", label: "Media" },
  { value: "summary", label: "Summary" },
]

/**
 * The tab picked last shows again, in every video (coming-back.md). Held here
 * so a button elsewhere in the editor whose settings are on Summary, such as
 * Elements' Progress bar, can open it.
 */
export function useVideoPanelTab() {
  return useKept<VideoPanelTab>(
    keptKey("editor-video-tab", useKeptOwner()),
    "media",
    oneOf(VIDEO_PANEL_TABS.map((one) => one.value))
  )
}
