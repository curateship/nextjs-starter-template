import * as React from "react"
import { Link } from "@tanstack/react-router"
import { format } from "date-fns"
import {
  CalendarClockIcon,
  CalendarIcon,
  CircleDotIcon,
  CreditCardIcon,
  FileIcon,
  FlagIcon,
  FolderOpenIcon,
  GiftIcon,
  HardDriveIcon,
  HistoryIcon,
  HourglassIcon,
  MailCheckIcon,
  PackageIcon,
  ReceiptTextIcon,
  ShieldAlertIcon,
  ShieldIcon,
  SparklesIcon,
  TagIcon,
  Trash2Icon,
} from "lucide-react"

import { aiAllowanceText, subscriptionStatusText } from "@/components/admin-dashboard/account-words"
import { PanelHeading } from "@/components/shared/panel-card"
import {
  PROPERTY_LINK,
  PropertyBoxRow,
  PropertyChip,
  PropertyDate,
  PropertyDayRow,
  PropertyFact,
  PropertyMenuRow,
  PropertyRows,
} from "@/components/shared/property-rows"
import { RecordDetails } from "@/components/shared/record-details"
import { FieldLabel, InfoTip } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { isPendingDeletion, restoreDeadline } from "@/lib/account-deletion"
import { saveAiAllowanceOverride } from "@/lib/api/ai"
import {
  getAdminUserErrorMessage,
  grantAccountPlan,
  updateAccountMemberTags,
  updateAccountRole,
  updateAccountStatus,
  type AccountDetail,
  type AssignablePlan,
} from "@/lib/api/people/admin-users"
import { pausedPlanLabel } from "@/lib/billing/pause-rules"
import {
  BILLING_HISTORY_START,
  describeSubscriptionEvent,
  SUBSCRIPTION_EVENT_LIMIT,
} from "@/lib/billing/subscription-events"
import { formatFileSize } from "@/lib/format/format-bytes"
import { formatDateTime, formatUtcDate } from "@/lib/format/format-time"
import { useEscaped } from "@/lib/hooks/use-escaped"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { MEMBER_TAG_LIMIT, MEMBER_TAG_MAX_LENGTH, normalizeMemberTags } from "@/lib/member-tags"
import { roleLabel, rolesWith } from "@/lib/roles"
import { showErrorToast } from "@/lib/toast/error-toast"

const GREEN = "bg-green-600/10 text-green-700 dark:text-green-400"
const RED = "bg-destructive/10 text-destructive"
const AMBER = "bg-amber-500/15 text-amber-700 dark:text-amber-300"

/**
 * The open person, every line of them once, in one block called Details
 * (Tyler, 30 Dec 2026: "All the fields to be out of the 3 dot dropdown into a
 * main block in the right panel", then "missing a main "Details" parent toggle
 * with icon"). Role, Status, Tags, Granted plan, Granted until and AI
 * allowance change right here, each saving the moment it is picked or left;
 * the rest only says how things stand.
 *
 * The block has three tabs (Tyler, 1 Jan 2027: "Consolidate them into as one
 * blocks with 3 tabs that make sense"). General is the account, with its
 * security reports when there are any. Plan is what they are on and every
 * change to it. Storage is their files. Until that day these were five cards.
 */
export function UserDetails({
  detail,
  plans,
  onChanged,
}: {
  detail: AccountDetail
  plans: AssignablePlan[]
  /** Reads the person and the list again after a change made here. */
  onChanged: () => Promise<void>
}) {
  const { profile, subscription, storage, securityReports } = detail
  const [run, saving] = useAsyncAction(getAdminUserErrorMessage)
  const pendingDeletion = isPendingDeletion(profile)
  const suspended = profile.status === "suspended"
  const granted = subscription.source === "manual"
  const grantedPlan = granted ? plans.find((plan) => plan.slug === subscription.planSlug) : undefined
  const grantedEnds = granted ? subscription.currentPeriodEnd : null

  /** Saves one change, then reads the person and the list again. */
  const save = (work: () => Promise<unknown>) =>
    run(async () => {
      await work()
      await onChanged()
    })

  return (
    <RecordDetails
      storageId="admin-user-profile"
      tabs={[
        {
          key: "general",
          name: "General",
          lines: (
            <PropertyRows>
              <PropertyMenuRow
                icon={<ShieldIcon />}
                label="Role"
                value={roleLabel(profile.role)}
                tip="Admins reach the whole back office. They get an email and an in-app notice about the change."
                busy={saving}
                // A role the app has stopped declaring stays listed while this
                // account still holds it.
                options={rolesWith(profile.role).map((one) => ({ value: one.id, label: one.label }))}
                selected={profile.role}
                onPick={(role) => void save(() => updateAccountRole(profile.id, role))}
              />
              {pendingDeletion ? (
                <PropertyFact
                  icon={<CircleDotIcon />}
                  label="Status"
                  value={<PropertyChip className={AMBER}>Scheduled for deletion</PropertyChip>}
                  tip="Restore the account to change its status."
                />
              ) : (
                <PropertyMenuRow
                  icon={<CircleDotIcon />}
                  label="Status"
                  value={<PropertyChip className={suspended ? RED : GREEN}>{suspended ? "Suspended" : "Active"}</PropertyChip>}
                  tip="Suspending someone signs them out everywhere. They get an email and an in-app notice about the change."
                  busy={saving}
                  options={[
                    { value: "active", label: "Active" },
                    { value: "suspended", label: "Suspended" },
                  ]}
                  selected={suspended ? "suspended" : "active"}
                  onPick={(value) => void save(() => updateAccountStatus(profile.id, value as "active" | "suspended"))}
                />
              )}
              {/* Only while the clock is running. Restore is in the footer. */}
              {pendingDeletion && profile.deletedAt ? (
                <PropertyFact icon={<Trash2Icon />} label="Deletes on" value={<PropertyDate value={restoreDeadline(profile.deletedAt)} />} />
              ) : null}
              <PropertyBoxRow
                icon={<TagIcon />}
                label="Tags"
                value={
                  profile.tags.length ? (
                    // One line: the first, and how many more. The box has them all.
                    <>
                      <PropertyChip className="bg-muted">{profile.tags[0]}</PropertyChip>
                      {profile.tags.length > 1 ? (
                        <span className="shrink-0 text-muted-foreground">+{profile.tags.length - 1}</span>
                      ) : null}
                    </>
                  ) : (
                    "None"
                  )
                }
                tone={profile.tags.length ? "plain" : "empty"}
                busy={saving}
              >
                <MemberTagsBox
                  key={profile.tags.join("\n")}
                  tags={profile.tags}
                  onSave={(tags) => save(() => updateAccountMemberTags(profile.id, tags))}
                />
              </PropertyBoxRow>
              <PropertyFact
                icon={<MailCheckIcon />}
                label="Email verified"
                value={profile.emailVerifiedAt ? <PropertyDate value={profile.emailVerifiedAt} /> : "No"}
                tone={profile.emailVerifiedAt ? "plain" : "missing"}
              />
              <PropertyFact icon={<CalendarIcon />} label="Joined" value={<PropertyDate value={profile.createdAt} />} />
              <PropertyFact icon={<HistoryIcon />} label="Last changed" value={<PropertyDate time value={profile.updatedAt} />} />
              {/* Only for somebody who reported one, so the two lines stay here and get no tab. */}
              {securityReports.count > 0 ? (
                <>
                  <PropertyFact
                    icon={<ShieldAlertIcon />}
                    label="Security reports"
                    value={securityReports.count.toLocaleString()}
                    tip="They marked a password-reset or sign-in email as unwanted. The report stopped only that link and did not lock the account."
                  />
                  <PropertyFact
                    icon={<FlagIcon />}
                    label="Last report"
                    value={securityReports.latestAt ? <PropertyDate time value={securityReports.latestAt} /> : "None"}
                    tone={securityReports.latestAt ? "plain" : "empty"}
                  />
                </>
              ) : null}
            </PropertyRows>
          ),
        },
        {
          key: "plan",
          name: "Plan",
          lines: (
            <>
              <PropertyRows>
                <PropertyFact
                  icon={<PackageIcon />}
                  label="Plan"
                  value={subscription.paused ? pausedPlanLabel(subscription.pausedPlanName) : subscription.planName}
                />
                <PropertyMenuRow
                  icon={<GiftIcon />}
                  label="Granted plan"
                  value={grantedPlan?.name ?? "None"}
                  tone={grantedPlan ? "plain" : "empty"}
                  tip="A granted plan puts them on a paid plan without charging them. Plans paid through Stripe are not affected. Granting or removing one tells them by email and in the app."
                  busy={saving}
                  options={[
                    { value: "none", label: "No granted plan" },
                    ...plans.map((plan) => ({ value: plan.id, label: plan.name })),
                  ]}
                  selected={grantedPlan?.id ?? "none"}
                  onPick={(planId) =>
                    void save(() =>
                      grantAccountPlan(profile.id, planId === "none" ? null : planId, planId === "none" ? null : grantedEnds)
                    )
                  }
                />
                {grantedPlan ? (
                  <PropertyDayRow
                    icon={<CalendarClockIcon />}
                    label="Granted until"
                    value={grantedEnds ? <PropertyDate value={grantedEnds} /> : "No end"}
                    tone={grantedEnds ? "plain" : "empty"}
                    busy={saving}
                    day={grantedEnds ? new Date(grantedEnds) : null}
                    clearLabel="Keep it until removed"
                    onPick={(day) =>
                      void save(() =>
                        grantAccountPlan(
                          profile.id,
                          grantedPlan.id,
                          day ? new Date(`${format(day, "yyyy-MM-dd")}T23:59:59`).toISOString() : null
                        )
                      )
                    }
                  />
                ) : null}
                <PropertyBoxRow
                  icon={<SparklesIcon />}
                  label="AI allowance"
                  value={aiAllowanceText(detail.aiAllowance)}
                  busy={saving}
                >
                  <AiAllowanceBox
                    key={String(detail.aiAllowance.overrideCents)}
                    overrideCents={detail.aiAllowance.overrideCents}
                    onSave={(cents) => save(() => saveAiAllowanceOverride(profile.id, cents))}
                  />
                </PropertyBoxRow>
                <PropertyFact
                  icon={<CreditCardIcon />}
                  label="Paid by"
                  value={granted ? "An admin" : subscription.source === "stripe" ? "Stripe" : "Nobody"}
                  tone={granted || subscription.source === "stripe" ? "plain" : "empty"}
                />
                <PropertyFact
                  icon={<ReceiptTextIcon />}
                  label="Billing status"
                  value={
                    subscription.paused
                      ? "Paused"
                      : subscription.isPaid
                        ? `${subscriptionStatusText(subscription.status)}${subscription.interval ? `, ${subscription.interval}` : ""}`
                        : "None"
                  }
                  tone={subscription.paused || subscription.isPaid ? "plain" : "empty"}
                />
                {/* A granted plan's end is Granted until, above: the same date is
                    never shown twice under two names. */}
                {grantedPlan ? null : (
                  <PropertyFact
                    icon={<CalendarClockIcon />}
                    label={subscription.cancelAtPeriodEnd ? "Ends on" : "Renews on"}
                    value={
                      // A paused plan has no renewal date: Stripe is not going to
                      // charge it, and the date on the row is the period it was
                      // paused in.
                      subscription.paused
                        ? "Paused"
                        : subscription.currentPeriodEnd
                          ? <PropertyDate value={subscription.currentPeriodEnd} />
                          : subscription.isPaid
                            ? "No end date"
                            : "None"
                    }
                    tone={subscription.paused || subscription.currentPeriodEnd || subscription.isPaid ? "plain" : "empty"}
                  />
                )}
                <PropertyFact
                  icon={<HourglassIcon />}
                  label="Trial ends"
                  value={subscription.trialEndsAt ? <PropertyDate value={subscription.trialEndsAt} /> : "None"}
                  tone={subscription.trialEndsAt ? "plain" : "empty"}
                />
              </PropertyRows>
              <BillingHistory events={detail.billingHistory} />
            </>
          ),
        },
        {
          key: "storage",
          name: "Storage",
          lines: (
            <PropertyRows>
              <PropertyFact icon={<FileIcon />} label="Files" value={storage.files.toLocaleString()} />
              <PropertyFact icon={<HardDriveIcon />} label="Space used" value={formatFileSize(storage.bytes)} />
              <Link to="/admin/dashboard" search={{ tab: "media", owner: profile.id }} className={PROPERTY_LINK}>
                <FolderOpenIcon />
                <span className="truncate">{storage.files ? "Open their files" : "Open the library"}</span>
              </Link>
            </PropertyRows>
          ),
        },
      ]}
    />
  )
}

/**
 * Every change to their plan, newest first, under the Plan tab's lines: it is
 * about the same thing, and a block takes three tabs at most. The "i" says
 * when the recording started whether or not there is anything in it, so a
 * member who has paid for two years never looks like one who joined last month.
 */
function BillingHistory({ events }: { events: AccountDetail["billingHistory"] }) {
  return (
    <section className="grid gap-2">
      <div className="flex items-center gap-1">
        <PanelHeading>Billing history</PanelHeading>
        <InfoTip
          about="Billing history"
          tip={`Every change to their plan since ${formatUtcDate(BILLING_HISTORY_START)}. Anything before that was not recorded.`}
        />
      </div>
      {events.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nothing yet.</p>
      ) : (
        <ol className="grid gap-2">
          {events.map((event) => (
            <li key={event.id} className="grid gap-0.5">
              <span className="text-sm">{describeSubscriptionEvent(event)}</span>
              <span className="text-xs text-muted-foreground">{formatDateTime(event.createdAt)}</span>
            </li>
          ))}
        </ol>
      )}
      {events.length === SUBSCRIPTION_EVENT_LIMIT ? (
        <p className="text-sm text-muted-foreground">
          The most recent {SUBSCRIPTION_EVENT_LIMIT} changes. There may be older ones.
        </p>
      ) : null}
    </section>
  )
}

/**
 * Their own monthly AI ceiling in dollars. Saved when the box is left or Enter
 * is pressed; empty follows the plan and 0 blocks AI. A number that is not one
 * is refused before anything is sent.
 */
function AiAllowanceBox({
  overrideCents,
  onSave,
}: {
  overrideCents: number | null
  onSave: (cents: number | null) => Promise<boolean>
}) {
  const escaped = useEscaped()
  const saved = overrideCents != null ? String(overrideCents / 100) : ""
  const [text, setText] = React.useState(saved)
  const commit = () => {
    const trimmed = text.trim()
    if (escaped.current || trimmed === saved) return
    const value = trimmed === "" ? null : Number(trimmed)
    if (value !== null && (!Number.isFinite(value) || value < 0)) {
      showErrorToast("The AI allowance must be a dollar amount, 0 or more.")
      return
    }
    void onSave(value === null ? null : Math.round(value * 100))
  }
  return (
    <div className="grid gap-2">
      <FieldLabel htmlFor="account-ai-dollars" hint="Empty follows the plan. 0 blocks AI for this account entirely.">
        Their own limit ($ a month)
      </FieldLabel>
      <Input
        id="account-ai-dollars"
        type="number"
        min={0}
        step="any"
        inputMode="decimal"
        placeholder="Follows the plan"
        autoFocus
        value={text}
        onChange={(event) => setText(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur()
        }}
      />
    </div>
  )
}

/**
 * Their member tags, comma separated, saved when the box is left or Enter is
 * pressed. Tags are saved in lowercase; too many or too long is refused with
 * the rule.
 */
export function MemberTagsBox({ tags, onSave }: { tags: string[]; onSave: (tags: string[]) => Promise<boolean> }) {
  const escaped = useEscaped()
  const saved = tags.join(", ")
  const [text, setText] = React.useState(saved)
  const [invalid, setInvalid] = React.useState(false)
  const commit = () => {
    if (escaped.current || text === saved) return
    let next: string[]
    try {
      next = normalizeMemberTags(text.split(","))
    } catch (error) {
      setInvalid(true)
      showErrorToast(
        error instanceof Error && error.message === "MEMBER_TAG_LIMIT"
          ? `Use no more than ${MEMBER_TAG_LIMIT} tags.`
          : `Keep each tag to ${MEMBER_TAG_MAX_LENGTH} characters or fewer.`
      )
      return
    }
    void onSave(next)
  }
  return (
    <div className="grid gap-2">
      <FieldLabel
        htmlFor="account-member-tags"
        hint={`Labels that automations can add, remove, and use to choose an audience. Separate them with commas. An account can have ${MEMBER_TAG_LIMIT}, each up to ${MEMBER_TAG_MAX_LENGTH} characters.`}
      >
        Tags
      </FieldLabel>
      <Input
        id="account-member-tags"
        value={text}
        aria-invalid={invalid}
        placeholder="beta, at-risk"
        autoFocus
        onChange={(event) => {
          setText(event.target.value)
          setInvalid(false)
        }}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur()
        }}
      />
    </div>
  )
}
