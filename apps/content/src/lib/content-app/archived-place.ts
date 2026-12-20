import { NO_PROJECT, type EditorBackTarget } from "@/lib/content-app/editors"

/**
 * Where an Archived video is looked at (`workspace/docs/archived-videos.md`):
 * on its project's Content, its panel open, since it has no files left for
 * the video editor. One in No project, which has no Content tab, shows on the
 * Editors block's list.
 */
export function archivedVideoPlace(projectId: string, project: EditorBackTarget | null, videoId: string) {
  return !project || project.noProject
    ? { to: "/admin/projects" as const, search: { editor: "video" as const, project: NO_PROJECT, open: videoId } }
    : { to: "/admin/projects/$projectId" as const, params: { projectId }, search: { archive: "1" as const, draft: videoId } }
}
