import { FolderIcon } from "lucide-react"

import { IconChoiceMenu } from "@/components/content-app/content-kind-menu"

/**
 * The tools' "Which project" dropdown: All projects, No project, or one
 * project, each with its count. It is `IconChoiceMenu`, so in a header under
 * 576px, as on a phone, it is a folder icon alone and the header's ⋮ stays on
 * the screen: "All projects 1" pushed "More for tallies" 32px past a 390px
 * screen (polish batch 10, 1 Dec 2026). Its tooltip and its open list still
 * name the project.
 */
export function ProjectFilterMenu({
  value,
  choices,
  onPick,
}: {
  /** "" for All projects. */
  value: string
  choices: { value: string; label: string; count: number }[]
  onPick: (next: string) => void
}) {
  return (
    <IconChoiceMenu wordsAlone label="Which project" value={value} choices={choices.map((choice) => ({ ...choice, icon: FolderIcon }))} onPick={onPick} />
  )
}
