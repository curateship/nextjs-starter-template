import * as React from "react"
import { useRouter } from "@tanstack/react-router"
import { PlusIcon } from "lucide-react"

import { InviteView } from "@/components/project/invite"
import { LEFT_MENU_WIDTH } from "@/components/project/project-menu"
import { TeamMembersList } from "@/components/project/team-members"
import { TeamSettingsList } from "@/components/project/team-settings"
import { MenuViewFooterButton } from "@/components/shared/notes/menu-views"
import { LockRow } from "@/components/shared/notes/page-rows"
import { TabbedMenu } from "@/components/shared/notes/tabbed-menu"
import { saveTeamPageLock, type TeamDashboard } from "@/lib/api/project/teams"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { getProjectErrorMessage } from "@/lib/project/errors"
import { useTeamId } from "@/lib/project/team-scope"

/**
 * Team settings, the ⋮ at the right of the Team dashboard's left panel
 * header, the site admin's alone (Tyler, 7 Nov 2026: "the teams settings is
 * not following the skill"). Settings is the team's rows with Lock blocks as
 * its footer. Members is everyone on the team, with Invite people as its
 * footer, so a long list never pushes it out of view.
 *
 * `atMembers` is the address asking for Members (`?settings=members`): the
 * menu shows open at that tab until it is closed, which calls `onMembersClosed`
 * to take the word off the address.
 */
export function TeamMenu({
  data,
  atMembers = false,
  onMembersClosed,
}: {
  data: TeamDashboard
  atMembers?: boolean
  onMembersClosed?: () => void
}) {
  // What the ⋮ itself did: opened or shut, and the tab picked. The address only adds to it.
  const [own, setOwn] = React.useState<{ open: boolean; tab: string | undefined }>({ open: false, tab: undefined })
  return (
    <TabbedMenu
      flat
      label="Team settings"
      align="start"
      width={LEFT_MENU_WIDTH}
      open={own.open || atMembers}
      onOpenChange={(open) => {
        setOwn((was) => ({ open, tab: open ? was.tab : undefined }))
        if (!open && atMembers) onMembersClosed?.()
      }}
      tab={own.tab ?? (atMembers ? "members" : undefined)}
      onTabChange={(tab) => setOwn((was) => ({ ...was, tab }))}
      tabs={[
        {
          value: "settings",
          label: "Settings",
          content: <TeamSettingsList data={data} />,
          footer: <PageLockButton locked={data.pageLocked} />,
        },
        {
          value: "members",
          label: "Members",
          content: <TeamMembersList data={data} />,
          footer: (
            <MenuViewFooterButton
              id="invite"
              icon={<PlusIcon />}
              view={(leave) => <InviteView back onLeave={leave} onClose={leave} />}
            >
              Invite people
            </MenuViewFooterButton>
          ),
        },
      ]}
    />
  )
}

/**
 * Locks the team's page so it reads only, blocks and all, even for the site
 * admin, or unlocks it (Tyler, 7 Nov 2026: "the lock blocks button is
 * missing"). The same row, words and icons as My settings' on My dashboard.
 */
function PageLockButton({ locked }: { locked: boolean }) {
  const teamId = useTeamId()
  const router = useRouter()
  const [run, busy] = useAsyncAction(getProjectErrorMessage)
  async function toggle() {
    const ok = await run(
      () => saveTeamPageLock(!locked, teamId)
    )
    if (ok) await router.invalidate()
  }
  return <LockRow locked={locked} busy={busy} onLock={() => void toggle()} />
}
