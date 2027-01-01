import * as React from "react"

/** Which of the left ⋮'s headings a message elsewhere on the page can open. */
type ProgramMenuSection = "rules"

/** Opens the program's ⋮ at one of its headings, or null where there is no ⋮. */
const OpenProgramMenu = React.createContext<((section: ProgramMenuSection) => void) | null>(null)

export const OpenProgramMenuProvider = OpenProgramMenu.Provider

export function useOpenProgramMenu() {
  return React.useContext(OpenProgramMenu)
}
