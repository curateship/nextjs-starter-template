import { Link } from "@tanstack/react-router"

import { MemberListCard, MemberRow, MemberRowLine } from "@/components/my-dashboard/member-card"
import { SendLinkAgainButton } from "@/components/my-dashboard/send-link-again-button"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import type { MyAwardVotes, MyClaim, SentIn } from "@/lib/api/my-dashboard/member"
import { listOfWords } from "@/lib/directory/awards"
import { formatDate } from "@/lib/format/format-time"
import { confirmAgainOf } from "@/lib/my-dashboard/needs-you"

const KIND: Record<SentIn["kind"], string> = { listing: "Listing", event: "Event", person: "Person", tip: "City tracker tip" }

/**
 * Sent in (task directory/52, Parts 7 and 29): what this account sent the
 * site and how each one went, then the awards it voted in.
 */
export function MemberSentIn({ sentIn, votes, email }: { sentIn: SentIn[]; votes: MyAwardVotes[]; email: string }) {
  return (
    <>
      <MemberListCard
        title={sentIn.length ? "What you sent in" : "Nothing sent in yet"}
        line={
          sentIn.length
            ? "Everything you sent with this account's email, newest first."
            : "Suggest a place with this account's email, and the answer shows here."
        }
        action={
          sentIn.length ? null : (
            <Button asChild variant="outline">
              <Link to="/add-listing">Suggest a listing</Link>
            </Button>
          )
        }
      >
        {sentIn.length
          ? sentIn.map((row) => {
              const again = confirmAgainOf(row)
              return (
                <MemberRow
                  key={`${row.kind}:${row.id}`}
                  name={row.name}
                  href={row.href}
                  badge={<SentBadge state={row.state} />}
                  actions={again ? <SendLinkAgainButton again={again} of={row.name} email={email} /> : null}
                >
                  <MemberRowLine>
                    {KIND[row.kind]}. Sent {formatDate(row.sentAt)}.
                    {row.state === "confirm" ? " Click the link in the email we sent you, and it goes to the site." : ""}
                  </MemberRowLine>
                  {row.note ? <MemberRowLine>The site says: {row.note}</MemberRowLine> : null}
                </MemberRow>
              )
            })
          : null}
      </MemberListCard>
      {votes.map((award) => (
        <MemberListCard key={award.id} title={`You voted in ${award.title}`} line={voteLine(award)}>
          {award.picks.map((pick) => (
            <MemberRow key={pick.question} name={pick.question} href={null}>
              <MemberRowLine>
                You picked {pick.pick}.{pick.winners?.length ? ` The winner is ${listOfWords(pick.winners)}.` : ""}
              </MemberRowLine>
            </MemberRow>
          ))}
        </MemberListCard>
      ))}
    </>
  )
}

function voteLine(award: MyAwardVotes): string {
  if (award.stage !== "closed") return `Voting closes ${award.closesText}. The winners show here after that.`
  return award.picks.some((pick) => pick.winners) ? "Voting is closed." : "Voting is closed. The winners show here once the votes are counted."
}

/** How one of them stands. A claim on Overview says it in the same words. */
export function SentBadge({ state }: { state: SentIn["state"] | MyClaim["state"] }) {
  switch (state) {
    case "confirm":
      return <Badge variant="outline">Confirm your email</Badge>
    case "waiting":
      return <Badge variant="outline">Waiting</Badge>
    case "approved":
      return <Badge variant="secondary">Approved</Badge>
    case "refused":
      return <Badge variant="outline">Not used</Badge>
  }
}
