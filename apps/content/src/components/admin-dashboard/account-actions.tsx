import * as React from "react"

import { describeAccountDeletion, type AccountTarget } from "@/components/admin-dashboard/account-words"
import { CancelPlanQuestion, type CancelableAccount } from "@/components/admin/cancel-plan-question"
import { QuestionView } from "@/components/shared/dropdown-view"
import { isPendingDeletion } from "@/lib/account-deletion"
import {
  deleteAccountAsAdmin,
  getAdminUserErrorMessage,
  restoreAccountsAsAdmin,
  setAccountPlanPaused,
} from "@/lib/api/people/admin-users"
import { getViewAsErrorMessage, startViewingAsMember } from "@/lib/api/people/view-as"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { showErrorToast } from "@/lib/toast/error-toast"

/** Something about to be done to one account, waiting on its question. */
export type AccountAsk =
  | { kind: "delete" | "restore" | "viewAs"; account: AccountTarget }
  | { kind: "pause"; account: AccountTarget; planName: string }
  | { kind: "cancelPlan"; account: AccountTarget; plan: CancelableAccount }

/** What was done: `goneForGood` when a delete removed the account rather than scheduling it. */
export type AccountDone = { accountId: string; goneForGood: boolean }

/**
 * The question asked before something is done to one account, as one view of a
 * dropdown. A row's bin, its right-click menu, a button in the person's footer
 * and the footer's ⋮ all show this, so each question reads the same wherever
 * it was asked from. It does the work itself: the dropdown closes, and only
 * then does `onDone` read the list again, because the row it hangs from may
 * be gone.
 */
export function AccountQuestion({
  ask,
  back,
  onLeave,
  onClose,
  onDone,
}: {
  ask: AccountAsk
  /** Asked from a list in the same dropdown, which the back arrow returns to. */
  back: boolean
  onLeave: () => void
  onClose: () => void
  onDone: (done: AccountDone) => Promise<void>
}) {
  const [run, busy] = useAsyncAction(getAdminUserErrorMessage)
  const [startingViewAs, setStartingViewAs] = React.useState(false)
  const { account } = ask
  const kept = { accountId: account.id, goneForGood: false }

  const act = (work: () => Promise<AccountDone>) =>
    void run(async () => {
      const done = await work()
      onClose()
      await onDone(done)
    })

  const viewAs = async () => {
    setStartingViewAs(true)
    try {
      await startViewingAsMember(account.id)
      // A full load, not a router refresh: every loader on this page was
      // fetched as an admin and none of it is theirs to see now.
      window.location.href = "/home"
    } catch (error) {
      setStartingViewAs(false)
      showErrorToast(getViewAsErrorMessage(error))
    }
  }

  switch (ask.kind) {
    case "delete":
      return (
        <QuestionView
          back={back}
          onLeave={onLeave}
          title={isPendingDeletion(account) ? "Delete this account for good?" : "Delete this account?"}
          description={describeAccountDeletion(account)}
          confirmLabel="Delete account"
          busy={busy}
          onConfirm={() =>
            act(async () => {
              const result = await deleteAccountAsAdmin(account.id)
              return { accountId: account.id, goneForGood: result.deleted > 0 }
            })
          }
        />
      )
    case "restore":
      return (
        <QuestionView
          back={back}
          onLeave={onLeave}
          title="Restore this account?"
          description={`${account.name} (${account.email}) becomes active again and can sign in. Nothing was deleted, so everything they own comes back with them. They will be told by email and in the app.`}
          confirmLabel="Restore account"
          destructive={false}
          busy={busy}
          onConfirm={() =>
            act(async () => {
              await restoreAccountsAsAdmin([account.id])
              return kept
            })
          }
        />
      )
    case "viewAs":
      return (
        <QuestionView
          back={back}
          onLeave={onLeave}
          title="View the app as this member?"
          description={`You will see exactly what ${account.name} sees, and anything you do will be done as them. You lose your admin pages until you stop. Starting and stopping are both recorded in the activity log.`}
          confirmLabel="View as member"
          destructive={false}
          busy={startingViewAs}
          onConfirm={() => void viewAs()}
        />
      )
    case "pause":
      return (
        <QuestionView
          back={back}
          onLeave={onLeave}
          title="Pause their plan?"
          description={`${account.name} stops being billed now and goes back to the free plan, so anything ${ask.planName} unlocks stops working for them. The time they have already paid for is not refunded. Refund that separately in Stripe if you mean to. Starting it again puts them straight back on it and starts the billing again.`}
          confirmLabel="Pause their plan"
          // Reversible, so not drawn as a one-way door, but it takes their
          // paid features away, so it still asks first.
          destructive={false}
          busy={busy}
          onConfirm={() =>
            act(async () => {
              await setAccountPlanPaused(account.id, true)
              return kept
            })
          }
        />
      )
    case "cancelPlan":
      return (
        <CancelPlanQuestion
          account={ask.plan}
          back={back}
          onLeave={onLeave}
          onClose={onClose}
          onDone={() => onDone(kept)}
        />
      )
  }
}
