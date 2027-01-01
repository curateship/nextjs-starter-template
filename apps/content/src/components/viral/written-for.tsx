import * as React from "react"

import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

type Project = { id: string; name: string }

/** The project a script or hooks are written for. It starts on the one the list holds, and follows it when that changes. */
export function useWrittenFor(projects: Project[], writeForId: string | null) {
  const [projectId, setProjectId] = React.useState(writeForId ?? "")
  const [from, setFrom] = React.useState(writeForId)
  if (from !== writeForId) {
    setFrom(writeForId)
    setProjectId(writeForId ?? "")
  }
  return { project: projects.find((project) => project.id === projectId) ?? null, pick: setProjectId }
}

export function WrittenFor({ id, projects, project, onPick, what }: { id: string; projects: Project[]; project: Project | null; onPick: (id: string) => void; /** "the script is", "the hooks are". */ what: string }) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>Written for</Label>
      {projects.length ? (
        <Select value={project?.id ?? ""} onValueChange={onPick}>
          <SelectTrigger id={id} className="w-full">
            <SelectValue placeholder="Pick a project" />
          </SelectTrigger>
          <SelectContent>
            {projects.map((one) => (
              <SelectItem key={one.id} value={one.id}>
                {one.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : (
        <p className="text-sm text-muted-foreground">Make a project of your own first. Its topic is what {what} written for.</p>
      )}
    </div>
  )
}
