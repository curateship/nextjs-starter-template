import * as React from "react"

/**
 * Whether the list showing holds every project's rows, as a commenting
 * block's lists on the Projects dashboard do (`workspace/docs/commenting.md`),
 * so each row names its project. A project's own lists leave it off.
 */
const ProjectNamesContext = React.createContext(false)

export const ProjectNamesProvider = ProjectNamesContext.Provider

/** Whether every project's rows are listed. */
export function useEveryProject() {
  return React.useContext(ProjectNamesContext)
}

/** "Taskly · " before a row's line while every project's rows are listed, and nothing otherwise. */
export function useProjectPrefix() {
  const on = React.useContext(ProjectNamesContext)
  return React.useCallback((name: string | null | undefined) => (on && name ? `${name} · ` : ""), [on])
}
