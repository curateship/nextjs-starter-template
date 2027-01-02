import * as React from "react"
import { useRouter } from "@tanstack/react-router"
import { Loader2Icon } from "lucide-react"

import { FieldProblem } from "@/components/directory/public/field-problem"
import { HumanCheck, type HumanCheckHandle } from "@/components/shell/human-check"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { FieldLabel } from "@/components/ui/field-label"
import { FormDialog } from "@/components/ui/form-dialog"
import { Input } from "@/components/ui/input"
import { bookViewingTime } from "@/lib/api/real-estate/visitor-forms"
import { useKnownVisitor } from "@/lib/hooks/use-known-visitor"
import { useLastValue } from "@/lib/hooks/use-last-value"
import {
  ENQUIRY_EMAIL_MAX,
  ENQUIRY_KEEP_DAYS,
  ENQUIRY_NAME_MAX,
  getEnquiryErrorMessage,
  isOneEmail,
} from "@/lib/real-estate/enquiry-fields"
import { viewingDays, type PublicViewingTime } from "@/lib/real-estate/real-estate-times"
import { useLeftBoxes } from "@/lib/hooks/use-left-boxes"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"

const EMPTY = { name: "", email: "" }
type Box = keyof typeof EMPTY

function bookingProblems(values: typeof EMPTY): Partial<Record<Box, string>> {
  return {
    ...(values.name.trim() ? {} : { name: "Add your name." }),
    ...(isOneEmail(values.email) ? {} : { email: "Add an email the confirmation can go to." }),
  }
}

/**
 * "Book a viewing" beside a property that has viewing times to come (task
 * real-estate/01, Part 36). Each day is written once with its times under it,
 * and a button read aloud still says both. A click asks for a name and an email.
 * Both sides are emailed, and the visitor's email has the link that cancels
 * it. A time with no place left says Taken and is not a button.
 */
export function BookViewing({
  propertyTitle,
  times,
  humanCheckSiteKey,
}: {
  propertyTitle: string
  times: PublicViewingTime[]
  humanCheckSiteKey: string | null
}) {
  const router = useRouter()
  const [picked, setPicked] = React.useState<PublicViewingTime | null>(null)
  // Held through the window's closing fade, so its words stay.
  const lastPicked = useLastValue(picked)
  /** The time just booked, in its own words, kept after the list has read again. */
  const [booked, setBooked] = React.useState("")
  const [values, setValues] = React.useState(EMPTY)
  const me = useKnownVisitor(({ name, email }) =>
    setValues((was) => ({ ...was, name: was.name || name, email: was.email || email })),
    picked
  )
  const boxes = useLeftBoxes<Box>()
  const [sending, setSending] = React.useState(false)
  const humanCheck = React.useRef<HumanCheckHandle>(null)

  const problems = boxes.shown(bookingProblems(values))
  const box = (name: Box) => ({
    id: `viewing-${name}`,
    value: values[name],
    disabled: sending,
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
      const { value } = event.target
      setValues((was) => ({ ...was, [name]: value }))
    },
    onBlur: () => boxes.leave(name),
    "aria-invalid": Boolean(problems[name]),
    "aria-describedby": problems[name] ? `viewing-${name}-problem` : undefined,
  })
  /** The window starts empty each time it opens, as every form in a window does. */
  const close = () => {
    setPicked(null)
    setValues(EMPTY)
    boxes.startAgain()
  }

  async function book() {
    if (!picked) return
    dismissErrorToast()
    boxes.checkAll()
    const wrong = Object.keys(bookingProblems(values))[0]
    if (wrong) return document.getElementById(`viewing-${wrong}`)?.focus()
    setSending(true)
    try {
      const token = humanCheckSiteKey ? await humanCheck.current?.getToken() : undefined
      if (humanCheckSiteKey && !token) throw new Error("HUMAN_CHECK_FAILED")
      const answer = await bookViewingTime({ ...values, timeId: picked.id, humanCheckToken: token ?? undefined })
      if (answer.booked) {
        setBooked(picked.text)
        close()
      } else {
        // The boxes were checked before sending, so what comes back is about the time itself.
        if (answer.problem) showErrorToast(answer.problem)
        humanCheck.current?.reset()
      }
      // Either way the list is read again: the time may have just been taken.
      await router.invalidate()
    } catch (error) {
      showErrorToast(getEnquiryErrorMessage(error))
      humanCheck.current?.reset()
    } finally {
      setSending(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Book a viewing</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3">
        {booked ? (
          <p role="status" className="rounded-lg border bg-muted/50 p-3 text-sm">
            You booked {booked}. We emailed you a link to cancel it.
          </p>
        ) : null}
        <ul className="grid gap-3">
          {viewingDays(times).map(({ day, times: onDay }) => (
            <li key={day} className="grid gap-2">
              <p className="text-sm font-medium">{day}</p>
              <ul className="flex flex-wrap gap-2">
                {onDay.map((time) => (
                  <li key={time.id}>
                    {time.taken ? (
                      <Badge variant="outline" className="h-8 px-3 text-sm font-normal text-muted-foreground">
                        <span className="sr-only">{day}, </span>
                        {time.clock} · Taken
                      </Badge>
                    ) : (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        aria-label={time.text}
                        onClick={() => setPicked(time)}
                      >
                        {time.clock}
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
        <p className="text-xs text-muted-foreground">Click a time to book it. Each one says how long it runs before you confirm.</p>
      </CardContent>
      <FormDialog open={picked !== null} dirty={me.wrote(values.name) || me.wrote(values.email)} busy={sending} onClose={close}>
        {(requestClose) => (
          <DialogContent variant="admin" className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>Book a viewing</DialogTitle>
              <DialogDescription>
                {propertyTitle}, {lastPicked?.text}, for {lastPicked?.minutes} minutes.
              </DialogDescription>
            </DialogHeader>
            <form
              className="flex min-h-0 flex-1 flex-col"
              noValidate
              onSubmit={(event) => {
                event.preventDefault()
                void book()
              }}
            >
              <DialogBody>
                <Card size="sm">
                  <CardContent className="grid gap-4">
                    <div className="relative grid gap-2">
                      <FieldLabel htmlFor="viewing-name">Name</FieldLabel>
                      <Input {...box("name")} autoComplete="name" maxLength={ENQUIRY_NAME_MAX} />
                      <FieldProblem id="viewing-name" problem={problems.name ?? null} />
                    </div>
                    <div className="relative grid gap-2">
                      <FieldLabel htmlFor="viewing-email">Email</FieldLabel>
                      <Input {...box("email")} type="email" autoComplete="email" maxLength={ENQUIRY_EMAIL_MAX} />
                      <FieldProblem id="viewing-email" problem={problems.email ?? null} />
                    </div>
                    <HumanCheck ref={humanCheck} siteKey={humanCheckSiteKey} />
                    <p className="text-xs text-muted-foreground">
                      Your name and email go to whoever posted this property and to this site's admins, so they know who is
                      coming. They are deleted {ENQUIRY_KEEP_DAYS} days after the property comes off the site.
                    </p>
                  </CardContent>
                </Card>
              </DialogBody>
              <DialogFooter>
                <Button type="button" variant="outline" disabled={sending} onClick={requestClose}>
                  Cancel
                </Button>
                <Button type="submit" disabled={sending}>
                  {sending ? <Loader2Icon className="animate-spin" aria-hidden="true" /> : null}
                  Book this time
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        )}
      </FormDialog>
    </Card>
  )
}
