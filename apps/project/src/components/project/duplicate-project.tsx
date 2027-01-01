import * as React from "react"
import { useNavigate } from "@tanstack/react-router"

import { FormButtons } from "@/components/shared/clicked-dropdown"
import { DropdownView } from "@/components/shared/dropdown-view"
import type { ActionView } from "@/components/shared/record-footer"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { copyOfProject } from "@/lib/api/project/projects"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { getProjectErrorMessage } from "@/lib/project/errors"
import { LIMITS } from "@/lib/project/rules"

const SUFFIX = " (copy)"

/** "Website (copy)", as Duplicate names every copy, cut to fit the name's limit. */
const startingName = (name: string) => name.slice(0, LIMITS.projectName - SUFFIX.length) + SUFFIX

/**
 * Duplicate a project: a new one with the old one's tasks, ready for the next
 * job of the same kind. It asks only for the new name, which starts filled in
 * and selected, so typing replaces it and Duplicate works at once.
 */
export function DuplicateProjectView({
  project,
  back,
  onLeave,
  onClose,
}: ActionView & { project: { id: string; name: string } }) {
  const navigate = useNavigate()
  const [name, setName] = React.useState(() => startingName(project.name))
  const [missing, setMissing] = React.useState(false)
  const [run, busy] = useAsyncAction(getProjectErrorMessage)

  async function duplicate() {
    const next = name.trim()
    if (!next) return setMissing(true)
    let id = ""
    const ok = await run(async () => {
      id = (await copyOfProject(project.id, next)).id
    })
    if (!ok) return
    onClose()
    await navigate({ to: "/projects/$projectId", params: { projectId: id } })
  }

  return (
    <DropdownView
      back={back}
      title={`Duplicate ${project.name}`}
      tip="The new one gets the same tasks, all To do, with nobody assigned and no dates. Nobody is on it yet."
      dirty={name !== startingName(project.name)}
      busy={busy}
      onLeave={onLeave}
      onSubmit={() => void duplicate()}
      footer={<FormButtons submitLabel="Duplicate" busy={busy} onCancel={onLeave} />}
    >
      <div className="grid gap-2">
        <FieldLabel htmlFor="duplicate-project-name">Name</FieldLabel>
        <Input
          id="duplicate-project-name"
          value={name}
          maxLength={LIMITS.projectName}
          autoFocus
          aria-invalid={missing || undefined}
          aria-describedby={missing ? "duplicate-project-wrong" : undefined}
          onFocus={(event) => event.currentTarget.select()}
          onChange={(event) => {
            setName(event.target.value)
            setMissing(false)
          }}
        />
        {missing ? (
          <p id="duplicate-project-wrong" role="alert" className="text-sm text-destructive">
            Give the new project a name.
          </p>
        ) : null}
      </div>
    </DropdownView>
  )
}
