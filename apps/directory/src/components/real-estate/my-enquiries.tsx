import { Link, useRouter } from "@tanstack/react-router"
import { HouseIcon } from "lucide-react"

import { AskFirstButton, MemberListCard, MemberRow, MemberRowLine } from "@/components/my-dashboard/member-card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { cancelMyBooking, getMemberErrorMessage, type MySentMessage, type MyViewing } from "@/lib/api/my-dashboard/member"
import { formatDate } from "@/lib/format/format-time"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { ENQUIRY_KEEP_DAYS, type MyEnquiry } from "@/lib/real-estate/enquiry-fields"

/**
 * Enquiries: the viewings a member booked, the properties they asked about
 * (task real-estate/01, Part 33) and the messages they sent (task
 * directory/52, Parts 18 and 44). It never shows a stage: what a poster does
 * with an enquiry is theirs to say.
 */
export function MyEnquiries({
  enquiries,
  viewings,
  messages,
  propertiesOn,
}: {
  enquiries: MyEnquiry[]
  viewings: MyViewing[]
  messages: MySentMessage[]
  /** The Real estate page is there for this visitor, so an empty list can link to it. */
  propertiesOn: boolean
}) {
  return (
    <>
      {viewings.length ? <ViewingsCard viewings={viewings} /> : null}
      {/* A site with no property has nothing to ask about, and its member is here for their messages. */}
      {enquiries.length || propertiesOn || !messages.length ? (
        <MemberListCard
          title={enquiries.length ? "My enquiries" : "No enquiries yet"}
          line={
            enquiries.length
              ? `The properties you asked about while signed in. We delete each enquiry ${ENQUIRY_KEEP_DAYS} days after its property comes off the site.`
              : "Ask about a property while you are signed in, and it is listed here."
          }
          action={
            !enquiries.length && propertiesOn ? (
              <Button asChild variant="outline">
                <Link to="/real-estate" search={{}}>
                  <HouseIcon />
                  See properties
                </Link>
              </Button>
            ) : null
          }
        >
          {enquiries.length
            ? enquiries.map((enquiry) => (
                <MemberRow
                  key={enquiry.id}
                  name={enquiry.propertyTitle}
                  href={`/real-estate/${enquiry.propertySlug}`}
                  badge={<Badge variant={enquiry.up ? "secondary" : "outline"}>{enquiry.up ? "Still up" : enquiry.endedWords}</Badge>}
                >
                  <MemberRowLine>Asked {formatDate(enquiry.askedAt)}.</MemberRowLine>
                </MemberRow>
              ))
            : null}
        </MemberListCard>
      ) : null}
      {messages.length ? (
        <MemberListCard
          title="Messages you sent"
          line="What you wrote to a business, an employer or a person with this account's email. We keep each one for 30 days."
        >
          {messages.map((message) => (
            <MemberRow key={message.id} name={message.about} href={message.href}>
              <p className="text-sm whitespace-pre-line wrap-anywhere">{message.message}</p>
              <MemberRowLine>Sent {formatDate(message.sentAt)}.</MemberRowLine>
            </MemberRow>
          ))}
        </MemberListCard>
      ) : null}
    </>
  )
}

function ViewingsCard({ viewings }: { viewings: MyViewing[] }) {
  const router = useRouter()
  const [run, busy] = useAsyncAction(getMemberErrorMessage)
  return (
    <MemberListCard title="Viewings you booked" line="Each one leaves this list once its time has passed.">
      {viewings.map((viewing) => (
        <MemberRow
          key={viewing.id}
          name={viewing.propertyTitle}
          href={`/real-estate/${viewing.propertySlug}`}
          actions={
            <AskFirstButton
              label="Cancel the viewing"
              of={viewing.propertyTitle}
              title="Cancel this viewing?"
              description="We email whoever posted the property, and the time is free for somebody else."
              confirmLabel="Cancel the viewing"
              cancelLabel="Keep it"
              busy={busy}
              onConfirm={() =>
                run(async () => {
                  await cancelMyBooking(viewing.id)
                  await router.invalidate()
                })
              }
            />
          }
        >
          <MemberRowLine>{viewing.when}</MemberRowLine>
        </MemberRow>
      ))}
    </MemberListCard>
  )
}
