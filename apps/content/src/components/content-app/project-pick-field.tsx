import * as React from "react"

import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { ProjectChoice } from "@/components/content-app/record-picture"

/**
 * The Project row first in a network's add-keyword form, while a commenting
 * block lists every project's posts: a keyword belongs to one project, so
 * New keyword asks which (Part 24, `workspace/docs/commenting.md`). The
 * first project is picked to begin with, so Add is never idle.
 */
export function useProjectPick(projects: readonly { id: string; name: string }[] | null) {
  const [picked, setPicked] = React.useState<string | null>(null)
  const projectId = projects ? (projects.find((project) => project.id === picked) ?? projects[0])?.id : undefined
  const field = projects ? (
    <div className="grid gap-2">
      <Label htmlFor="keyword-project">Project</Label>
      <Select value={projectId} onValueChange={setPicked}>
        <SelectTrigger id="keyword-project" className="w-full">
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
  ) : null
  return { projectId, field }
}
