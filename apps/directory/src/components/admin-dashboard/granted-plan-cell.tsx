import * as React from "react"

import { planCellLabel } from "@/components/admin-dashboard/account-words"
import { Chip } from "@/components/crm/crm-table"
import { ChoiceCell } from "@/components/shared/table-cells"
import {
  getAdminUserErrorMessage,
  grantAccountPlan,
  loadAdminAccountDetail,
  type AccountRow,
} from "@/lib/api/people/admin-users"

type Loaded = Awaited<ReturnType<typeof loadAdminAccountDetail>>

/**
 * The Plan column of the Users table: the plan somebody is on, and a click
 * grants or takes away one, as Granted plan in Details does. The plans, and
 * whether theirs was granted, are read when it opens, so the list doesn't
 * carry them for every row.
 */
export function GrantedPlanCell({
  account,
  save,
}: {
  account: AccountRow
  /** Saves, reads the list again and says what went wrong. */
  save: (work: () => Promise<unknown>) => Promise<unknown>
}) {
  const [loaded, setLoaded] = React.useState<Loaded | null>(null)
  const [problem, setProblem] = React.useState<string | null>(null)
  const read = () => {
    setLoaded(null)
    setProblem(null)
    loadAdminAccountDetail(account.id).then(setLoaded, (error) => setProblem(getAdminUserErrorMessage(error)))
  }
  const subscription = loaded?.detail.subscription
  const granted = subscription?.source === "manual"
  const grantedId = (granted && loaded?.plans.find((plan) => plan.slug === subscription.planSlug)?.id) || "none"
  return (
    <ChoiceCell
      label={`Plan of ${account.name}: ${planCellLabel(account)}`}
      value={grantedId}
      options={
        loaded
          ? [
              { value: "none", label: "No granted plan" },
              ...loaded.plans.map((plan) => ({ value: plan.id, label: plan.name })),
            ]
          : []
      }
      empty={problem ?? "Reading the plans."}
      onOpen={read}
      onPick={(planId) =>
        save(() =>
          planId === "none"
            ? grantAccountPlan(account.id, null, null)
            : // A swap keeps the day the old one was granted until.
              grantAccountPlan(account.id, planId, granted ? subscription.currentPeriodEnd : null)
        )
      }
    >
      {(planId) => (
        // Until the save answers, the plan picked. Taking a granted one away
        // leaves them on whatever they pay for, which only the server knows.
        <Chip muted>
          {(planId !== grantedId && loaded?.plans.find((plan) => plan.id === planId)?.name) || planCellLabel(account)}
        </Chip>
      )}
    </ChoiceCell>
  )
}
