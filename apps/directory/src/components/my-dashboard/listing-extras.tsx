import * as React from "react"
import { useRouter } from "@tanstack/react-router"
import { CircleHelpIcon, HistoryIcon, Loader2Icon, StoreIcon } from "lucide-react"

import { MemberRow, MemberRowLine } from "@/components/my-dashboard/member-card"
import { BoxProblem } from "@/components/shared/box-problem"
import { CharacterCount } from "@/components/shared/character-count"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { FieldLabel } from "@/components/ui/field-label"
import { Textarea } from "@/components/ui/textarea"
import { WrappedTitle } from "@/components/directory/wrapped-title"
import type { OwnedListing } from "@/lib/api/directory/claims"
import { askTheAdmin, getOwnerDeskErrorMessage, setMyListingClosed, takeBackMyQuestion } from "@/lib/api/my-dashboard/owner"
import { OWNER_EDITABLE_FIELDS } from "@/lib/directory/review-status"
import { formatDate } from "@/lib/format/format-time"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { OWNER_QUESTION_MAX, type OwnerQuestion, type PastChange } from "@/lib/my-dashboard/desk"

/** What an owner's Listing page has under its boxes (task directory/52, Parts 24, 28 and 35). */

const CHANGE_WORDS: Record<PastChange["status"], string> = { pending: "Waiting for approval", approved: "Approved", rejected: "Not approved" }
const FIRST_CHANGES = 5

/** Every change this owner sent, and what the admin answered. Left off until there is one. */
export function PastChanges({ changes }: { changes: PastChange[] }) {
  const [all, setAll] = React.useState(false)
  if (!changes.length) return null
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <HistoryIcon className="size-4 text-muted-foreground" aria-hidden="true" />
          <CardTitle>Your past changes</CardTitle>
        </div>
      </CardHeader>
      <CardContent>
        <ul className="-mx-4 divide-y border-t">
          {(all ? changes : changes.slice(0, FIRST_CHANGES)).map((change) => (
            <MemberRow
              key={change.id}
              name={change.fields.map((field) => OWNER_EDITABLE_FIELDS.find(({ key }) => key === field)!.label).join(", ") || "A change"}
              href={null}
              badge={<Badge variant={change.status === "pending" ? "default" : change.status === "approved" ? "secondary" : "outline"}>{CHANGE_WORDS[change.status]}</Badge>}
            >
              <MemberRowLine>
                Sent {formatDate(change.sentAt)}
                {change.answeredAt ? `, answered ${formatDate(change.answeredAt)}` : ""}.
              </MemberRowLine>
              {change.note ? <MemberRowLine>The admin said: {change.note}</MemberRowLine> : null}
            </MemberRow>
          ))}
        </ul>
        {changes.length > FIRST_CHANGES ? (
          <Button type="button" variant="ghost" size="sm" className="-ml-2 w-fit" aria-expanded={all} onClick={() => setAll(!all)}>
            {all ? "Show fewer" : `Show all ${changes.length}`}
          </Button>
        ) : null}
      </CardContent>
    </Card>
  )
}

/** One question at a time, and the answers it has had. */
export function AskTheAdmin({ listing, questions }: { listing: Pick<OwnedListing, "listingId" | "title" | "siteName">; questions: OwnerQuestion[] }) {
  const router = useRouter()
  const id = React.useId()
  const [question, setQuestion] = React.useState("")
  const [tried, setTried] = React.useState(false)
  const [run, busy] = useAsyncAction(getOwnerDeskErrorMessage)
  const problem = tried && !question.trim() ? "Write your question first." : undefined
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <CircleHelpIcon className="size-4 text-muted-foreground" aria-hidden="true" />
          <CardTitle>Ask the admin</CardTitle>
        </div>
        <CardDescription>
          A question about {listing.title} goes to {listing.siteName}&apos;s admin. The answer is emailed to you and shows here.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <form
          noValidate
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            setTried(true)
            if (!question.trim()) return document.getElementById(id)?.focus()
            void run(async () => {
              await askTheAdmin(listing.listingId, question)
              await router.invalidate()
              setQuestion("")
              setTried(false)
            })
          }}
        >
          <div className="grid gap-2">
            <div className="flex items-center justify-between gap-2">
              <FieldLabel htmlFor={id}>Your question</FieldLabel>
              <CharacterCount value={question} max={OWNER_QUESTION_MAX} />
            </div>
            <Textarea
              id={id}
              rows={2}
              maxLength={OWNER_QUESTION_MAX}
              value={question}
              disabled={busy}
              aria-invalid={Boolean(problem)}
              aria-describedby={problem ? `${id}-problem` : undefined}
              onChange={(event) => setQuestion(event.target.value)}
            />
            <BoxProblem id={id} words={problem} />
          </div>
          <Button type="submit" variant="outline" className="w-fit" disabled={busy}>
            {busy ? <Loader2Icon className="animate-spin" /> : null}
            Send the question
          </Button>
        </form>
        {questions.length ? (
          <ul className="-mx-4 divide-y border-t">
            {questions.map((each) => (
              <MemberRow
                key={each.id}
                name={each.question}
                href={null}
                badge={each.answer ? <Badge variant="secondary">Answered</Badge> : <Badge>Waiting for an answer</Badge>}
                actions={
                  each.answer ? null : (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={busy}
                      aria-label={`Take back your question: ${each.question}`}
                      onClick={() =>
                        void run(async () => {
                          await takeBackMyQuestion(each.id)
                          await router.invalidate()
                        })
                      }
                    >
                      Take it back
                    </Button>
                  )
                }
              >
                <MemberRowLine>Asked {formatDate(each.askedAt)}.</MemberRowLine>
                {each.answer ? <p className="text-sm whitespace-pre-line wrap-anywhere">{each.answer.text}</p> : null}
              </MemberRow>
            ))}
          </ul>
        ) : null}
      </CardContent>
    </Card>
  )
}

/** "Tell us you've closed". The admin still decides, and until then it can be taken back. Left off for a listing that is not on the site. */
export function SayClosed({ listing, said }: { listing: OwnedListing; said: boolean }) {
  const router = useRouter()
  const [asking, setAsking] = React.useState(false)
  const [run, busy] = useAsyncAction(getOwnerDeskErrorMessage)
  if (listing.status !== "published") return null
  const send = (closed: boolean) =>
    void run(async () => {
      await setMyListingClosed(listing.listingId, closed)
      await router.invalidate()
      setAsking(false)
    })
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <StoreIcon className="size-4 text-muted-foreground" aria-hidden="true" />
          <CardTitle>Closed for good?</CardTitle>
        </div>
        <CardDescription>
          {said
            ? `You told ${listing.siteName}'s admin that ${listing.title} has closed. Your page stays as it is until they mark it closed.`
            : `Tell ${listing.siteName}'s admin, and they mark your page as permanently closed.`}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {said ? (
          <Button type="button" variant="outline" disabled={busy} onClick={() => send(false)}>
            {busy ? <Loader2Icon className="animate-spin" /> : null}
            We are still open
          </Button>
        ) : (
          <Button type="button" variant="outline" onClick={() => setAsking(true)}>
            Tell us you&apos;ve closed
          </Button>
        )}
        <ConfirmDialog
          open={asking}
          onOpenChange={setAsking}
          title={<WrappedTitle>Has {listing.title} closed for good?</WrappedTitle>}
          description="The admin is told. Once they mark it closed, your page says so and leaves every list on the site. Your open jobs and properties end, and so does a paid featured spot, with no refund."
          confirmLabel="Yes, it has closed"
          loading={busy}
          onConfirm={() => send(true)}
        />
      </CardContent>
    </Card>
  )
}
