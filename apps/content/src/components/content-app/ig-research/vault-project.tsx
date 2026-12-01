import * as React from "react"

import { PickProjectDialog } from "@/components/content-app/pick-project-dialog"
import { getIgResearchErrorMessage, saveResearchFn } from "@/lib/api/content-app/ig-research"
import { showErrorToast } from "@/lib/toast/error-toast"

/**
 * Which Content project a research project's Save to vault, Make a draft and
 * Make a carousel go to (`workspace/docs/ig-research.md`): the one it is filed
 * under. Filed under none, the first of them asks which project, and the
 * research project is filed under the one picked, so it never asks again.
 * Outside IG Research there is no provider, and each button uses the project
 * it was handed.
 */
type VaultProject = { resolve: () => Promise<string | null> }

const VaultProjectContext = React.createContext<VaultProject | null>(null)

/** The project to save into: the filed one, the one picked when asked, or null when the question was closed. */
export function useVaultProject(fallback: string): () => Promise<string | null> {
  const context = React.useContext(VaultProjectContext)
  return React.useCallback(() => (context ? context.resolve() : Promise.resolve(fallback)), [context, fallback])
}

export function VaultProjectProvider({
  researchId,
  filedId,
  projects,
  onFiled,
  children,
}: {
  researchId: string
  filedId: string | null
  projects: { id: string; name: string }[]
  /** The research project was filed under the project picked; the screen reads itself again. */
  onFiled: () => void | Promise<void>
  children: React.ReactNode
}) {
  const [asking, setAsking] = React.useState(false)
  const answer = React.useRef<((projectId: string | null) => void) | null>(null)

  const value = React.useMemo<VaultProject>(
    () => ({
      resolve: () => {
        if (filedId) return Promise.resolve(filedId)
        if (!projects.length) {
          showErrorToast("Make a project first, on the Projects dashboard. Its Vault is where ideas from here are kept.")
          return Promise.resolve(null)
        }
        return new Promise((resolve) => {
          answer.current = resolve
          setAsking(true)
        })
      },
    }),
    [filedId, projects.length]
  )

  const finish = (projectId: string | null) => {
    setAsking(false)
    answer.current?.(projectId)
    answer.current = null
  }

  return (
    <VaultProjectContext.Provider value={value}>
      {children}
      <PickProjectDialog
        open={asking}
        title="Which project?"
        description="Ideas from this research go in a project's Vault. The research project is filed under the one you pick, so this is asked once."
        projects={projects}
        onPick={(projectId) => {
          saveResearchFn(researchId, { contentProjectId: projectId })
            .then(async () => {
              await onFiled()
              finish(projectId)
            })
            .catch((error: unknown) => {
              showErrorToast(getIgResearchErrorMessage(error))
              finish(null)
            })
        }}
        onClose={() => finish(null)}
      />
    </VaultProjectContext.Provider>
  )
}
