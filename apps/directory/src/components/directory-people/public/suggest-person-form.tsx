import * as React from "react"
import { Link, useNavigate } from "@tanstack/react-router"
import { Loader2Icon } from "lucide-react"

import { DirectorySuggestionList, useDirectorySuggestions } from "@/components/directory/public/directory-suggestions"
import { FieldProblem } from "@/components/directory/public/field-problem"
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
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  getSuggestPersonErrorMessage,
  resendSuggestPersonLink,
  suggestPerson,
  type SuggestPersonForm as FormInfo,
} from "@/lib/api/directory-people/suggestions"
import { looksLikeEmail } from "@/lib/directory/submission-fields"
import {
  PERSON_EMAIL_MAX,
  PERSON_LINK_MAX,
  PERSON_NAME_MAX,
  PERSON_PHONE_MAX,
  PERSON_PLACE_ADDRESS_MAX,
  PERSON_PLACE_NAME_MAX,
  PERSON_TAGLINE_MAX,
  personName,
} from "@/lib/directory-people/person-fields"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useKnownVisitor } from "@/lib/hooks/use-known-visitor"
import { useLeftBoxes } from "@/lib/hooks/use-left-boxes"
import { POST_PHOTO_TYPES, POST_TRAP, postPhotoProblem } from "@/lib/real-estate/post-a-property"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"

const EMPTY = {
  firstName: "",
  lastName: "",
  roleId: "",
  placeName: "",
  listingSlug: "",
  placeAddress: "",
  website: "",
  tagline: "",
  phone: "",
  contactEmail: "",
}
type Boxes = typeof EMPTY

/**
 * Suggest a person (task people/01, Part 52), for somebody with no account.
 * "This is me" asks for a photo and a phone too, because only somebody's own
 * say-so puts those on a page. Nobody reads it until the link in the email is
 * opened.
 */
export function SuggestPersonForm({ form }: { form: FormInfo }) {
  const [typed, setTyped] = React.useState<Boxes>(EMPTY)
  const me = useKnownVisitor((who) => setTyped((was) => ({ ...was, contactEmail: was.contactEmail || who.email })))
  const [thisIsMe, setThisIsMe] = React.useState(false)
  const [photo, setPhoto] = React.useState<File | null>(null)
  const [trap, setTrap] = React.useState("")
  const [sending, setSending] = React.useState(false)
  const [sent, setSent] = React.useState(false)
  const [leaving, setLeaving] = React.useState(false)
  const humanCheck = React.useRef<HumanCheckHandle>(null)
  const navigate = useNavigate()
  const boxes = useLeftBoxes<"firstName" | "roleId" | "contactEmail">()

  const set = (box: keyof Boxes) => (words: string) => setTyped((was) => ({ ...was, [box]: words }))
  const email = typed.contactEmail.trim()
  const wrong: Partial<Record<"firstName" | "roleId" | "contactEmail", string>> = {
    ...(personName(typed) ? {} : { firstName: "A first or last name is needed." }),
    ...(typed.roleId ? {} : { roleId: "This one is needed." }),
    ...(!email
      ? { contactEmail: "This one is needed." }
      : looksLikeEmail(email)
        ? {}
        : { contactEmail: "That does not look like an email address." }),
  }
  const problems = boxes.shown(wrong)
  const dirty = thisIsMe || photo !== null || Object.values(typed).some(me.wrote)
  const leave = () => void navigate({ to: "/people" })
  const box = (name: keyof Boxes, max: number) => ({
    id: `suggest-person-${name}`,
    max,
    value: typed[name],
    onChange: set(name),
    disabled: sending,
  })

  async function send() {
    dismissErrorToast()
    boxes.checkAll()
    // The reason is under the box, so the cursor goes there rather than a toast.
    const first = Object.keys(wrong)[0]
    if (first) {
      document.getElementById(`suggest-person-${first}`)?.focus()
      return
    }
    setSending(true)
    try {
      const token = form.humanCheckSiteKey ? await humanCheck.current?.getToken() : undefined
      if (form.humanCheckSiteKey && !token) throw new Error("HUMAN_CHECK_FAILED")
      const answer = await suggestPerson({
        ...typed,
        thisIsMe,
        // What only "This is me" asks for goes only with it, even if the tick came off after typing.
        phone: thisIsMe ? typed.phone : "",
        photo: thisIsMe ? photo : null,
        trap,
        humanCheckToken: token ?? undefined,
      })
      if (answer.sent) {
        setSent(true)
        return
      }
      showErrorToast(answer.problem)
      // Each answer is good once, so a second try needs a fresh one.
      humanCheck.current?.reset()
    } catch (error) {
      showErrorToast(getSuggestPersonErrorMessage(error))
      humanCheck.current?.reset()
    } finally {
      setSending(false)
    }
  }

  if (sent) return <CheckYourEmail email={email} name={personName(typed)} siteName={form.siteName} thisIsMe={thisIsMe} />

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
        <label htmlFor="suggest-person-trap">Leave this empty</label>
        <input
          id="suggest-person-trap"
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
          <CardTitle as="h2">{thisIsMe ? "About you" : "About them"}</CardTitle>
          <CardDescription>Somebody reads every one before it appears on {form.siteName}.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 pb-1">
          <div className="flex items-center gap-2">
            <Checkbox
              id="suggest-person-me"
              checked={thisIsMe}
              disabled={sending}
              onCheckedChange={(next) => setThisIsMe(next === true)}
            />
            <Label htmlFor="suggest-person-me" className="font-normal">
              This is me
            </Label>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormTextField
              {...box("firstName", PERSON_NAME_MAX)}
              label="First name"
              autoComplete={thisIsMe ? "given-name" : "off"}
              problem={problems.firstName}
              onBlur={() => boxes.leave("firstName")}
            />
            <FormTextField
              {...box("lastName", PERSON_NAME_MAX)}
              label="Last name"
              autoComplete={thisIsMe ? "family-name" : "off"}
            />
          </div>
          <div className="relative grid gap-2">
            <FieldLabel htmlFor="suggest-person-roleId">{thisIsMe ? "What you do" : "What they do"}</FieldLabel>
            <Select value={typed.roleId} disabled={sending} onValueChange={set("roleId")}>
              <SelectTrigger
                id="suggest-person-roleId"
                className="w-full sm:w-fit"
                aria-invalid={problems.roleId ? true : undefined}
                aria-describedby={problems.roleId ? "suggest-person-roleId-problem" : undefined}
              >
                <SelectValue placeholder="Pick one" />
              </SelectTrigger>
              <SelectContent>
                {form.roles.map((role) => (
                  <SelectItem key={role.id} value={role.id}>
                    {role.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FieldProblem id="suggest-person-roleId" problem={problems.roleId ?? null} />
          </div>
          <PlaceBoxes
            label={thisIsMe ? "Where you work (optional)" : "Where they work (optional)"}
            typed={typed}
            listingsOpen={form.listingsOpen}
            disabled={sending}
            onChange={(patch) => setTyped((was) => ({ ...was, ...patch }))}
          />
          <FormTextField {...box("website", PERSON_LINK_MAX)} label="Website (optional)" type="url" placeholder="https://" />
          <FormTextField
            {...box("tagline", PERSON_TAGLINE_MAX)}
            label={thisIsMe ? "One line about you (optional)" : "One line about them (optional)"}
            hint="It shows under the name, such as “Family dentist who loves nervous patients”."
          />
        </CardContent>
      </Card>

      {thisIsMe ? (
        <Card>
          <CardHeader>
            <CardTitle as="h2">For your page</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 pb-1">
            {form.photosAllowed ? (
              <PhotoFileField
                id="suggest-person-photo"
                hint="A JPG, PNG or WebP picture of you, up to 5 MB."
                types={POST_PHOTO_TYPES}
                check={postPhotoProblem}
                photo={photo}
                disabled={sending}
                onChange={setPhoto}
              />
            ) : null}
            <FormTextField
              {...box("phone", PERSON_PHONE_MAX)}
              label="Phone (optional)"
              hint="It shows on your page, so leave it empty to keep it private."
              type="tel"
              autoComplete="tel"
            />
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle as="h2">Your email</CardTitle>
          <CardDescription>
            {thisIsMe
              ? "We send a link to it, and use the same address to give you the page. It is never shown on the site."
              : "We send a link to it, and the answer. It is never shown on the site, or to the person you are suggesting."}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 pb-1">
          <FormTextField
            {...box("contactEmail", PERSON_EMAIL_MAX)}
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
          Send it in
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

/** Where they work: one of the site's listings picked from the list under the box, or any place typed. */
function PlaceBoxes({
  label,
  typed,
  listingsOpen,
  disabled,
  onChange,
}: {
  label: string
  typed: Boxes
  listingsOpen: boolean
  disabled: boolean
  onChange: (patch: Partial<Boxes>) => void
}) {
  const picked = Boolean(typed.listingSlug)
  const suggestions = useDirectorySuggestions({
    text: typed.placeName,
    kinds: ["listing"],
    enabled: listingsOpen && !picked,
    onPick: (listing) => onChange({ placeName: listing.title, listingSlug: listing.slug, placeAddress: "" }),
  })
  return (
    <>
      <div className="grid gap-2">
        <div className="relative grid gap-2">
          <div className="flex items-center justify-between gap-2">
            <FieldLabel
              htmlFor="suggest-person-placeName"
              hint={listingsOpen ? "Start typing to pick the place from this site's listings, or type any place." : undefined}
            >
              {label}
            </FieldLabel>
            <CharacterCount value={typed.placeName} max={PERSON_PLACE_NAME_MAX} />
          </div>
          <Input
            id="suggest-person-placeName"
            maxLength={PERSON_PLACE_NAME_MAX}
            value={typed.placeName}
            disabled={disabled || picked}
            {...suggestions.inputProps}
            onChange={(event) => onChange({ placeName: event.target.value })}
          />
          <DirectorySuggestionList box={suggestions} label="Places on this site" />
        </div>
        {picked ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-muted-foreground">Picked from this site's listings, so its address comes with it.</p>
            <Button type="button" variant="outline" disabled={disabled} onClick={() => onChange({ listingSlug: "" })}>
              Type a place instead
            </Button>
          </div>
        ) : null}
      </div>
      {/* An address belongs to a typed place, so it waits for one. */}
      {typed.placeName.trim() && !picked ? (
        <FormTextField
          id="suggest-person-placeAddress"
          label="Its address (optional)"
          max={PERSON_PLACE_ADDRESS_MAX}
          value={typed.placeAddress}
          disabled={disabled}
          onChange={(placeAddress) => onChange({ placeAddress })}
        />
      ) : null}
    </>
  )
}

/** After Send: where the link went, and a way to have it sent again. The link before then stops working. */
function CheckYourEmail({ email, name, siteName, thisIsMe }: { email: string; name: string; siteName: string; thisIsMe: boolean }) {
  const [sentAgain, setSentAgain] = React.useState(false)
  const [run, busy] = useAsyncAction(() => "The email could not be sent. Please try again.")
  const resend = () =>
    void run(async () => {
      setSentAgain(false)
      const answer = await resendSuggestPersonLink({ email, name })
      if (answer.sent) setSentAgain(true)
      else showErrorToast(answer.problem)
    })
  return (
    <Card>
      <CardHeader>
        <CardTitle as="h2">Check your email</CardTitle>
        <CardDescription>
          We sent a link to {email}. Click it and {thisIsMe ? "your details go" : `what you sent about ${name} goes`} to {siteName} to be looked
          at. Until then nobody sees it.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" disabled={busy} onClick={resend}>
          {busy ? <Loader2Icon className="animate-spin" aria-hidden="true" /> : null}
          Send it again
        </Button>
        <Button asChild variant="ghost">
          <Link to="/people">Back to People</Link>
        </Button>
        <p role="status" className="basis-full text-sm text-muted-foreground">
          {sentAgain ? `Sent again to ${email}. Use the link in the newest email.` : null}
        </p>
      </CardContent>
    </Card>
  )
}
