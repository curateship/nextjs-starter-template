import * as React from "react"

import { PersonView } from "@/components/project/person-record"
import { ViewDropdown } from "@/components/shared/clicked-dropdown"
import { loadTeamMemberRow } from "@/lib/api/project/team-running"
import type { TeamMemberRow } from "@/lib/api/project/teams"
import { getProjectErrorMessage } from "@/lib/project/errors"
import { OpenPersonContext } from "@/lib/project/person-pages"
import type { TeamRole } from "@/lib/project/rules"
import { showErrorToast } from "@/lib/toast/error-toast"
import { useTeamId } from "@/lib/project/team-scope"

type Shown = { member: TeamMemberRow; myRole: TeamRole; myUserId: string }

/**
 * Lets a name inside it, such as a chat message's author, open that
 * teammate in a dropdown (`person-record.tsx`), since the page may have no right
 * panel for one. Someone who has left the team can't
 * be opened, and says so.
 */
export function PersonPages({ children }: { children: React.ReactNode }) {
  const teamId = useTeamId()
  const [shown, setShown] = React.useState<Shown | null>(null)

  const openPerson = React.useCallback((userId: string) => {
    loadTeamMemberRow(userId, teamId).then(
      setShown,
      (error: unknown) => showErrorToast(getProjectErrorMessage(error))
    )
  }, [teamId])

  return (
    <OpenPersonContext.Provider value={openPerson}>
      {children}
      {shown ? (
        <ViewDropdown
          key={shown.member.userId}
          label={shown.member.name}
          onClose={() => setShown(null)}
          view={(view) => <PersonView {...shown} {...view} />}
        />
      ) : null}
    </OpenPersonContext.Provider>
  )
}
