import * as React from "react"
import { useRouter } from "@tanstack/react-router"
import { PlusIcon, RefreshCwIcon, Trash2Icon } from "lucide-react"

import { HandOverView } from "@/components/project/hand-over"
import { InviteSentView, InviteView } from "@/components/project/invite"
import { PersonView } from "@/components/project/person-record"
import { MenuViewButton } from "@/components/project/settings-rows"
import { PersonAvatar } from "@/components/project/task-bits"
import { ViewDropdown } from "@/components/shared/clicked-dropdown"
import { DropdownView } from "@/components/shared/dropdown-view"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import {
  removeManyFromTeam,
  resendTeamInvite,
  type BulkResult,
  type SentInvite,
  type TeamDashboard as TeamDashboardData,
  type TeamMemberRow,
} from "@/lib/api/project/teams"
import { describeBulkResult } from "@/lib/format/bulk-result"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { focusRingInset } from "@/lib/layout/focus-ring"
import { getProjectErrorMessage } from "@/lib/project/errors"
import { useTeamId } from "@/lib/project/team-scope"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

/**
 * Sends somebody's invite again, and the dropdown after it that says whether
 * the fresh "Set your password" email went. In Team settings' Members tab and
 * on the Team dashboard's Members block.
 */
export function useResendInvite() {
  const teamId = useTeamId()
  const [run, busy] = useAsyncAction(getProjectErrorMessage)
  const [resent, setResent] = React.useState<{ email: string; invite: SentInvite } | null>(null)
  return {
    busy,
    resend: (member: Pick<TeamMemberRow, "userId" | "email">) =>
      void run(async () => {
        const invite = await resendTeamInvite(member.userId, teamId)
        setResent({ email: member.email, invite })
      }),
    drawn: resent ? (
      <ViewDropdown
        label="Invite sent again"
        onClose={() => setResent(null)}
        view={(view) => <InviteSentView title="Invite sent again" {...resent} {...view} />}
      />
    ) : null,
  }
}

/**
 * Everyone on the team, in Team settings' Members tab (the Team dashboard's
 * ⋮), which only the site admin opens. It replaced the Members page on
 * 23 Dec 2026 (Tyler: "add a Members row to the ⋮ menu and remove that members
 * dashboard"): that page was reached only from Manage on the Members block,
 * and a team whose page had no Members block had no way to it. Drawn as
 * Project settings' Members tab is (`ProjectMembersList`). A name opens the
 * person in the same dropdown, where all their tasks can be handed on. Invite
 * people is the tab's footer.
 */
export function TeamMembersList({ data }: { data: TeamDashboardData }) {
  const teamId = useTeamId()
  const router = useRouter()
  const [run, busy] = useAsyncAction(getProjectErrorMessage)
  const invite = useResendInvite()
  const [removing, setRemoving] = React.useState<TeamMemberRow | null>(null)
  const [handingOver, setHandingOver] = React.useState<TeamMemberRow | null>(null)

  async function remove(member: TeamMemberRow) {
    let result: BulkResult = { done: [], kept: [] }
    const ok = await run(async () => {
      result = await removeManyFromTeam([member.userId], teamId)
    })
    if (!ok) return
    if (result.kept.length) {
      showErrorToast(
        describeBulkResult({
          done: result.done.length,
          kept: result.kept.length,
          one: "person",
          many: "people",
          verb: "removed from the team",
        })
      )
    }
    setRemoving(null)
    await router.invalidate()
  }

  return (
    <div className="grid gap-3 p-3">
      {data.members.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nobody on the team yet.</p>
      ) : (
        <ul className="-mx-1.5 grid">
          {data.members.map((member) => (
            <li key={member.userId} className="flex items-center gap-1 rounded-md pr-1 hover:bg-accent">
              <MenuViewButton
                id={`person-${member.userId}`}
                className={cn("flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-md px-1.5 py-1.5 text-left", focusRingInset)}
                view={(leave) => (
                  <PersonView
                    member={member}
                    members={data.members}
                    myRole={data.myRole}
                    myUserId={data.myUserId}
                    back
                    onLeave={leave}
                    onClose={leave}
                  />
                )}
              >
                <PersonAvatar name={member.name} avatarUrl={member.avatarUrl} size="default" />
                <span className="min-w-0 flex-1">
                  <span className="flex min-w-0 items-center gap-1.5 text-sm font-medium">
                    <span className="truncate">{member.name}</span>
                    {member.invited ? <Badge variant="secondary">Invited</Badge> : null}
                  </span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {member.title ? `${member.title} · ` : ""}
                    {member.email}
                  </span>
                </span>
              </MenuViewButton>
              {member.invited ? (
                // The tooltip says it before the click: a fresh email stops the old link.
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Send ${member.name} a fresh link to set their password. The old link stops working.`}
                      disabled={invite.busy}
                      onClick={() => invite.resend(member)}
                    >
                      <RefreshCwIcon className="size-4" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Send the invite again. The old link stops working.</TooltipContent>
                </Tooltip>
              ) : null}
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove ${member.name} from the team`}
                    onClick={() => setRemoving(member)}
                  >
                    <Trash2Icon className="size-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Remove from the team</TooltipContent>
              </Tooltip>
            </li>
          ))}
        </ul>
      )}
      {invite.drawn}
      {handingOver ? (
        <ViewDropdown
          label={`Hand over ${handingOver.name}'s tasks`}
          onClose={() => setHandingOver(null)}
          view={(view) => <HandOverView from={handingOver} members={data.members} {...view} />}
        />
      ) : null}
      <ConfirmDialog
        open={Boolean(removing)}
        onOpenChange={(open) => {
          if (!open) setRemoving(null)
        }}
        title={removing ? `Remove ${removing.name} from the team?` : "Remove from the team?"}
        description={
          <>
            They lose access to the team at once and keep their account. Their tasks stay, with
            nobody assigned and a note saying whose they were.{" "}
            <Button
              type="button"
              variant="link"
              className="h-auto p-0"
              onClick={() => {
                setHandingOver(removing)
                setRemoving(null)
              }}
            >
              Hand over their tasks first
            </Button>
          </>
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

/** The Members tab inside the dropdown a row of the Teams table opens. */
export function TeamMembersView({ data, onLeave }: { data: TeamDashboardData; onLeave: () => void }) {
  const [inviting, setInviting] = React.useState(false)
  if (inviting) {
    const back = () => setInviting(false)
    return <InviteView back onLeave={back} onClose={back} />
  }
  return (
    <DropdownView
      title="Members"
      flush
      onLeave={onLeave}
      footer={
        <Button type="button" variant="outline" size="sm" onClick={() => setInviting(true)}>
          <PlusIcon className="size-4" />
          Invite people
        </Button>
      }
    >
      <TeamMembersList data={data} />
    </DropdownView>
  )
}
