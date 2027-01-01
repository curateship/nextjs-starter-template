import { useNavigate } from "@tanstack/react-router"

import { ProjectColorSelect } from "@/components/project/project-form-fields"
import { NewChoice, NewQuestion, NewRecord, NewText } from "@/components/shared/three-panel/new-record"
import { createNewProject } from "@/lib/api/project/projects"
import { getProjectErrorMessage } from "@/lib/project/errors"
import { LIMITS, type ProjectColor } from "@/lib/project/rules"

type Values = { team: string; name: string; color: ProjectColor }

/**
 * New project, in the shell's New dropdown, then its page opens. `teams` is
 * every team, for the site admin, who picks which one the project is in (Tyler,
 * 19 Oct 2026); it starts on `startTeamId`, or on the only team. Nobody is on
 * the new project yet.
 */
export function NewProject({
  teams,
  startTeamId,
}: {
  teams: { id: string; name: string }[]
  startTeamId: string | null
}) {
  const navigate = useNavigate()
  const first = startTeamId ?? (teams.length === 1 ? teams[0].id : "")
  return (
    <NewRecord<Values, string>
      // The team Filter shows is the one it starts on, which may have changed since.
      key={first}
      noun="project"
      empty={{ team: first, name: "", color: "blue" }}
      missing={({ team, name }) => ({
        ...(teams.length && !team ? { team: "Pick the team the project is in." } : {}),
        ...(name.trim() ? {} : { name: "Give the project a name." }),
      })}
      describeError={getProjectErrorMessage}
      create={async ({ team, name, color }) => (await createNewProject({ name: name.trim(), color }, team || undefined)).id}
      onCreated={(projectId) => void navigate({ to: "/projects/$projectId", params: { projectId } })}
    >
      {(form) => (
        <>
          {teams.length ? (
            <NewChoice
              form={form}
              name="team"
              label="Team"
              placeholder="Pick a team"
              options={teams.map((team) => ({ value: team.id, label: team.name }))}
            />
          ) : null}
          <NewText
            form={form}
            name="name"
            label="Name"
            hint="Nobody is on a new project. Add people under Members in its ⋮."
            max={LIMITS.projectName}
            example="Website launch"
          />
          <NewQuestion form={form} name="color" label="Colour">
            <ProjectColorSelect id={form.id("color")} value={form.values.color} onChange={(color) => form.set({ color })} />
          </NewQuestion>
        </>
      )}
    </NewRecord>
  )
}
