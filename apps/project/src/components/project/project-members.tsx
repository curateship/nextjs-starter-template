import * as React from "react"
import { useRouter } from "@tanstack/react-router"
import { CrownIcon, MailIcon, PlusIcon, Trash2Icon } from "lucide-react"

import { InviteView } from "@/components/project/invite"
import { PersonAvatar } from "@/components/project/task-bits"
import { DropdownView } from "@/components/shared/dropdown-view"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import {
  addMemberToProject,
  removeMemberFromProject,
  saveProjectLead,
  type ProjectMemberRow,
  type ProjectPage,
} from "@/lib/api/project/projects"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { dropdownRow } from "@/lib/layout/dropdown-look"
import { focusRingInset } from "@/lib/layout/focus-ring"
import { getProjectErrorMessage } from "@/lib/project/errors"
import { runsTheTeam } from "@/lib/project/rules"
import { cn } from "@/lib/utils"

/** A "Just me" list is one person's, and an archived project can't change. */
const isReadOnly = (page: ProjectPage) => page.project.archived || page.project.personal

/** With everyone on it, nobody is added by hand. */
export const canAddPeople = (page: ProjectPage) =>
  !isReadOnly(page) && !page.project.wholeTeam && (page.addable.length > 0 || runsTheTeam(page.myRole))

/**
 * The project's members, in the Members tab of its ⋮, which only the site
 * admin opens. Only members see the project, and only they can be handed its
 * tasks. The crown names one member the lead, who hears every Stuck, unblocked
 * and Done on the project.
 */
export function ProjectMembersList({ page }: { page: ProjectPage }) {
  const router = useRouter()
  const [run, busy] = useAsyncAction(getProjectErrorMessage)
  const [removing, setRemoving] = React.useState<ProjectMemberRow | null>(null)
  const readOnly = isReadOnly(page)
  const wholeTeam = page.project.wholeTeam

  async function setLead(member: ProjectMemberRow) {
    const isLead = page.project.leadUserId === member.userId
    const ok = await run(
      () => saveProjectLead(page.project.id, isLead ? null : member.userId)
    )
    if (ok) await router.invalidate()
  }

  async function remove(member: ProjectMemberRow) {
    const ok = await run(
      () => removeMemberFromProject(page.project.id, member.userId)
    )
    if (!ok) return
    setRemoving(null)
    await router.invalidate()
  }

  return (
    <div className="grid gap-3 p-3">
      {wholeTeam ? (
        <p className="text-sm text-muted-foreground">
          Everyone on the team is on it, with anyone who joins later. Turn off Everyone on the team in Settings to
          change that.
        </p>
      ) : null}
      {page.members.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {canAddPeople(page)
            ? "Nobody is on this project. Invite a teammate so tasks can be handed to them."
            : "Nobody is on this project."}
        </p>
      ) : (
        <ul className="-mx-1.5 grid">
          {page.members.map((member) => (
            <li key={member.userId} className="flex items-center gap-1 rounded-md pr-1 hover:bg-accent">
              <span className="flex min-w-0 flex-1 items-center gap-3 px-1.5 py-1.5">
                <PersonAvatar name={member.name} avatarUrl={member.avatarUrl} size="default" />
                <span className="min-w-0 flex-1">
                  <span className="flex min-w-0 items-center gap-1.5 text-sm font-medium">
                    <span className="truncate">
                      {member.name}
                      {member.userId === page.myUserId ? " (you)" : ""}
                    </span>
                    {member.userId === page.project.leadUserId ? <Badge variant="secondary">Lead</Badge> : null}
                  </span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {member.title ? `${member.title} · ` : ""}
                    {member.openTasks} open{" "}
                    {member.openTasks === 1 ? "task" : "tasks"}
                  </span>
                </span>
              </span>
              {readOnly ? null : (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={busy}
                      aria-pressed={member.userId === page.project.leadUserId}
                      aria-label={
                        member.userId === page.project.leadUserId
                          ? `Stop ${member.name} leading the project`
                          : `Make ${member.name} the lead`
                      }
                      onClick={() => void setLead(member)}
                    >
                      <CrownIcon
                        className={cn(
                          "size-4",
                          member.userId === page.project.leadUserId && "fill-current text-amber-500"
                        )}
                      />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>
                    {member.userId === page.project.leadUserId ? "Stop leading" : "Make lead"}
                  </TooltipContent>
                </Tooltip>
              )}
              {readOnly || wholeTeam ? null : (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Remove ${member.name} from the project`}
                      onClick={() => setRemoving(member)}
                    >
                      <Trash2Icon className="size-4" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Remove from the project</TooltipContent>
                </Tooltip>
              )}
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog
        open={Boolean(removing)}
        onOpenChange={(open) => {
          if (!open) setRemoving(null)
        }}
        title={removing ? `Remove ${removing.name} from the project?` : "Remove member?"}
        description={
          removing
            ? `${removing.name} will no longer see this project. Their tasks here stay, with nobody assigned and a note saying they were ${removing.name}'s.`
            : null
        }
        confirmLabel="Remove"
        loading={busy}
        onConfirm={async () => {
          if (removing) await remove(removing)
        }}
      />
    </div>
  )
}

/** Invite: a teammate on the team already, or somebody new to it. */
export function AddPeopleView({ page, onLeave }: { page: ProjectPage; onLeave: () => void }) {
  const router = useRouter()
  const [run, busy] = useAsyncAction(getProjectErrorMessage)
  const [inviting, setInviting] = React.useState(false)
  if (inviting) {
    const back = () => setInviting(false)
    return <InviteView back onLeave={back} onClose={back} />
  }
  return (
    <DropdownView
      title="Invite"
      busy={busy}
      onLeave={onLeave}
      footer={
        runsTheTeam(page.myRole) ? (
          <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => setInviting(true)}>
            <MailIcon className="size-4" />
            Invite someone new to the team
          </Button>
        ) : undefined
      }
    >
      {page.addable.length === 0 ? (
        <p className="text-sm text-muted-foreground">Everyone on the team is on this project.</p>
      ) : (
        <div className="-mx-1.5 grid">
          {page.addable.map((person) => (
            <button
              key={person.userId}
              type="button"
              disabled={busy}
              className={cn(dropdownRow, focusRingInset)}
              onClick={async () => {
                if (await run(() => addMemberToProject(page.project.id, person.userId))) await router.invalidate()
              }}
            >
              <PersonAvatar name={person.name} avatarUrl={person.avatarUrl} />
              <span className="min-w-0 flex-1 truncate">{person.name}</span>
              <PlusIcon aria-hidden className="size-4 text-muted-foreground" />
            </button>
          ))}
        </div>
      )}
    </DropdownView>
  )
}

/** The Members tab inside the dropdown a row of the Projects table opens. */
export function ProjectMembersView({ page, onLeave }: { page: ProjectPage; onLeave: () => void }) {
  const [adding, setAdding] = React.useState(false)
  if (adding) return <AddPeopleView page={page} onLeave={() => setAdding(false)} />
  return (
    <DropdownView
      title="Members"
      flush
      onLeave={onLeave}
      footer={
        canAddPeople(page) ? (
          <Button type="button" variant="outline" size="sm" onClick={() => setAdding(true)}>
            <PlusIcon className="size-4" />
            Invite
          </Button>
        ) : undefined
      }
    >
      <ProjectMembersList page={page} />
    </DropdownView>
  )
}
