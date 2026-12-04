import * as React from "react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { ProjectChoice } from "@/components/content-app/record-picture"

/**
 * "Which project?", asked first by a commenting block's window that belongs
 * to one project, such as Ideas or the self-promotion threads, while the list
 * shows every project's posts (Tyler's pick, 27 Nov 2026: "Ideas asks which
 * project first"). The first project is picked to begin with, so Next is
 * never idle.
 */
export function PickProjectDialog({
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
  return (
    <Dialog open={open} onOpenChange={(next) => (next ? null : onClose())}>
      <DialogContent variant="admin">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <DialogBody>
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
          ) : (
            <p className="text-sm text-muted-foreground">No project uses this network yet. Add it to a project in the project&apos;s ⋮.</p>
          )}
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          {projectId ? (
            <Button type="button" onClick={() => onPick(projectId)}>
              Next
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
