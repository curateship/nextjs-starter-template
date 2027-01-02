import * as React from "react"
import { Link, useNavigate } from "@tanstack/react-router"
import { Loader2Icon } from "lucide-react"

import { TrackerDateFields } from "@/components/city-tracker/tracker-date-fields"
import { FieldProblem } from "@/components/directory/public/field-problem"
import { filterChipClass } from "@/components/directory/public/filter-chip"
import { FormTextField } from "@/components/directory/public/form-text-field"
import { PhotoFileField } from "@/components/directory/public/photo-file-field"
import { OtherEmailNote } from "@/components/my-dashboard/other-email-note"
import { CharacterCount } from "@/components/shared/character-count"
import { HumanCheck, type HumanCheckHandle } from "@/components/shell/human-check"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { FieldLabel } from "@/components/ui/field-label"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { getTipErrorMessage, resendTipLink, sendTip, type SendATipForm as FormInfo } from "@/lib/api/city-tracker/tips"
import { TIP_EMAIL_MAX, TIP_WHAT_LABELS, TIP_WORDS_MAX } from "@/lib/city-tracker/send-a-tip"
import { isStillToCome, type TrackerDate } from "@/lib/city-tracker/tracker-date"
import {
  isUpcoming,
  TRACKER_ADDRESS_MAX,
  TRACKER_LINK_MAX,
  TRACKER_NAME_MAX,
  type TrackerStatus,
} from "@/lib/city-tracker/tracker-fields"
import { looksLikeEmail } from "@/lib/directory/submission-fields"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useKnownVisitor } from "@/lib/hooks/use-known-visitor"
import { useLeftBoxes } from "@/lib/hooks/use-left-boxes"
import { POST_PHOTO_TYPES, POST_TRAP, postPhotoProblem } from "@/lib/real-estate/post-a-property"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"

/** In the order they usually happen to a place. */
const WHATS: TrackerStatus[] = ["soon", "building", "open", "closed"]

const EMPTY = { name: "", address: "", link: "", words: "", contactEmail: "" }
type Boxes = typeof EMPTY
type Checked = "name" | "address" | "date" | "photoIsMine" | "contactEmail"

/**
 * Send a tip (task city-tracker/01, Part 12), for somebody with no account.
 * Nobody reads it until the link in the email is clicked, and nothing changes
 * on the site until an admin says so.
 */
export function SendATipForm({ form }: { form: FormInfo }) {
  const [what, setWhat] = React.useState<TrackerStatus>("soon")
  const [typed, setTyped] = React.useState<Boxes>(EMPTY)
  const me = useKnownVisitor((who) => setTyped((was) => ({ ...was, contactEmail: was.contactEmail || who.email })))
  // Undefined while a date is half typed.
  const [date, setDate] = React.useState<TrackerDate | null | undefined>(null)
  const [photo, setPhoto] = React.useState<File | null>(null)
  const [photoIsMine, setPhotoIsMine] = React.useState(false)
  const [trap, setTrap] = React.useState("")
  const [sending, setSending] = React.useState(false)
  const [sent, setSent] = React.useState(false)
  const [leaving, setLeaving] = React.useState(false)
  const humanCheck = React.useRef<HumanCheckHandle>(null)
  const navigate = useNavigate()
  const boxes = useLeftBoxes<Checked>()

  const email = typed.contactEmail.trim()
  const wrong: Partial<Record<Checked, string>> = {
    ...(typed.name.trim() ? {} : { name: "This one is needed." }),
    ...(typed.address.trim() ? {} : { address: "This one is needed. A street corner is enough." }),
    ...(date === undefined
      ? { date: "That is not a date yet." }
      : date && !isUpcoming({ status: what }) && isStillToCome(date, form.today)
        ? { date: "That day hasn't come yet." }
        : {}),
    ...(photo && !photoIsMine ? { photoIsMine: "Tick this, or take the photo off." } : {}),
    ...(!email
      ? { contactEmail: "This one is needed." }
      : looksLikeEmail(email)
        ? {}
        : { contactEmail: "That does not look like an email address." }),
  }
  const problems = boxes.shown(wrong)
  const dirty = photo !== null || date !== null || Object.values(typed).some(me.wrote)
  const leave = () => void navigate({ to: "/city-tracker", search: {} })
  const box = (name: keyof Boxes, max: number) => ({
    id: `tip-${name}`,
    max,
    value: typed[name],
    onChange: (words: string) => setTyped((was) => ({ ...was, [name]: words })),
    disabled: sending,
  })

  async function send() {
    dismissErrorToast()
    boxes.checkAll()
    // The reason is under the box, so the cursor goes there rather than a toast.
    const first = Object.keys(wrong)[0]
    if (first || date === undefined) {
      document.getElementById(`tip-${first}`)?.focus()
      return
    }
    setSending(true)
    try {
      const token = form.humanCheckSiteKey ? await humanCheck.current?.getToken() : undefined
      if (form.humanCheckSiteKey && !token) throw new Error("HUMAN_CHECK_FAILED")
      const answer = await sendTip({ ...typed, what, date, photo, photoIsMine, trap, humanCheckToken: token ?? undefined })
      if (answer.sent) {
        setSent(true)
        return
      }
      showErrorToast(answer.problem)
      // Each answer is good once, so a second try needs a fresh one.
      humanCheck.current?.reset()
    } catch (error) {
      showErrorToast(getTipErrorMessage(error))
      humanCheck.current?.reset()
    } finally {
      setSending(false)
    }
  }

  if (sent) return <CheckYourEmail email={email} name={typed.name.trim()} />

  return (
    <form
      className="relative grid gap-2 md:gap-3"
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        void send()
      }}
    >
      {/* A box no person sees or reaches. A bot fills every box it finds, and
          the server throws away anything that arrives with this one filled. */}
      <div aria-hidden="true" className="pointer-events-none absolute -left-[9999px] size-px overflow-hidden">
        <label htmlFor="tip-trap">Leave this empty</label>
        <input
          id="tip-trap"
          name={POST_TRAP}
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={trap}
          onChange={(event) => setTrap(event.target.value)}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle as="h2">The place</CardTitle>
          <CardDescription>Somebody reads every tip before anything changes on {form.siteName}.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 pb-1">
          <div className="grid gap-2">
            <span id="tip-what" className="text-sm font-medium">
              What happened
            </span>
            <div role="radiogroup" aria-labelledby="tip-what" className="flex flex-wrap gap-2">
              {WHATS.map((each) => (
                <button
                  key={each}
                  type="button"
                  role="radio"
                  aria-checked={each === what}
                  disabled={sending}
                  onClick={() => setWhat(each)}
                  className={filterChipClass(each === what)}
                >
                  {TIP_WHAT_LABELS[each]}
                </button>
              ))}
            </div>
          </div>
          <FormTextField {...box("name", TRACKER_NAME_MAX)} label="Name of the place" problem={problems.name} onBlur={() => boxes.leave("name")} />
          <FormTextField
            {...box("address", TRACKER_ADDRESS_MAX)}
            label="Where it is"
            placeholder="An address or a street corner"
            problem={problems.address}
            onBlur={() => boxes.leave("address")}
          />
          <div className="relative grid gap-2">
            <FieldLabel htmlFor="tip-date">{isUpcoming({ status: what }) ? "When it opens" : `When it ${what === "open" ? "opened" : "closed"}`} (optional)</FieldLabel>
            <TrackerDateFields
              id="tip-date"
              value={null}
              today={form.today}
              none="Not sure"
              disabled={sending}
              invalid={Boolean(problems.date)}
              onChange={(next) => {
                setDate(next)
                boxes.leave("date")
              }}
            />
            <FieldProblem id="tip-date" problem={problems.date ?? null} />
          </div>
          <FormTextField
            {...box("link", TRACKER_LINK_MAX)}
            label="A web link (optional)"
            hint="A news story, or the place's own site."
            type="url"
            placeholder="https://"
          />
          <div className="grid gap-2">
            <div className="flex items-center justify-between gap-2">
              <FieldLabel htmlFor="tip-words">Anything else (optional)</FieldLabel>
              <CharacterCount value={typed.words} max={TIP_WORDS_MAX} />
            </div>
            <Textarea
              id="tip-words"
              rows={3}
              maxLength={TIP_WORDS_MAX}
              value={typed.words}
              disabled={sending}
              onChange={(event) => setTyped((was) => ({ ...was, words: event.target.value }))}
            />
          </div>
          {form.photosAllowed ? (
            <PhotoFileField
              id="tip-photo"
              hint="A JPG, PNG or WebP picture of the place, up to 5 MB."
              types={POST_PHOTO_TYPES}
              check={postPhotoProblem}
              photo={photo}
              disabled={sending}
              onChange={(next) => {
                setPhoto(next)
                setPhotoIsMine(false)
              }}
            />
          ) : null}
          {photo ? (
            <div className="relative grid gap-2">
              <div className="flex items-center gap-2">
                <Checkbox
                  id="tip-photoIsMine"
                  checked={photoIsMine}
                  disabled={sending}
                  aria-invalid={problems.photoIsMine ? true : undefined}
                  aria-describedby={problems.photoIsMine ? "tip-photoIsMine-problem" : undefined}
                  onCheckedChange={(next) => setPhotoIsMine(next === true)}
                />
                <Label htmlFor="tip-photoIsMine" className="font-normal">
                  This photo is mine
                </Label>
              </div>
              <FieldProblem id="tip-photoIsMine" problem={problems.photoIsMine ?? null} />
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle as="h2">Your email</CardTitle>
          <CardDescription>We send a link to it, and tell you whether your tip was used. It is never shown on the site.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 pb-1">
          <FormTextField
            {...box("contactEmail", TIP_EMAIL_MAX)}
            label="Email"
            type="email"
            autoComplete="email"
            problem={problems.contactEmail}
            onBlur={() => boxes.leave("contactEmail")}
          />
          <OtherEmailNote who={me} email={typed.contactEmail} />
        </CardContent>
      </Card>

      <HumanCheck ref={humanCheck} siteKey={form.humanCheckSiteKey} />
      <div className="flex items-center gap-2">
        {/* Stays enabled while empty: the boxes say what is missing when it is clicked. */}
        <Button type="submit" disabled={sending}>
          {sending ? <Loader2Icon className="animate-spin" aria-hidden="true" /> : null}
          Send the tip
        </Button>
        <Button type="button" variant="ghost" disabled={sending} onClick={() => (dirty ? setLeaving(true) : leave())}>
          Cancel
        </Button>
      </div>
      <ConfirmDialog
        open={leaving}
        onOpenChange={setLeaving}
        title="Leave this form?"
        description={photo ? "What you typed and the photo you picked are not kept." : "What you typed is not kept."}
        confirmLabel="Leave"
        cancelLabel="Keep editing"
        onConfirm={leave}
      />
    </form>
  )
}

/** After Send: where the link went, and a way to have it sent again. The link before then stops working. */
function CheckYourEmail({ email, name }: { email: string; name: string }) {
  const [sentAgain, setSentAgain] = React.useState(false)
  const [run, busy] = useAsyncAction(() => "The email could not be sent. Please try again.")
  const resend = () =>
    void run(async () => {
      setSentAgain(false)
      const answer = await resendTipLink({ email, name })
      if (answer.sent) setSentAgain(true)
      else showErrorToast(answer.problem)
    })
  return (
    <Card>
      <CardHeader>
        <CardTitle as="h2">Check your email</CardTitle>
        <CardDescription>
          We sent a link to {email}. Nobody reads your tip about {name} until you click it.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" disabled={busy} onClick={resend}>
          {busy ? <Loader2Icon className="animate-spin" aria-hidden="true" /> : null}
          Send it again
        </Button>
        <Button asChild variant="ghost">
          <Link to="/city-tracker" search={{}}>
            Back to City tracker
          </Link>
        </Button>
        <p role="status" className="basis-full text-sm text-muted-foreground">
          {sentAgain ? `Sent again to ${email}. Use the link in the newest email.` : null}
        </p>
      </CardContent>
    </Card>
  )
}
