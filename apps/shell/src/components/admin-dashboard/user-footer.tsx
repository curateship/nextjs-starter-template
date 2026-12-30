import { BanIcon, EyeIcon, PauseIcon, PlayIcon, RotateCcwIcon, Trash2Icon } from "lucide-react"

import { AccountQuestion, type AccountAsk, type AccountDone } from "@/components/admin-dashboard/account-actions"
import { targetOfDetail, viewAsRefusal } from "@/components/admin-dashboard/account-words"
import { RecordFooter, type RecordAction } from "@/components/shared/record-footer"
import { isPendingDeletion } from "@/lib/account-deletion"
import { getAdminUserErrorMessage, setAccountPlanPaused, type AccountDetail } from "@/lib/api/people/admin-users"
import { pauseRefusalCode } from "@/lib/billing/pause-rules"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { DEFAULT_USER_FOOTER_BUTTONS } from "@/lib/layout/styling-values"

/** What can be done to the open person, in the footer every record has (`RecordFooter`). */
export function UserFooter({
  detail,
  currentUserId,
  onDone,
}: {
  detail: AccountDetail
  currentUserId: string
  /** Reads the person and the list again after something was done from here. */
  onDone: (done: AccountDone) => Promise<void>
}) {
  const { subscription } = detail
  const account = targetOfDetail(detail)
  const pending = isPendingDeletion(account)
  const [runStart, starting] = useAsyncAction(getAdminUserErrorMessage)
  const asks = (ask: AccountAsk): RecordAction["view"] =>
    function AskFirst(dropdown) {
      return <AccountQuestion ask={ask} onDone={onDone} {...dropdown} />
    }

  const refusal = pauseRefusalCode(subscription)
  const actions: RecordAction[] = [
    pending
      ? { tick: "restore", label: "Restore account", short: "Restore", icon: RotateCcwIcon, view: asks({ kind: "restore", account }) }
      : { tick: "view", label: "View as member", short: "View", icon: EyeIcon, view: asks({ kind: "viewAs", account }), refusal: viewAsRefusal(account) },
  ]
  if (account.paying) {
    actions.push(
      subscription.paused
        ? {
            tick: "pause",
            label: "Start plan again",
            icon: PlayIcon,
            busy: starting,
            act: () =>
              void runStart(async () => {
                await setAccountPlanPaused(account.id, false)
                await onDone({ accountId: account.id, goneForGood: false })
              }),
          }
        : {
            tick: "pause",
            label: "Pause plan",
            short: "Pause",
            icon: PauseIcon,
            view: asks({ kind: "pause", account, planName: subscription.planName }),
            refusal: refusal ? getAdminUserErrorMessage(refusal) : null,
          },
      {
        tick: "cancel",
        label: "Cancel plan",
        icon: BanIcon,
        view: asks({
          kind: "cancelPlan",
          account,
          plan: {
            id: account.id,
            name: account.name,
            // A paused plan reads as the free plan everywhere else, and a
            // question offering to cancel "Free" would be wrong.
            planName: subscription.pausedPlanName ?? subscription.planName,
            subscriptionSource: subscription.source,
            currentPeriodEnd: subscription.currentPeriodEnd,
            cancelAtPeriodEnd: subscription.cancelAtPeriodEnd,
          },
        }),
      }
    )
  }
  // Your own account has no Delete anywhere.
  if (account.id !== currentUserId) {
    actions.push({
      tick: "delete",
      label: pending ? "Delete for good" : "Delete account",
      short: "Delete",
      icon: Trash2Icon,
      destructive: true,
      view: asks({ kind: "delete", account }),
    })
  }

  return (
    <RecordFooter kind="user" defaults={DEFAULT_USER_FOOTER_BUTTONS} label="More for this person" actions={actions} />
  )
}
