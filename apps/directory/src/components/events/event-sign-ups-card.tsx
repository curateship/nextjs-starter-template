import * as React from "react"
import {
  ArmchairIcon,
  CheckIcon,
  ClockIcon,
  Loader2Icon,
  MessageCircleQuestionIcon,
  PlusIcon,
  TicketCheckIcon,
  Trash2Icon,
} from "lucide-react"

import { BoxProblem } from "@/components/shared/box-problem"
import { CharacterCount } from "@/components/shared/character-count"
import { FormDropdown, QuestionDropdown } from "@/components/shared/clicked-dropdown"
import { PropertyMenuRow, PropertyRows } from "@/components/shared/property-rows"
import { PropertyTextRow } from "@/components/shared/property-text-row"
import { Button } from "@/components/ui/button"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { ScrollArea } from "@/components/ui/scroll-area"
import type { EventSignUp, EventWaitingPerson } from "@/lib/api/events/events"
import { addEventSignUp, type EventLists, getSignUpErrorMessage, removeEventSignUp } from "@/lib/api/events/sign-ups"
import {
  placeInQueue,
  SIGN_UP_ANSWER_MAX,
  SIGN_UP_EMAIL_MAX,
  SIGN_UP_NAME_MAX,
  SIGN_UP_QUESTION_MAX,
  SIGN_UPS_CLOSE_CHOICES,
  signUpProblems,
} from "@/lib/events/sign-up-fields"
import { formatDate, formatDateTime } from "@/lib/format/format-time"
import { useNeededBoxes } from "@/lib/hooks/use-needed-boxes"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"

/**
 * "3 of 20 seats taken", "3 of 20 seats taken, 1 held" while a seat is being
 * held for somebody on the waiting list, or "3 signed up" with no limit. A
 * held seat counts as taken, because that is what it is: nobody else can have
 * it while the offer is open.
 */
function takenLine(coming: number, held: number, seats: number | null): string {
  if (seats === null) return `${coming} signed up`
  const taken = `${coming + held} of ${seats} ${seats === 1 ? "seat" : "seats"} taken`
  return held ? `${taken}, ${held} held` : taken
}

/** "Seat held until Oct 2, 6:00 PM" for an offer, or "2nd in line". */
function waitingLine(person: EventWaitingPerson, place: number): string {
  return person.offerExpiresAt
    ? `Seat held until ${formatDateTime(person.offerExpiresAt)}`
    : `${placeInQueue(place)} in line`
}

/** The bordered, scrolling box both lists sit in. */
function PeopleList({ children }: { children: React.ReactNode }) {
  return (
    <ScrollArea className="max-h-72 rounded-md border">
      <ul className="divide-y">{children}</ul>
    </ScrollArea>
  )
}

/**
 * One person: their name, their email, one more fact, their answer to the
 * event's question when they gave one, and a bin button.
 */
function PersonRow({
  name,
  email,
  detail,
  answer,
  onRemove,
}: {
  name: string
  email: string
  detail: string
  answer?: string
  onRemove: () => void
}) {
  return (
    <li className="flex items-center gap-2 px-3 py-2 text-sm">
      <div className="grid min-w-0 flex-1">
        <span className="truncate font-medium">{name}</span>
        {/* The second fact drops to its own line on a narrow screen rather
            than being cut off. */}
        <span className="flex min-w-0 flex-wrap gap-x-3 text-muted-foreground">
          <span className="min-w-0 truncate">{email}</span>
          <span>{detail}</span>
        </span>
        {answer ? <span className="min-w-0 break-words">{answer}</span> : null}
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label={`Remove ${name}`}
        onClick={onRemove}
      >
        <Trash2Icon className="size-4" />
      </Button>
    </li>
  )
}

/**
 * An event's Sign-ups card: whether it takes them, the seats, when they
 * close, the event's own question, who is coming, and who is waiting.
 *
 * The lines save with the event. Removing somebody, and adding somebody by
 * hand, happen at once. Offering a freed seat to the front of the queue is the
 * background pass's job, so it happens within fifteen seconds rather than on
 * this click.
 */
export function EventSignUpsFields({
  eventId,
  takesSignUps,
  seats,
  savedSeats,
  closeHours,
  question,
  questionRequired,
  savedQuestion,
  signUps,
  waitingList,
  seatsInvalid,
  seatsRow,
  onTakesSignUpsChange,
  onSeatsChange,
  onCloseHoursChange,
  onQuestionChange,
  onQuestionRequiredChange,
  onListsChange,
}: {
  eventId: string
  takesSignUps: boolean
  /** As typed. Empty means no limit. */
  seats: string
  /** The seats as saved, which the count is measured against. */
  savedSeats: number | null
  /** Hours before the start sign-ups close, or null for at the start. */
  closeHours: number | null
  /** The event's own question, as typed. Empty asks none. */
  question: string
  questionRequired: boolean
  /** The question as saved, which the answers in the list were given to. */
  savedQuestion: string
  signUps: EventSignUp[]
  /** Who is waiting for a seat, front of the queue first. */
  waitingList: EventWaitingPerson[]
  seatsInvalid: boolean
  /** Opens the Seats line from the words that say why nothing saves. */
  seatsRow?: { open: boolean; onOpenChange: (open: boolean) => void }
  onTakesSignUpsChange: (on: boolean) => void
  onSeatsChange: (typed: string) => void
  onCloseHoursChange: (hours: number | null) => void
  onQuestionChange: (question: string) => void
  onQuestionRequiredChange: (required: boolean) => void
  onListsChange: (lists: EventLists) => void
}) {
  const [removing, setRemoving] = React.useState<{ person: EventSignUp; waiting: boolean } | null>(null)
  const [busy, setBusy] = React.useState(false)
  /** Seats under offer. Nobody else can have one while the offer is open. */
  const heldSeats = waitingList.filter((person) => person.offerExpiresAt).length

  async function remove() {
    if (!removing) return
    dismissErrorToast()
    setBusy(true)
    try {
      onListsChange(
        await removeEventSignUp({ eventId, signUpId: removing.person.id })
      )
      setRemoving(null)
    } catch (error) {
      showErrorToast(getSignUpErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  const yesOrNo = [
    { value: "yes", label: "Yes" },
    { value: "no", label: "No" },
  ]
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <PropertyRows>
        <PropertyMenuRow
          icon={<TicketCheckIcon />}
          label="Take sign-ups"
          value={takesSignUps ? "Yes" : "No"}
          tip="No hides the sign-up box. Anybody already on the list stays on it."
          options={yesOrNo}
          selected={takesSignUps ? "yes" : "no"}
          onPick={(next) => onTakesSignUpsChange(next === "yes")}
        />
        {takesSignUps ? (
          <>
            <PropertyTextRow
              {...seatsRow}
              icon={<ArmchairIcon />}
              label="Seats"
              value={seats}
              shown={seatsInvalid ? "Not a number" : seats.trim() || "No limit"}
              tone={seatsInvalid ? "wrong" : seats.trim() ? "plain" : "empty"}
              tip="Leave empty for no limit. Lowering it below the number signed up takes nobody off the list; the page says Full until seats free up. Raising it offers the new seats to the waiting list."
              placeholder="No limit"
              inputMode="numeric"
              onType={onSeatsChange}
            />
            <PropertyMenuRow
              icon={<ClockIcon />}
              label="Closes"
              value={SIGN_UPS_CLOSE_CHOICES.find((choice) => choice.hours === closeHours)?.label ?? `${closeHours} hours before`}
              tip="By the site's own clock. After that the sign-up box says sign-ups have closed, and the waiting list stops offering seats."
              options={SIGN_UPS_CLOSE_CHOICES.map((choice) => ({ value: String(choice.hours), label: choice.label }))}
              selected={String(closeHours)}
              onPick={(next) => onCloseHoursChange(next === "null" ? null : Number(next))}
            />
            <PropertyTextRow
              icon={<MessageCircleQuestionIcon />}
              label="Question"
              value={question}
              tip="Shown under Email on the sign-up box. Leave empty to ask nothing more than a name and an email."
              placeholder="Any allergies?"
              maxLength={SIGN_UP_QUESTION_MAX}
              counted
              onType={onQuestionChange}
            />
            {question.trim() ? (
              <PropertyMenuRow
                icon={<CheckIcon />}
                label="Answer"
                value={questionRequired ? "Required" : "Can be left empty"}
                options={[
                  { value: "yes", label: "Required" },
                  { value: "no", label: "Can be left empty" },
                ]}
                selected={questionRequired ? "yes" : "no"}
                onPick={(next) => onQuestionRequiredChange(next === "yes")}
              />
            ) : null}
          </>
        ) : null}
      </PropertyRows>

      {takesSignUps || signUps.length ? (
        <div className="grid gap-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-sm font-medium">Who's coming</h3>
            <p className="text-sm text-muted-foreground">
              {takenLine(signUps.length, heldSeats, savedSeats)}
            </p>
          </div>
          {signUps.length ? (
            <PeopleList>
              {signUps.map((person) => (
                <PersonRow
                  key={person.id}
                  name={person.name}
                  email={person.email}
                  detail={formatDate(person.createdAt)}
                  answer={savedQuestion ? person.answer : ""}
                  onRemove={() => setRemoving({ person, waiting: false })}
                />
              ))}
            </PeopleList>
          ) : (
            <p className="text-sm text-muted-foreground">
              Nobody has signed up yet.
            </p>
          )}
          <AddPersonForm
            eventId={eventId}
            question={savedQuestion}
            onListsChange={onListsChange}
          />
        </div>
      ) : null}

      {waitingList.length ? (
        <div className="grid gap-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-sm font-medium">Waiting list</h3>
            <p className="text-sm text-muted-foreground">
              {waitingList.length === 1
                ? "1 person waiting"
                : `${waitingList.length} people waiting`}
            </p>
          </div>
          <PeopleList>
            {waitingList.map((person, index) => (
              <PersonRow
                key={person.id}
                name={person.name}
                email={person.email}
                detail={waitingLine(person, index + 1)}
                answer={savedQuestion ? person.answer : ""}
                onRemove={() => setRemoving({ person, waiting: true })}
              />
            ))}
          </PeopleList>
          <p className="text-sm text-muted-foreground">
            A freed seat is emailed to whoever is at the front. It is held for
            them for a day, or until two hours before the event starts,
            whichever comes first.
          </p>
        </div>
      ) : null}

      <QuestionDropdown
        open={removing !== null}
        onOpenChange={(open) => {
          if (!open) setRemoving(null)
        }}
        title={
          removing?.waiting
            ? "Take them off the waiting list?"
            : "Take them off the list?"
        }
        description={
          removing?.waiting
            ? `${removing.person.name} (${removing.person.email}) comes off the waiting list. Any seat being held for them is freed and offered to the next person.`
            : `${removing?.person.name} (${removing?.person.email}) is taken off the list and their seat is freed. They can sign up again while a seat is free.`
        }
        confirmLabel="Remove"
        loading={busy}
        onConfirm={() => void remove()}
      />
    </div>
  )
}

/**
 * "Add a person", for a booking taken by phone (task events/37, Part 6). The
 * name and email are both asked for, the same as the public box. On a full
 * event the server answers "full" and the admin picks what happens: add them
 * anyway over the limit, or put them on the waiting list.
 */
function AddPersonForm({
  eventId,
  question,
  onListsChange,
}: {
  eventId: string
  /** The saved question, so the answer box shows only when there is one. */
  question: string
  onListsChange: (lists: EventLists) => void
}) {
  const [open, setOpen] = React.useState(false)
  const [name, setName] = React.useState("")
  const [email, setEmail] = React.useState("")
  const [answer, setAnswer] = React.useState("")
  const [full, setFull] = React.useState(false)
  const [busy, setBusy] = React.useState(false)
  const problems = signUpProblems({ name, email }, "their")
  const needed = useNeededBoxes({
    "event-add-person-name": problems.name,
    "event-add-person-email": problems.email,
  })

  async function add(whenFull?: "over" | "waiting") {
    if (needed.refused()) return
    dismissErrorToast()
    setBusy(true)
    try {
      const result = await addEventSignUp({
        eventId,
        name,
        email,
        answer: question ? answer : undefined,
        whenFull,
      })
      if (result.state === "refused") {
        showErrorToast(result.problem)
      } else if (result.state === "full") {
        setFull(true)
      } else {
        onListsChange(result.lists)
        setName("")
        setEmail("")
        setAnswer("")
        needed.startAgain()
        setFull(false)
        setOpen(false)
      }
    } catch (error) {
      showErrorToast(getSignUpErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  const close = () => {
    setOpen(false)
    setFull(false)
    needed.startAgain()
  }

  return (
    <div>
      <Button type="button" variant="outline" onClick={() => setOpen(true)}>
        <PlusIcon className="size-4" />
        Add a person
      </Button>
      <FormDropdown
        open={open}
        title="Add a person"
        dirty={Boolean(name.trim() || email.trim() || answer.trim())}
        busy={busy}
        onSubmit={() => void add()}
        onClose={close}
        submitLabel="Add to the list"
        footer={
          full ? (
            <>
              <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void add("waiting")}>
                Put on the waiting list
              </Button>
              <Button type="button" size="sm" disabled={busy} onClick={() => void add("over")}>
                {busy ? <Loader2Icon className="size-4 animate-spin" /> : null}
                Add anyway
              </Button>
            </>
          ) : undefined
        }
      >
        <div className="grid gap-2">
          <FieldLabel htmlFor="event-add-person-name">Name</FieldLabel>
          <Input
            id="event-add-person-name"
            value={name}
            maxLength={SIGN_UP_NAME_MAX}
            disabled={busy}
            {...needed.mark("event-add-person-name")}
            onChange={(event) => {
              setName(event.target.value)
              setFull(false)
            }}
          />
          <BoxProblem id="event-add-person-name" words={needed.words("event-add-person-name")} />
        </div>
        <div className="grid gap-2">
          <FieldLabel htmlFor="event-add-person-email">Email</FieldLabel>
          <Input
            id="event-add-person-email"
            type="email"
            value={email}
            maxLength={SIGN_UP_EMAIL_MAX}
            disabled={busy}
            {...needed.mark("event-add-person-email")}
            onChange={(event) => {
              setEmail(event.target.value)
              setFull(false)
            }}
          />
          <BoxProblem id="event-add-person-email" words={needed.words("event-add-person-email")} />
        </div>
        {question ? (
          <div className="grid gap-2">
            <div className="flex items-center justify-between gap-2">
              <FieldLabel htmlFor="event-add-person-answer">{question}</FieldLabel>
              <CharacterCount value={answer} max={SIGN_UP_ANSWER_MAX} />
            </div>
            <Input
              id="event-add-person-answer"
              value={answer}
              maxLength={SIGN_UP_ANSWER_MAX}
              disabled={busy}
              onChange={(event) => setAnswer(event.target.value)}
            />
          </div>
        ) : null}
        {full ? (
          <p role="status" className="text-sm text-muted-foreground">
            Every seat is taken. Add them anyway, over the limit, or put them at the back of the waiting list.
          </p>
        ) : null}
      </FormDropdown>
    </div>
  )
}
