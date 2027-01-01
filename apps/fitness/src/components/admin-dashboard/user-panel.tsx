import { SquareMousePointerIcon, UserIcon } from "lucide-react"

import type { AccountDone } from "@/components/admin-dashboard/account-actions"
import { STANDING_DOT } from "@/components/admin-dashboard/account-words"
import { UserDetails } from "@/components/admin-dashboard/user-details"
import { UserFooter } from "@/components/admin-dashboard/user-footer"
import { EmptyRecord, RecordFrame } from "@/components/crm/record-frame"
import { isPendingDeletion } from "@/lib/account-deletion"
import { getAdminUserErrorMessage, loadAdminAccountDetail } from "@/lib/api/people/admin-users"
import { initialsFor } from "@/lib/crm/inbox-time"
import { useLoad } from "@/lib/hooks/use-load"

/**
 * The Users tab's right panel: the person open (Tyler, 8 Nov 2026: "For users
 * dashboard, clicking the user should open its user data on the right
 * panel"). It replaced the account window, in the CRM's one record frame:
 *
 * - **Header:** their initials, name and email.
 * - **Body:** one card, Details, holding every line of the account; the ones
 *   that can be changed are changed right there (`UserDetails`).
 * - **Footer:** what can be done to them, the ⋮ last (`UserFooter`).
 *
 * It reads its own person by id, so a link can open somebody who is not on the
 * page the list shows, and reads them again each time `refreshes` goes up.
 */
export function UserPanel({
  userId,
  refreshes,
  currentUserId,
  onChanged,
  onDone,
}: {
  userId: string | undefined
  refreshes: number
  currentUserId: string
  onChanged: () => Promise<void>
  onDone: (done: AccountDone) => Promise<void>
}) {
  if (!userId) {
    return (
      <EmptyRecord
        hideLabel="Hide the person"
        title="Person"
        icon={<SquareMousePointerIcon aria-hidden />}
        line="Click a person to see them here."
      />
    )
  }
  return (
    <OpenUser userId={userId} refreshes={refreshes} currentUserId={currentUserId} onChanged={onChanged} onDone={onDone} />
  )
}

function OpenUser({
  userId,
  refreshes,
  currentUserId,
  onChanged,
  onDone,
}: {
  userId: string
  refreshes: number
  currentUserId: string
  onChanged: () => Promise<void>
  onDone: (done: AccountDone) => Promise<void>
}) {
  const load = useLoad(() => loadAdminAccountDetail(userId), getAdminUserErrorMessage, { keys: [userId, refreshes] })
  // A failed read shows only the failure, never the person from before it.
  const loaded = load.error ? null : load.data

  if (!loaded) {
    return load.error ? (
      <EmptyRecord hideLabel="Hide the person" title="Person" icon={<UserIcon aria-hidden />} line={load.error} />
    ) : (
      // Nothing while they are read, never a loading circle.
      <EmptyRecord hideLabel="Hide the person" title="Person" icon={null} line="" loading />
    )
  }

  const { detail, plans } = loaded
  const { profile } = detail
  // The same words as the Status line of Details.
  const status = isPendingDeletion(profile)
    ? { label: "Scheduled for deletion", dot: STANDING_DOT.leaving }
    : profile.status === "suspended"
      ? { label: "Suspended", dot: STANDING_DOT.stopped }
      : { label: "Active", dot: STANDING_DOT.active }
  return (
    <RecordFrame
      hideLabel="Hide the person"
      avatar={initialsFor(profile.name, profile.email)}
      title={profile.name || profile.email}
      line={profile.name ? profile.email : null}
      status={status}
      body={<UserDetails detail={detail} plans={plans} onChanged={onChanged} />}
      footer={<UserFooter detail={detail} currentUserId={currentUserId} onDone={onDone} />}
    />
  )
}
