import { createFileRoute, getRouteApi } from "@tanstack/react-router"

import { MemberProfile } from "@/components/my-dashboard/member-profile"
import { routeErrorComponent } from "@/components/shell/route-error"
import { confirmCheckoutSession, getBillingErrorMessage } from "@/lib/api/billing/billing"
import { titleHere } from "@/lib/api/directory/page-title"
import { loadMyProfileChoices } from "@/lib/api/my-dashboard/member"

export const Route = createFileRoute("/my/_member/profile")({
  /** `session_id` is Stripe's, on the way back from paying for a plan. */
  validateSearch: (search: Record<string, unknown>): { session_id?: string } =>
    typeof search.session_id === "string" ? { session_id: search.session_id } : {},
  loaderDeps: ({ search }) => ({ sessionId: search.session_id }),
  // Asked first, so the plan is right even when Stripe's own message is late.
  // A failed ask is no error page: Profile keeps asking for the plan.
  loader: async ({ deps }) => {
    if (deps.sessionId) await confirmCheckoutSession(deps.sessionId).catch(() => null)
    return loadMyProfileChoices()
  },
  head: async ({ matches }) => ({ meta: [await titleHere("Profile", matches)] }),
  component: ProfileRoute,
  errorComponent: routeErrorComponent(getBillingErrorMessage),
})

const my = getRouteApi("/my")

function ProfileRoute() {
  const { user, plan, passkeys } = my.useLoaderData()
  const { account, session_id } = Route.useSearch()
  return (
    <MemberProfile
      user={user}
      plan={plan}
      passkeys={passkeys}
      part={account}
      choices={Route.useLoaderData()}
      paid={session_id ? (plan.isPaid ? "confirmed" : "waiting") : null}
    />
  )
}
