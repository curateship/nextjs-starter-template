import * as React from "react"
import { PlusIcon, Trash2Icon } from "lucide-react"

import { BinView } from "@/components/project/bin-view"
import { AddPeopleView, canAddPeople, ProjectMembersList } from "@/components/project/project-members"
import { ProjectSettingsList } from "@/components/project/project-settings"
import { useSaveProject } from "@/components/project/use-save-project"
import { MenuPanelRow, MenuViewFooterButton, MenuViewRow } from "@/components/shared/notes/menu-views"
import { LockRow } from "@/components/shared/notes/page-rows"
import { type MySettingsTab, TabbedMenu } from "@/components/shared/notes/tabbed-menu"
import type { ProjectPage } from "@/lib/api/project/projects"
import { runsTheTeam } from "@/lib/project/rules"

/** How wide every left ⋮ here is, as the shell's. */
export const LEFT_MENU_WIDTH = "18.4rem"

/**
 * The project's ⋮ menu, at the right of its left panel's header (Tyler, 5 Nov
 * 2026: "Replace the project settings cog with a 3 dot vertical and convert
 * the modal into a dropdown instead"). Settings is its rows, with Lock blocks
 * as the tab's footer: it makes the page read only, even for the site admin,
 * until Unlock blocks (same day: "add a function here to lock the tip tap").
 * Members is the second tab, with Invite as its footer, so a long list never
 * pushes it out of view.
 *
 * Both are the site admin's alone (Tyler, 16 Oct 2026: "Employees dont even
 * see the settings cog or page. Only admin see it"). Anyone else, and a "Just
 * me" list, has a ⋮ with the Bin and nothing more, since they bring back what
 * they deleted from there.
 */
export function ProjectMenu({
  page,
  onNoteRestored,
  onAdd,
}: {
  page: ProjectPage
  onNoteRestored: () => void
  /** The header has no room for its +, so the ⋮ starts with it. Called once the ⋮ has shut. */
  onAdd?: () => void
}) {
  const { project } = page
  const lock = useSaveProject(project.id)
  const [open, setOpen] = React.useState(false)
  const adding = React.useRef(false)
  const runs = runsTheTeam(page.myRole) && !project.personal
  if (!runs && project.archived) return null
  const addRow = onAdd ? (
    <MenuPanelRow
      id="project-menu-add"
      icon={<PlusIcon />}
      title="New"
      onOpen={() => {
        adding.current = true
        setOpen(false)
      }}
    />
  ) : null
  const tabs: MySettingsTab[] = runs
    ? [
        {
          value: "settings",
          label: "Settings",
          content: (
            <>
              {addRow}
              <ProjectSettingsList page={page} onNoteRestored={onNoteRestored} />
            </>
          ),
          // An archived project's page can't change.
          footer: project.archived ? undefined : (
            <LockRow
              locked={project.notesLocked}
              busy={lock.busy}
              onLock={(notesLocked) => void lock.save({ notesLocked })}
            />
          ),
        },
        {
          value: "members",
          label: "Members",
          content: <ProjectMembersList page={page} />,
          footer: canAddPeople(page) ? (
            <MenuViewFooterButton id="invite" icon={<PlusIcon />} view={(leave) => <AddPeopleView page={page} onLeave={leave} />}>
              Invite
            </MenuViewFooterButton>
          ) : undefined,
        },
      ]
    : [
        {
          value: "more",
          label: "More",
          content: (
            <>
              {addRow}
              <div className="grid p-1.5">
                <MenuViewRow
                  id="bin"
                  icon={<Trash2Icon />}
                  label="Bin"
                  view={(leave) => <BinView projectId={project.id} onLeave={leave} onNoteRestored={onNoteRestored} />}
                />
              </div>
            </>
          ),
        },
      ]
  return (
    <TabbedMenu
      flat
      hideLoneTab
      label={runs ? "Project settings" : "More for this project"}
      align="start"
      width={LEFT_MENU_WIDTH}
      open={open}
      onOpenChange={setOpen}
      onCloseAutoFocus={(event) => {
        if (!adding.current) return
        adding.current = false
        event.preventDefault()
        onAdd?.()
      }}
      tabs={tabs}
    />
  )
}
