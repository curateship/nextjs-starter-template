import * as React from "react"

import type { StudioPanel } from "@/components/video-editor/studio-panels"

/**
 * The rail tab a video's editor opens on. The first video a visit opens
 * starts on Media (Tyler, 5 Dec 2026: "Clicking on the video in project. The
 * first load should have the media rail selected and not the videos rail").
 * Every video after it in the same visit, switched to from the Videos tab,
 * opens on Videos, so the list stays where it was clicked. The editor starts
 * afresh for each video, which is why this is kept above it, in the route.
 */
export function useOpeningPanel(videoId: string | undefined): StudioPanel {
  const [firstVideoId] = React.useState(videoId)
  const [switched, setSwitched] = React.useState(false)
  if (!switched && videoId !== firstVideoId) setSwitched(true)
  return switched || videoId !== firstVideoId ? "videos" : "media"
}
