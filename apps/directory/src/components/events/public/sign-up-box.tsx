import * as React from "react"
import { useRouter } from "@tanstack/react-router"
import { Loader2Icon } from "lucide-react"

import { FieldProblem } from "@/components/directory/public/field-problem"
import { OtherEmailNote } from "@/components/my-dashboard/other-email-note"
import { CharacterCount } from "@/components/shared/character-count"
import { Button } from "@/components/ui/button"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import type { SignUpBox as SignUpBoxState } from "@/lib/api/events/public"
import {
  getSignUpErrorMessage,
  signUp,
  type SignUpAnswer,
} from "@/lib/api/events/sign-ups"
import { formatWallClock } from "@/lib/events/event-time"
import {
  placeInQueue,
  SIGN_UP_ANSWER_MAX,
  SIGN_UP_EMAIL_MAX,
  SIGN_UP_NAME_MAX,
  SIGN_UP_TRAP,
  signUpProblems,
} from "@/lib/events/sign-up-fields"
import { useKnownVisitor } from "@/lib/hooks/use-known-visitor"
import { useLeftBoxes } from "@/lib/hooks/use-left-boxes"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"

/** "12 of 20 seats left", "1 of 20 seats left", or null with no limit. */
function seatsLine(box: SignUpBoxState): string | null {
  if (box.seats === null || box.left === null) return null
  return `${box.left} of ${box.seats} ${box.seats === 1 ? "seat" : "seats"} left`
}

/** "Sign-ups close Thu, Nov 20, 2:00 PM." from the site's wall clock. */
function closesLine(closesAt: string): string {
  return `Sign-ups close ${formatWallClock(closesAt)}.`
}

/** What the box says once the server has answered, or null before it has. */
function answerLine(answer: SignUpAnswer | null, name: string): string | null {
  if (!answer || answer.done === false) return null
  switch (answer.done) {
    case "signed-up":
      return `You're on the list, ${name}.`
    case "waiting":
      return `You're ${placeInQueue(answer.place)} on the waiting list, ${name}. We'll email you if a seat frees up.`
    case "offered":
      return "A seat has already come free for you. The link to claim it is in your email."
  }
}

/**
 * The event page's sign-up box: a name and an email, no account. It shows
 * the seats left, the waiting list once they are gone, and "Sign-ups have
 * closed" once the event has started. The counts come from the server on
 * every visit.
 */
export function SignUpBox({
  eventId,
  box,
}: {
  eventId: string
  box: SignUpBoxState
}) {
  const router = useRouter()
  const [name, setName] = React.useState("")
  const [email, setEmail] = React.useState("")
  const [answerText, setAnswerText] = React.useState("")
  const [trap, setTrap] = React.useState("")
  const me = useKnownVisitor((who) => {
    setName((was) => was || who.name)
    setEmail((was) => was || who.email)
  })
  const boxes = useLeftBoxes<"name" | "email" | "answer">()
  const [sending, setSending] = React.useState(false)
  /** The server's answer, kept so the box can say what it did. */
  const [answer, setAnswer] = React.useState<SignUpAnswer | null>(null)

  const wrong = {
    ...signUpProblems({ name, email }),
    ...(box.questionRequired && !answerText.trim()
      ? { answer: "Answer this to sign up." }
      : {}),
  }
  const problems = boxes.shown(wrong)
  const said = (field: keyof typeof problems) => ({
    "aria-invalid": Boolean(problems[field]),
    "aria-describedby": problems[field]
      ? `sign-up-${field}-problem`
      : undefined,
    onBlur: () => boxes.leave(field),
  })

  async function send() {
    dismissErrorToast()
    boxes.checkAll()
    // The reason is under the box, so the cursor goes there rather than a toast.
    const first = Object.keys(wrong)[0]
    if (first) {
      document.getElementById(`sign-up-${first}`)?.focus()
      return
    }
    setSending(true)
    try {
      const result = await signUp({
        eventId,
        name,
        email,
        answer: box.question ? answerText : undefined,
        trap,
      })
      if (result.done === false) showErrorToast(result.problem)
      else setAnswer(result)
      // The seats left, read again: one has just gone, or a refusal such as
      // "closed" means the box was out of date to begin with.
      void router.invalidate()
    } catch (error) {
      showErrorToast(getSignUpErrorMessage(error))
    } finally {
      setSending(false)
    }
  }

  const seats = seatsLine(box)
  const answered = answerLine(answer, name.trim())
  const status =
    answered ??
    (box.closed
      ? "Sign-ups have closed."
      : box.waitingList
        ? "Every seat is taken. Join the waiting list and we'll email you if one frees up."
        : box.full
          ? "Every seat is taken."
          : (seats ?? "Free. Add your name to the list."))
  // The waiting list is the one state where a full event still takes names.
  const asking = !answered && !box.closed && (!box.full || box.waitingList)

  return (
    <section
      aria-labelledby="event-sign-up-title"
      className="-mx-4 grid gap-3 border-y px-4 py-4"
    >
      <div className="grid gap-1">
        <h2 id="event-sign-up-title" className="text-base font-semibold">
          {!answered && box.full && !box.closed ? "Full" : "Sign up"}
        </h2>
        <p role="status" className="text-sm text-muted-foreground">
          {status}
        </p>
        {asking && box.closesAt ? (
          <p className="text-sm text-muted-foreground">
            {closesLine(box.closesAt)}
          </p>
        ) : null}
      </div>

      {!asking ? null : (
        <form
          className="relative grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            void send()
          }}
        >
          {/* A box no person sees or reaches. A bot fills every box it finds,
              and the server throws away anything that arrives with this one
              filled. */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -left-[9999px] size-px overflow-hidden"
          >
            <label htmlFor="sign-up-trap">Leave this empty</label>
            <input
              id="sign-up-trap"
              name={SIGN_UP_TRAP}
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={trap}
              onChange={(event) => setTrap(event.target.value)}
            />
          </div>
          <div className="relative grid gap-2">
            <FieldLabel htmlFor="sign-up-name">Name</FieldLabel>
            <Input
              id="sign-up-name"
              autoComplete="name"
              maxLength={SIGN_UP_NAME_MAX}
              value={name}
              disabled={sending}
              {...said("name")}
              onChange={(event) => setName(event.target.value)}
            />
            <FieldProblem id="sign-up-name" problem={problems.name ?? null} />
          </div>
          <div className="relative grid gap-2">
            <FieldLabel htmlFor="sign-up-email">Email</FieldLabel>
            <Input
              id="sign-up-email"
              type="email"
              autoComplete="email"
              maxLength={SIGN_UP_EMAIL_MAX}
              value={email}
              disabled={sending}
              {...said("email")}
              onChange={(event) => setEmail(event.target.value)}
            />
            <FieldProblem id="sign-up-email" problem={problems.email ?? null} />
            <OtherEmailNote who={me} email={email} />
          </div>
          {box.question ? (
            <div className="relative grid gap-2 sm:col-span-2">
              <div className="flex items-center justify-between gap-2">
                <FieldLabel htmlFor="sign-up-answer">
                  {box.questionRequired
                    ? box.question
                    : `${box.question} (optional)`}
                </FieldLabel>
                <CharacterCount
                  value={answerText}
                  max={SIGN_UP_ANSWER_MAX}
                  className="shrink-0"
                />
              </div>
              <Input
                id="sign-up-answer"
                maxLength={SIGN_UP_ANSWER_MAX}
                value={answerText}
                disabled={sending}
                {...said("answer")}
                onChange={(event) => setAnswerText(event.target.value)}
              />
              <FieldProblem
                id="sign-up-answer"
                problem={problems.answer ?? null}
              />
            </div>
          ) : null}
          <Button
            type="submit"
            disabled={sending}
            className="w-fit sm:col-start-3 sm:row-start-1"
          >
            {sending ? <Loader2Icon className="size-4 animate-spin" /> : null}
            {box.waitingList ? "Join the waiting list" : "Sign up"}
          </Button>
          {box.hostSees ? (
            <p className="text-sm text-muted-foreground sm:col-span-3">
              The host sees your name and email.
            </p>
          ) : null}
        </form>
      )}
    </section>
  )
}
