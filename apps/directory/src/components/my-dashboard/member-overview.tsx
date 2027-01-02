import * as React from "react"
import { Link, useNavigate } from "@tanstack/react-router"
import {
  BellIcon,
  BookmarkIcon,
  BriefcaseBusinessIcon,
  CalendarCheckIcon,
  CalendarIcon,
  CreditCardIcon,
  HouseIcon,
  LockIcon,
  MessageSquarePlusIcon,
  SendIcon,
  SparklesIcon,
  StoreIcon,
  TicketPercentIcon,
  type LucideIcon,
} from "lucide-react"

import { RecentlyViewedListings } from "@/components/directory/public/recently-viewed-listings"
import { ComingUpCard } from "@/components/my-dashboard/coming-up-card"
import { MemberRow, MemberRowLine } from "@/components/my-dashboard/member-card"
import { codeDayText } from "@/components/my-dashboard/member-codes"
import { SentBadge } from "@/components/my-dashboard/member-sent-in"
import { useMyFeedback } from "@/components/my-dashboard/my-dashboard-layout"
import { MemberNeedsYou } from "@/components/my-dashboard/needs-you-card"
import { CardTop, EmptyRow, FeedCard } from "@/components/shared/feed-card"
import { NotificationRow } from "@/components/shared/notification-row"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import type { SavedCollection } from "@/lib/api/directory/saves"
import type { MyApplication } from "@/lib/api/jobs/public"
import type { MyClaim, MyOverview } from "@/lib/api/my-dashboard/member"
import type { MyBusiness } from "@/lib/api/my-dashboard/my-dashboard"
import { markNotificationRead, type NotificationItem } from "@/lib/api/notification"
import type { MemberHome, MemberHomeFeedback, MemberHomePlan } from "@/lib/api/people/member-home"
import { pausedPlanLabel } from "@/lib/billing/pause-rules"
import { planSummary } from "@/lib/billing/plan-summary"
import { eventRowText } from "@/lib/events/event-time"
import { feedbackStatusClassNames, feedbackStatusLabels } from "@/lib/feedback/feedback-status"
import { formatDate } from "@/lib/format/format-time"
import { useAppNotificationDetails } from "@/lib/hooks/use-app-notification-details"
import { plural } from "@/lib/format/plural"
import { focusRingInset } from "@/lib/layout/focus-ring"
import { pageGutter } from "@/lib/layout/shell-gutter"
import type { MEMBER_ENTRY_PATHS, MemberEntry } from "@/lib/my-dashboard/entries"
import { notificationAction } from "@/lib/notification-action"
import { shownHeadline } from "@/lib/promotions/deal-headline"
import type { MyEnquiry } from "@/lib/real-estate/enquiry-fields"
import { cn } from "@/lib/utils"

/** How many of each page's records its card on Overview names. */
const SHOWN = 4

/**
 * The member dashboard's first page (task directory/52, Ask A): one card for
 * each other page, then their plan, notices and feedback.
 */
export function MemberOverview({
  home,
  saved,
  enquiries,
  applications,
  business,
  mine,
  entries,
  directoryOn,
  email,
}: {
  home: MemberHome
  saved: SavedCollection[]
  /** Null where the site has no such page, and its card is left off with the entry. */
  enquiries: MyEnquiry[] | null
  applications: MyApplication[] | null
  business: MyBusiness | null
  mine: MyOverview
  /** The left list's entries. A card for a page the site has nothing for is left off with it. */
  entries: MemberEntry[]
  directoryOn: boolean
  email: string
}) {
  const gutter = { gap: pageGutter }
  const firstDay =
    !business &&
    !mine.codes.length &&
    !mine.signUps.length &&
    !mine.sentIn.length &&
    !mine.claims.length &&
    !mine.follows &&
    !enquiries?.length &&
    !applications?.length &&
    saved.every((list) => !savedRows(list).length)
  return (
    <>
      <MemberNeedsYou needs={mine.needs} email={email} />
      <ComingUpCard rows={mine.comingUp} />
      <div className="grid items-start lg:grid-cols-2" style={gutter}>
        <div className="flex min-w-0 flex-col" style={gutter}>
          {business ? <BusinessCard business={business} /> : null}
          {mine.claims.length ? <ClaimsCard claims={mine.claims} directoryOn={directoryOn} /> : null}
          {firstDay ? (
            <FirstDayCard directoryOn={directoryOn} dealsOn={entries.includes("codes")} />
          ) : (
            <>
              <OnAtSavedCard onAt={mine.onAt} />
              <SavedCard saved={saved} />
              {enquiries ? (
                <PageCard
                  icon={HouseIcon}
                  title="Enquiries"
                  to="/my/enquiries"
                  total={enquiries.length}
                  empty="Ask about a property while you are signed in, and it is listed here."
                  rows={enquiries.slice(0, SHOWN).map((row) => ({
                    id: row.id,
                    name: row.propertyTitle,
                    note: `Asked ${formatDate(row.askedAt)}`,
                    href: `/real-estate/${row.propertySlug}`,
                  }))}
                />
              ) : null}
              {applications ? (
                <PageCard
                  icon={BriefcaseBusinessIcon}
                  title="Applications"
                  to="/my/applications"
                  total={applications.length}
                  empty="Apply to a job while you are signed in, and it is listed here."
                  rows={applications.slice(0, SHOWN).map((row) => ({
                    id: row.id,
                    name: row.jobTitle,
                    note: `${row.placeName}. Applied ${formatDate(row.appliedAt)}`,
                    href: `/jobs/${row.jobSlug}`,
                  }))}
                />
              ) : null}
              {entries.includes("codes") ? (
                <PageCard
                  icon={TicketPercentIcon}
                  title="Deal codes"
                  to="/my/codes"
                  total={mine.codes.length}
                  empty="Claim a deal with this account's email, and its code is kept here."
                  rows={mine.codes.slice(0, SHOWN).map((row) => ({
                    id: row.id,
                    name: row.dealTitle,
                    note: `${row.listingTitle}. ${codeDayText(row)}`,
                    href: row.opens ? `/deals/code/${row.code}` : null,
                  }))}
                />
              ) : null}
              {entries.includes("events") ? (
                <PageCard
                  icon={CalendarCheckIcon}
                  title="Event sign-ups"
                  to="/my/events"
                  total={mine.signUps.length}
                  empty="Sign up for an event with this account's email, and it is listed here."
                  rows={mine.signUps.slice(0, SHOWN).map((row) => ({
                    id: row.id,
                    name: row.title,
                    note: eventRowText(row),
                    href: `/events/${row.slug}`,
                  }))}
                />
              ) : null}
              {entries.includes("sent") ? (
                <PageCard
                  icon={SendIcon}
                  title="Sent in"
                  to="/my/sent"
                  total={mine.sentIn.length}
                  empty="Suggest a place with this account's email, and the answer shows here."
                  rows={mine.sentIn.slice(0, SHOWN).map((row) => ({
                    id: row.id,
                    name: row.name,
                    note: `Sent ${formatDate(row.sentAt)}`,
                    href: row.href,
                    badge: <SentBadge state={row.state} />,
                  }))}
                />
              ) : null}
            </>
          )}
        </div>
        <div className="flex min-w-0 flex-col" style={gutter}>
          <PlanCard plan={home.plan} />
          {mine.memberDeals ? <MemberDealsCard {...mine.memberDeals} /> : null}
          <NoticesCard items={home.notifications} unread={home.unreadNotifications} />
          <FeedbackCard items={home.feedback} total={home.feedbackTotal} />
        </div>
      </div>
      {directoryOn ? <RecentlyViewedListings /> : null}
    </>
  )
}

/** Three things to try, for a member with nothing here yet (task directory/52, Part 37). The first real thing takes it away. */
function FirstDayCard({ directoryOn, dealsOn }: { directoryOn: boolean; dealsOn: boolean }) {
  const tries = [
    directoryOn
      ? { to: "/directory" as const, name: "Save a place", line: "Click the bookmark on a listing, and it is kept on Saved." }
      : null,
    directoryOn && dealsOn
      ? { to: "/directory" as const, name: "Follow a place", line: "Click Follow on a listing, and its new deals are emailed to you." }
      : null,
    dealsOn ? { to: "/deals" as const, name: "Claim a deal", line: "Your code is kept here, ready to show at the counter." } : null,
  ].filter((each) => each !== null)
  if (!tries.length) return null
  return (
    <FeedCard>
      <CardTop icon={SparklesIcon} title="Things to try first" />
      <ul className="divide-y">
        {tries.map(({ to, name, line }) => (
          <li key={name}>
            <Link to={to} className={cn("grid px-4 py-3 hover:bg-accent/40 sm:px-5", focusRingInset)}>
              <span className="text-sm font-medium">{name}</span>
              <span className="text-xs text-muted-foreground">{line}</span>
            </Link>
          </li>
        ))}
      </ul>
    </FeedCard>
  )
}

/** Each page this member asked to look after and where the request stands (task directory/52, Part 11). */
function ClaimsCard({ claims, directoryOn }: { claims: MyClaim[]; directoryOn: boolean }) {
  const says: Record<MyClaim["state"], string> = {
    confirm: "Click the link in the email we sent you, and it goes to the site.",
    waiting: "The site is checking it.",
    refused: "The site did not approve it.",
  }
  return (
    <FeedCard>
      <CardTop
        icon={StoreIcon}
        title="Pages you asked for"
        action={
          directoryOn ? (
            <Button asChild variant="outline">
              <Link to="/directory">Claim another</Link>
            </Button>
          ) : null
        }
      />
      <ul className="divide-y">
        {claims.map((claim) => (
          <MemberRow key={claim.id} name={claim.name} href={claim.href} badge={<SentBadge state={claim.state} />}>
            <MemberRowLine>
              Asked {formatDate(claim.askedAt)}. {says[claim.state]}
            </MemberRowLine>
            {claim.note ? <MemberRowLine>The site says: {claim.note}</MemberRowLine> : null}
          </MemberRow>
        ))}
      </ul>
    </FeedCard>
  )
}

/** This week's events and today's deals at the places they saved (task directory/52, Part 13). */
function OnAtSavedCard({ onAt: { events, deals } }: { onAt: MyOverview["onAt"] }) {
  const rows = [
    ...events.map((event) => ({
      id: event.id,
      name: event.title,
      note: [eventRowText(event), event.placeName].filter(Boolean).join(", "),
      href: `/events/${event.slug}`,
    })),
    ...deals.map(dealRow),
  ]
  if (!rows.length) return null
  return (
    <FeedCard>
      <CardTop icon={CalendarIcon} title="On at your saved places" meta="This week" />
      <CardRows rows={rows} />
    </FeedCard>
  )
}

/** The members-only deals on now (task directory/52, Part 17). Somebody on no plan sees them, and how to unlock them. */
function MemberDealsCard({ deals, member }: NonNullable<MyOverview["memberDeals"]>) {
  return (
    <FeedCard>
      <CardTop
        icon={LockIcon}
        title="Members-only deals"
        action={
          member ? null : (
            <Button asChild>
              <Link to="/pricing">Join to unlock</Link>
            </Button>
          )
        }
      />
      <CardRows rows={deals.map(dealRow)} />
    </FeedCard>
  )
}

const dealRow = (deal: MyOverview["onAt"]["deals"][number]): CardRow => ({
  id: deal.id,
  name: deal.title,
  note: [shownHeadline(deal.headline), deal.listingTitle].join(" at "),
  href: `/deals/${deal.slug}`,
})

function BusinessCard({ business }: { business: MyBusiness }) {
  return (
    <FeedCard>
      <CardTop icon={StoreIcon} title="Your business" />
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-5">
        <div className="min-w-0">
          <p className="text-sm font-medium wrap-anywhere">{business.name}</p>
          {business.listings > 1 ? (
            <p className="text-sm text-muted-foreground">
              and {business.listings - 1} more {plural(business.listings - 1, "listing")}
            </p>
          ) : null}
        </div>
        <Button asChild variant="outline">
          <Link to="/my/business" search={{}}>
            Open business dashboard
          </Link>
        </Button>
      </div>
    </FeedCard>
  )
}

function savedRows(list: SavedCollection): CardRow[] {
  const row = (id: string, name: string, href: string) => ({ id: `${list.id}:${id}`, name, note: list.name, href })
  return [
    ...list.items.map((item) => row(item.id, item.title, item.url)),
    ...list.properties.map((item) => row(item.id, item.title, item.url)),
    ...list.people.map((item) => row(item.id, item.name, item.url)),
    ...list.places.map((item) => row(item.id, item.name, item.url)),
  ]
}

/** The newest of what they saved, whatever list it is in. */
function SavedCard({ saved }: { saved: SavedCollection[] }) {
  const all = saved.flatMap(savedRows)
  return (
    <PageCard
      icon={BookmarkIcon}
      title="Saved"
      to="/my/saved"
      total={all.length}
      empty="Open a listing and click its bookmark to keep it here."
      rows={all.slice(0, SHOWN)}
    />
  )
}

/** `href` is null for one with no page to open. */
type CardRow = { id: string; name: string; note: string; href: string | null; badge?: React.ReactNode }

function CardRows({ rows }: { rows: CardRow[] }) {
  return (
    <ul className="divide-y">
      {rows.map((row) => {
        const words = (
          <>
            <span className="flex min-w-0 items-center justify-between gap-2">
              <span className="truncate text-sm font-medium">{row.name}</span>
              {row.badge}
            </span>
            <span className="truncate text-xs text-muted-foreground">{row.note}</span>
          </>
        )
        return (
          <li key={row.id}>
            {row.href ? (
              <a href={row.href} className={cn("grid px-4 py-3 hover:bg-accent/40 sm:px-5", focusRingInset)}>
                {words}
              </a>
            ) : (
              <div className="grid px-4 py-3 sm:px-5">{words}</div>
            )}
          </li>
        )
      })}
    </ul>
  )
}

/** One of the dashboard's other pages in short: its first few records, and the way to the rest. */
function PageCard({
  icon,
  title,
  to,
  total,
  rows,
  empty,
}: {
  icon: LucideIcon
  title: string
  to: (typeof MEMBER_ENTRY_PATHS)[keyof typeof MEMBER_ENTRY_PATHS]
  total: number
  rows: CardRow[]
  empty: string
}) {
  return (
    <FeedCard>
      <CardTop
        icon={icon}
        title={title}
        meta={total ? String(total) : undefined}
        action={
          total ? (
            <Button asChild variant="outline">
              <Link to={to} aria-label={`See all of ${title}`}>
                See all
              </Link>
            </Button>
          ) : null
        }
      />
      {rows.length ? (
        <CardRows rows={rows} />
      ) : (
        <EmptyRow>{empty}</EmptyRow>
      )}
    </FeedCard>
  )
}

function PlanCard({ plan }: { plan: MemberHomePlan }) {
  return (
    <FeedCard>
      <CardTop icon={CreditCardIcon} title="Your plan" />
      <div className="grid justify-items-start gap-3 px-4 py-4 sm:px-5">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={plan.isPaid ? "default" : "secondary"}>{plan.planName}</Badge>
          {plan.paused ? <Badge variant="outline">{pausedPlanLabel(plan.pausedPlanName)}</Badge> : null}
          {plan.status === "past_due" ? <Badge variant="destructive">Payment failed</Badge> : null}
        </div>
        <p className="text-sm text-muted-foreground">{planSummary(plan)}</p>
        {plan.billingEnabled ? (
          <Button asChild variant="outline">
            <Link to="/my/profile" search={{ account: "billing" }}>
              {plan.isPaid || plan.paused ? "Manage your plan" : "See the plans"}
            </Link>
          </Button>
        ) : null}
      </div>
    </FeedCard>
  )
}

function NoticesCard({ items, unread }: { items: NotificationItem[]; unread: number }) {
  const navigate = useNavigate()
  const openFeedback = useMyFeedback()
  // Where this app's own notices go, asked as they are drawn, the same as in the bell.
  const details = useAppNotificationDetails(items)
  // Opened from here, so it reads as read before the page loads again.
  const [readHere, setReadHere] = React.useState<Record<string, string>>({})

  function open(item: NotificationItem) {
    const action = notificationAction(item)
    const href = details[item.id]?.href
    if (href) void navigate({ href })
    else if (action.kind === "billing") void navigate({ to: "/my/profile", search: { account: "billing" } })
    else if (action.kind === "feedback") openFeedback(action.feedbackId)
    if (item.read_at || readHere[item.id]) return
    setReadHere((was) => ({ ...was, [item.id]: new Date().toISOString() }))
    // Saving that it was read never holds up the click. A failed save leaves it unread next time.
    void markNotificationRead(item.id).catch(() => {})
  }

  return (
    <FeedCard>
      <CardTop icon={BellIcon} title="Notices" meta={unread ? `${unread} unread` : undefined} />
      {items.length ? (
        <div className="flex flex-col gap-1 p-3">
          {items.map((item) => (
            <NotificationRow
              key={item.id}
              item={readHere[item.id] && !item.read_at ? { ...item, read_at: readHere[item.id]! } : item}
              detail={details[item.id]}
              onClick={() => open(item)}
            />
          ))}
        </div>
      ) : (
        <EmptyRow>Nothing yet. Answers to what you sent in show here, with the site's announcements.</EmptyRow>
      )}
    </FeedCard>
  )
}

function FeedbackCard({ items, total }: { items: MemberHomeFeedback[]; total: number }) {
  const openFeedback = useMyFeedback()
  return (
    <FeedCard>
      <CardTop
        icon={MessageSquarePlusIcon}
        title="Your feedback"
        meta={total ? String(total) : undefined}
        action={
          <Button type="button" variant="outline" onClick={() => openFeedback()}>
            Send feedback
          </Button>
        }
      />
      {items.length ? (
        <ul className="divide-y">
          {items.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                className={cn("grid w-full justify-items-start gap-2 px-4 py-3 text-left hover:bg-accent/40 sm:px-5", focusRingInset)}
                onClick={() => openFeedback(item.id)}
              >
                <span className="line-clamp-2 text-sm">{item.message}</span>
                <span className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <Badge variant="outline" className={cn("font-normal", feedbackStatusClassNames[item.status])}>
                    {feedbackStatusLabels[item.status]}
                  </Badge>
                  {item.vote_count} {plural(item.vote_count, "vote")}, {item.comment_count} {plural(item.comment_count, "reply", "replies")},{" "}
                  {formatDate(item.created_at)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyRow>Tell us what would make the site better, and it shows here.</EmptyRow>
      )}
    </FeedCard>
  )
}
