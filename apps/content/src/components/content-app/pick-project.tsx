import * as React from "react"

import { ProjectChoice } from "@/components/content-app/record-picture"
import { FormDropdown } from "@/components/shared/clicked-dropdown"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { showErrorToast } from "@/lib/toast/error-toast"

/**
 * "Which project?", asked where it was clicked by something that belongs to
 * one project, such as Ideas or the self-promotion threads, while the list
 * shows every project's posts (Tyler's pick, 27 Nov 2026: "Ideas asks which
 * project first"). The first project is picked to begin with, so Next is
 * never idle.
 */
export function PickProject({
  open,
  title,
  description,
  projects,
  onPick,
  onClose,
}: {
  open: boolean
  title: string
  description: string
  projects: { id: string; name: string }[]
  onPick: (projectId: string) => void
  onClose: () => void
}) {
  const [picked, setPicked] = React.useState<string | null>(null)
  const projectId = picked && projects.some((project) => project.id === picked) ? picked : (projects[0]?.id ?? null)
  const none = "No project uses this network yet. Add it in the project's Networks."
  return (
    <FormDropdown
      open={open}
      title={title}
      submitLabel="Next"
      onSubmit={() => (projectId ? onPick(projectId) : showErrorToast(none))}
      onClose={onClose}
    >
      <p className="text-sm text-muted-foreground">{projects.length ? description : none}</p>
      {projects.length ? (
        <div className="grid gap-2">
          <Label htmlFor="pick-project">Project</Label>
          <Select value={projectId ?? undefined} onValueChange={setPicked}>
            <SelectTrigger id="pick-project" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {projects.map((project) => (
                <SelectItem key={project.id} value={project.id}>
                  <ProjectChoice projectId={project.id} name={project.name} />
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      ) : null}
    </FormDropdown>
  )
}
