import { plural } from "@/lib/format/plural"

/** What a click that sends a finished video or carousel to the Bin is called, on a row, a card and in Select. */
export const BIN_LABEL = "Move to the Bin"

/** A finished video or carousel goes to the project's Bin for 30 days; a draft and a thumbnail go for good. */
export function goesToBin(draft: { kind: string; status?: string }): boolean {
  return draft.kind !== "thumbnail" && draft.status !== "draft"
}

/** How many of each go, from the server's own count. A kind left out has none. */
export type DeleteSummary = { videos?: number; videoExports?: number; carousels?: number; carouselExports?: number; thumbnails?: number }

/**
 * What the delete window says, as the editors' own delete windows say it: a
 * video's exports go with it, a carousel's kept exports stay, and a
 * thumbnail goes with its picture.
 */
export function describeDelete({ videos = 0, videoExports = 0, carousels = 0, carouselExports = 0, thumbnails = 0 }: DeleteSummary) {
  const parts = [
    videos ? `${videos} ${plural(videos, "video")}${videoExports ? ` with ${videoExports} ${plural(videoExports, "export")}` : ""}` : "",
    carousels ? `${carousels} ${plural(carousels, "carousel")}` : "",
    thumbnails ? `${thumbnails} ${plural(thumbnails, "thumbnail")}` : "",
  ].filter(Boolean)
  const listed = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : parts[0]
  const kept = carouselExports ? ` The ${carousels === 1 ? "carousel's" : "carousels'"} ${carouselExports} kept ${plural(carouselExports, "export")} stay.` : ""
  // As the Thumbnail editor's own delete window says it.
  const library = thumbnails
    ? " A starred thumbnail takes its picture out of the media library too; the rest of your media library stays."
    : " Your media library stays."
  // A thumbnail alone has no history; a video or a carousel does.
  if (!videos && !carousels) return `This deletes ${listed}.${library}`
  const one = videos + carousels + thumbnails === 1
  return `This deletes ${listed} and ${one ? "its" : "their"} history.${kept}${library}`
}
