/**
 * The line under a video asked for in its project, "Asked for in the project:
 * A 30 second walk", with the whole request for its tooltip. Nothing when the
 * request says no more than the video's name, which stands right above it
 * (Tyler, 19 Dec 2026, picking "The editor's Videos list drops a repeated line").
 */
export function requestNote(request: string | null, videoName: string): { line: string; full: string } | undefined {
  const name = videoName.trim().toLowerCase()
  const more = request
    ?.split("\n")
    .map((line) => line.trim())
    .find((line) => line && line.toLowerCase() !== name)
  return request && more ? { line: `Asked for in the project: ${more}`, full: request } : undefined
}
