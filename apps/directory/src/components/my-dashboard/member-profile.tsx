import * as React from "react"
import { useNavigate, useRouter } from "@tanstack/react-router"
import { Loader2Icon, SaveIcon } from "lucide-react"

import { AccountBillingPage } from "@/components/account/account-billing-page"
import { AccountProfilePage } from "@/components/account/account-profile-page"
import { AccountSecurityPage, type AccountPasswordDraft } from "@/components/account/account-security-page"
import { MemberEmailsCard, NameOnListsCard } from "@/components/my-dashboard/member-emails-card"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import type { AuthUser } from "@/lib/api/auth/auth"
import { getBillingErrorMessage, loadBillingPage, type PlanSummary } from "@/lib/api/billing/billing"
import type { MyProfileChoices } from "@/lib/api/my-dashboard/member"
import { pageGutter } from "@/lib/layout/shell-gutter"
import type { ProfilePart } from "@/lib/my-dashboard/entries"
import { roleMay } from "@/lib/roles"

const PROFILE_FORM = "my-profile-form"
const NO_PASSWORD: AccountPasswordDraft = { currentPassword: "", newPassword: "", confirmPassword: "" }

/**
 * Profile: what the admin frame's account window holds, as one page. The three
 * parts are the shell's own, and a link with `?account=` opens at one of them.
 */
export function MemberProfile({
  user,
  plan,
  passkeys,
  part,
  paid,
  choices,
}: {
  user: AuthUser
  plan: PlanSummary
  passkeys: boolean
  /** The part a link asked for. */
  part: ProfilePart | undefined
  /** Where a payment that just came back from Stripe stands. Null with none. */
  paid: "confirmed" | "waiting" | null
  /** Their emails and their public lists. Null for an account with no site. */
  choices: MyProfileChoices | null
}) {
  const router = useRouter()
  const navigate = useNavigate()
  const [status, setStatus] = React.useState({ saving: false, saved: false, dirty: false })
  const [password, setPassword] = React.useState(NO_PASSWORD)
  const mayBill = roleMay(user.role, "billing")
  const parts = React.useRef<Partial<Record<ProfilePart, HTMLElement | null>>>({})

  React.useEffect(() => {
    if (part) parts.current[part]?.scrollIntoView({ block: "start" })
  }, [part])

  const gutter = { gap: pageGutter }
  return (
    <>
      <section
        ref={(node) => void (parts.current.profile = node)}
        aria-label="Your details"
        className="flex scroll-mt-20 flex-col"
        style={gutter}
      >
        <AccountProfilePage
          key={`${user.name}|${user.avatarUrl}`}
          user={user}
          planName={plan.planName}
          isPaid={plan.isPaid}
          formId={PROFILE_FORM}
          onSaved={() => void router.invalidate()}
          onManageBilling={() => {
            void navigate({ to: "/my/profile", search: { account: "billing" }, replace: true })
            parts.current.billing?.scrollIntoView({ block: "start" })
          }}
          onStatusChange={setStatus}
        />
        {/* The shell's form has no button of its own. This one is here only while there is something to save. */}
        {status.dirty || status.saving ? (
          <div>
            <Button type="submit" form={PROFILE_FORM} disabled={status.saving}>
              {status.saving ? <Loader2Icon className="animate-spin" /> : <SaveIcon />}
              Save changes
            </Button>
          </div>
        ) : null}
      </section>
      {mayBill ? (
        <section
          ref={(node) => void (parts.current.billing = node)}
          aria-label="Plan and billing"
          className="flex scroll-mt-20 flex-col"
          style={gutter}
        >
          {paid ? <PaymentLine paid={paid} planName={plan.planName} /> : null}
          <Billing key={paid} showAiUsage={roleMay(user.role, "aiUsage")} />
        </section>
      ) : null}
      {choices ? (
        <>
          <MemberEmailsCard choices={choices} />
          <NameOnListsCard on={choices.nameOnLists} profileUrl={`/profile/${user.id}`} />
        </>
      ) : null}
      <section ref={(node) => void (parts.current.security = node)} aria-label="Sign in and security" className="scroll-mt-20">
        <AccountSecurityPage
          user={user}
          isPaid={plan.isPaid}
          passkeys={passkeys}
          passwordDraft={password}
          onPasswordDraftChange={setPassword}
          onPasswordStatusChange={ignoreStatus}
        />
      </section>
    </>
  )
}

/** The shell's window holds itself open on this. A page has nothing to hold, and its effect needs one that never changes. */
const ignoreStatus = () => {}

const ASK_EVERY_MS = 1_500
const ASK_TIMES = 8

/** Back from Stripe. Its answer can come a moment later, so the page asks again a few times before it says so. */
function PaymentLine({ paid, planName }: { paid: "confirmed" | "waiting"; planName: string }) {
  const router = useRouter()
  const [asked, setAsked] = React.useState(0)
  React.useEffect(() => {
    if (paid === "confirmed" || asked >= ASK_TIMES) return
    const timer = setTimeout(() => void router.invalidate().finally(() => setAsked(asked + 1)), ASK_EVERY_MS)
    return () => clearTimeout(timer)
  }, [asked, paid, router])

  return (
    <p role="status" className="text-sm font-medium">
      {paid === "confirmed"
        ? `You are on ${planName}. Your receipt is in your inbox.`
        : asked < ASK_TIMES
          ? "Stripe is confirming the payment. This usually takes a few seconds."
          : "Stripe has your payment, and the confirmation has not reached us yet. It shows here as soon as it does."}
    </p>
  )
}

/** Read after the page is drawn: part of it is asked from Stripe, which the rest of Profile should not wait for. */
function Billing({ showAiUsage }: { showAiUsage: boolean }) {
  const [data, setData] = React.useState<Awaited<ReturnType<typeof loadBillingPage>> | null>(null)
  const [error, setError] = React.useState("")
  const [reads, setReads] = React.useState(0)
  const readAgain = () => {
    setError("")
    setReads((count) => count + 1)
  }

  React.useEffect(() => {
    let here = true
    loadBillingPage()
      .then((page) => here && setData(page))
      .catch((reason) => here && setError(getBillingErrorMessage(reason)))
    return () => {
      here = false
    }
  }, [reads])

  if (data) {
    return (
      <AccountBillingPage
        overview={data.overview}
        invoices={data.invoices}
        cardWarning={data.cardWarning}
        billingHistory={data.billingHistory}
        usage={data.usage}
        showAiUsage={showAiUsage}
        onChanged={readAgain}
      />
    )
  }
  return <Card size="sm">{error ? <ErrorRow message={error} onRetry={readAgain} /> : <LoadingRow label="Loading your plan" />}</Card>
}
