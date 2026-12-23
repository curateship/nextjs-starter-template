import * as React from "react"
import { useRouter } from "@tanstack/react-router"
import { PlusIcon, RefreshCwIcon, Trash2Icon } from "lucide-react"

import { HandOverDialog } from "@/components/project/hand-over-dialog"
import { InviteDialog, SentInviteCard } from "@/components/project/invite-dialog"
import { MemberDialog } from "@/components/project/member-dialog"
import { PersonAvatar } from "@/components/project/task-bits"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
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
 * Everyone on the team, in Team settings' Members tab (the Team dashboard's
 * ⋮), which only the site admin opens. It replaced the Members page on
 * 23 Dec 2026 (Tyler: "add a Members row to the ⋮ menu and remove that members
 * dashboard"): that page was reached only from Manage on the Members block,
 * and a team whose page had no Members block had no way to it. Drawn as
 * Project settings' Members tab is (`ProjectMembersList`): plain rows, a
 * button for each thing done to a person, and Invite people under the list.
 * A name opens the person's page, which hands all their tasks on.
 */
export function TeamMembersList({ data }: { data: TeamDashboardData }) {
  const teamId = useTeamId()
  const router = useRouter()
  const [run, busy] = useAsyncAction(getProjectErrorMessage)
  const [inviting, setInviting] = React.useState(false)
  const [viewing, setViewing] = React.useState<TeamMemberRow | null>(null)
  const [removing, setRemoving] = React.useState<TeamMemberRow | null>(null)
  const [handingOver, setHandingOver] = React.useState<TeamMemberRow | null>(null)
  const [resent, setResent] = React.useState<{ sent: SentInvite; email: string } | null>(null)
  // A window that shuts hands the keyboard back to whatever held it when the
  // window was first drawn (`ui/dialog.tsx`). Drawn with the tab, that was the
  // General tab, and a tab that gets the keyboard is picked: shutting a
  // person's window flipped the menu to General (measured 23 Dec 2026). So
  // the list takes the keyboard before anything opens, and the windows are
  // drawn only once it has, which sends the keyboard back to the list.
  const listRef = React.useRef<HTMLDivElement>(null)
  const [windows, setWindows] = React.useState(false)
  const hold = () => listRef.current?.focus()

  async function resend(member: TeamMemberRow) {
    hold()
    let sent: SentInvite | null = null
    const ok = await run(async () => {
      sent = await resendTeamInvite(member.userId, teamId)
    })
    if (ok && sent) setResent({ sent, email: member.email })
  }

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
    <div
      ref={listRef}
      tabIndex={-1}
      className="grid gap-4 outline-none"
      onFocus={(event) => {
        if (event.target === event.currentTarget) setWindows(true)
      }}
    >
      {data.members.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nobody on the team yet.</p>
      ) : (
        <ul className="-mx-2 grid">
          {data.members.map((member) => (
            <li key={member.userId} className="flex items-center gap-1 rounded-md pr-2 hover:bg-accent">
              <button
                type="button"
                className={cn("flex min-w-0 flex-1 items-center gap-3 rounded-md px-2 py-1.5 text-left", focusRingInset)}
                onClick={() => {
                  hold()
                  setViewing(member)
                }}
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
              </button>
              {member.invited ? (
                // The tooltip says it before the click: a fresh email stops the old link.
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Send ${member.name} a fresh link to set their password. The old link stops working.`}
                      disabled={busy}
                      onClick={() => void resend(member)}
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
                    onClick={() => {
                      hold()
                      setRemoving(member)
                    }}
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
      {/* Under the list, as Project settings' Members tab has its Invite. */}
      <div>
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            hold()
            setInviting(true)
          }}
        >
          <PlusIcon className="size-4" />
          Invite people
        </Button>
      </div>
      {windows ? (
        <>
          <InviteDialog open={inviting} onClose={() => setInviting(false)} />
          <MemberDialog
            member={viewing}
            myRole={data.myRole}
            myUserId={data.myUserId}
            onClose={() => setViewing(null)}
            onHandOver={setHandingOver}
          />
          <HandOverDialog from={handingOver} members={data.members} onClose={() => setHandingOver(null)} />
          <InviteResentDialog resent={resent} onClose={() => setResent(null)} />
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
        </>
      ) : null}
    </div>
  )
}

/**
 * After Resend: whether the fresh "Set your password" email went. Here and on
 * the Team dashboard's Members block, which resends the same way.
 */
export function InviteResentDialog({
  resent,
  onClose,
}: {
  resent: { sent: SentInvite; email: string } | null
  onClose: () => void
}) {
  return (
    <Dialog open={Boolean(resent)} onOpenChange={(open) => (open ? null : onClose())}>
      <DialogContent variant="admin" className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Invite sent again</DialogTitle>
          <DialogDescription>The old link no longer works.</DialogDescription>
        </DialogHeader>
        <DialogBody>{resent ? <SentInviteCard sent={resent.sent} email={resent.email} /> : null}</DialogBody>
        <DialogFooter>
          <Button type="button" onClick={onClose}>
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
