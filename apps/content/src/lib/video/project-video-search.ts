/**
 * The editor's address names the video it has open, `?video=<id>`, and may
 * name the rail panel to open on: `?panel=copy`, which Make this a template
 * uses, `?panel=templates`, which a video made from a template in New
 * video opens on (templates.md), or `?panel=exports`, which a copy made in
 * another language opens on from the Translate window (another-language.md).
 * `?panel=translate` is no rail panel: it opens the editor on Another
 * language, which a draft's panel on Content asks for (draft-panel.md):
 * Tools on it, or its window on a screen too narrow for the left panel.
 * `?panel=subtitles` and `?panel=description` come from a draft's Subtitles
 * and Description cards on Content: Tools open on that tool.
 * `?from=drafts` says the video was opened
 * from Content's Drafts list, which the header's back arrow returns to; with
 * none it returns to All content. Anything else is dropped, and the project
 * opens on its remembered video and its Videos tab.
 */
export const LINKED_PANELS = ["copy", "templates", "exports", "translate", "subtitles", "description"] as const
export type LinkedPanel = (typeof LINKED_PANELS)[number]
export type VideoSearch = {
  video?: string
  panel?: LinkedPanel
  from?: "drafts"
  /**
   * An address from before 3 Dec 2026 that opened the editor's Thumbnail
   * section, which is now the Thumbnail editor: the route sends it there.
   */
  thumbnails?: true
}

export function readVideoSearch(search: Record<string, unknown>): VideoSearch {
  const video = search.video
  return {
    ...(search.panel === "thumbnail" ? { thumbnails: true as const } : {}),
    ...(typeof video === "string" && /^[A-Za-z0-9-]{1,36}$/.test(video) ? { video } : {}),
    ...(LINKED_PANELS.includes(search.panel as LinkedPanel) ? { panel: search.panel as LinkedPanel } : {}),
    ...(search.from === "drafts" ? { from: "drafts" as const } : {}),
  }
}
