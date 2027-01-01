import { deleteAction } from "@/components/shared/three-panel/record-actions"
import { deleteSavedVideosFn, getSavedVideoErrorMessage, loadSavedVideoDeleteSummary } from "@/lib/api/viral/viral-videos"
import { askedName } from "@/lib/content-app/asked-name"

/**
 * Delete saved videos, one or the ticked ones. Before it asks, it reads how
 * many of them the vault keeps a copy of and says so: those files stay, so a
 * saved idea never stops playing. `onDeleted` is given the ids that went.
 */
export const deleteSavedVideosAction = (videos: { savedVideoId: string; title: string }[], onDeleted: (ids: string[]) => Promise<unknown>) => {
  const ids = videos.map((video) => video.savedVideoId)
  const one = videos.length === 1
  return deleteAction({
    label: one ? "Delete the saved video" : "Delete the saved videos",
    confirmLabel: one ? "Delete video" : "Delete videos",
    title: one ? `Delete ${askedName(videos[0].title, "this saved video")}?` : `Delete ${videos.length} saved videos?`,
    description: async () => {
      const { inVault } = await loadSavedVideoDeleteSummary(ids)
      const goes = one
        ? "It goes for good, with its downloaded file, its breakdown and its cover."
        : "They go for good, with their downloaded files, breakdowns and covers."
      if (!inVault) return `${goes} Nothing in the vault uses ${one ? "it" : "them"}.`
      if (one) return `${goes} It is in the vault, which keeps its own copy, so that idea still plays.`
      return `${goes} ${inVault === 1 ? "One of them is" : `${inVault} of them are`} in the vault. The vault keeps its copy, so ${inVault === 1 ? "that idea still plays" : "those ideas still play"}.`
    },
    describeError: getSavedVideoErrorMessage,
    work: async () => {
      const { deleted } = await deleteSavedVideosFn(ids)
      if (deleted.length) await onDeleted(deleted)
    },
  })
}
