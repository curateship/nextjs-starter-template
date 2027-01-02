import * as React from "react"
import { Link, useNavigate } from "@tanstack/react-router"
import { ImagePlusIcon, Loader2Icon, XIcon } from "lucide-react"

import { RealEstateTextField, RealEstateTick } from "@/components/real-estate/real-estate-form-fields"
import { PosterCard, RealEstatePosterCards } from "@/components/real-estate/real-estate-poster-cards"
import { HumanCheck, type HumanCheckHandle } from "@/components/shell/human-check"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import {
  getPostPropertyErrorMessage,
  postProperty,
  resendPropertyConfirm,
  type PostPropertyForm as FormInfo,
} from "@/lib/api/real-estate/posting"
import { formCustomValues } from "@/lib/directory/custom-fields"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useKnownVisitor } from "@/lib/hooks/use-known-visitor"
import { keepPickedFiles } from "@/lib/real-estate/picked-files"
import {
  CONFIRM_DAYS,
  POST_PHOTO_TYPES,
  POST_PHOTOS_MAX,
  POST_TRAP,
  postPhotoProblem,
} from "@/lib/real-estate/post-a-property"
import { firstOwnerBox, ownerFormProblems, readPosterDraft } from "@/lib/real-estate/poster-problems"
import { realEstateDraft, type RealEstateDraft } from "@/lib/real-estate/real-estate-draft"
import {
  DEALS,
  emptyRealEstateDetails,
  REAL_ESTATE_EMAIL_MAX,
  REAL_ESTATE_POSTER_NAME_MAX,
} from "@/lib/real-estate/real-estate-fields"
import { postingTermsWords } from "@/lib/real-estate/real-estate-settings"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"

/**
 * The Post a property page's form (task real-estate/01, Part 13), for an
 * owner or a landlord with no account. The property's own cards are the ones
 * an agent fills in. What differs is here: photos sent as files, because the
 * media library needs an account, the poster's name and email, and the tick
 * that says the property is theirs.
 *
 * Sending it does not reach the admin yet. The poster confirms their email
 * first, from a link the site sends them.
 */
export function PostPropertyForm({ form }: { form: FormInfo }) {
  const deals = DEALS.filter((deal) => form.terms[deal].kind === "pays")
  const [start] = React.useState<RealEstateDraft>(() => ({
    ...realEstateDraft({ ...emptyRealEstateDetails(), deal: deals[0] ?? "sale" }),
    customValues: formCustomValues(form.sections, {}),
  }))
  const [draft, setDraft] = React.useState(start)
  const [name, setName] = React.useState("")
  const [email, setEmail] = React.useState("")
  const me = useKnownVisitor((who) => {
    setName((was) => was || who.name)
    setEmail((was) => was || who.email)
  })
  const [owns, setOwns] = React.useState(false)
  const [photos, setPhotos] = React.useState<File[]>([])
  const [trap, setTrap] = React.useState("")
  const [tried, setTried] = React.useState(false)
  const [sending, setSending] = React.useState(false)
  const [sentTo, setSentTo] = React.useState<string | null>(null)
  const [leaving, setLeaving] = React.useState(false)
  const navigate = useNavigate()
  const humanCheck = React.useRef<HumanCheckHandle>(null)

  const update = (patch: Partial<RealEstateDraft>) => setDraft((current) => ({ ...current, ...patch }))
  const problems = ownerFormProblems(draft, { name, email, owns, tried })
  const dirty = photos.length > 0 || owns || me.wrote(name) || me.wrote(email) || JSON.stringify(draft) !== JSON.stringify(start)
  const leave = () => void navigate({ to: "/real-estate", search: {} })

  async function send() {
    dismissErrorToast()
    setTried(true)
    // The reason is under the box, so the cursor goes there rather than a toast.
    const wrong = firstOwnerBox(ownerFormProblems(draft, { name, email, owns, tried: true }))
    if (wrong) {
      document.getElementById(`post-property-${wrong}`)?.focus()
      return
    }
    const { details } = readPosterDraft(draft, false)
    if (!details) return
    setSending(true)
    try {
      const token = form.humanCheckSiteKey ? await humanCheck.current?.getToken() : undefined
      if (form.humanCheckSiteKey && !token) throw new Error("HUMAN_CHECK_FAILED")
      const answer = await postProperty({
        details,
        posterName: name,
        posterEmail: email,
        owns,
        photos,
        trap,
        humanCheckToken: token ?? undefined,
      })
      if (answer.sent) {
        setSentTo(answer.email)
        return
      }
      showErrorToast(answer.problem)
      // Each answer is good once, so a second try needs a fresh one.
      humanCheck.current?.reset()
    } catch (error) {
      showErrorToast(getPostPropertyErrorMessage(error))
      humanCheck.current?.reset()
    } finally {
      setSending(false)
    }
  }

  if (sentTo !== null) return <CheckYourEmail email={sentTo} title={draft.title.trim()} siteName={form.siteName} />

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
        <label htmlFor="post-property-trap">Leave this empty</label>
        <input
          id="post-property-trap"
          name={POST_TRAP}
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={trap}
          onChange={(event) => setTrap(event.target.value)}
        />
      </div>

      <RealEstatePosterCards
        idPrefix="post-property"
        draft={draft}
        update={update}
        kinds={form.kinds}
        neighbourhoods={form.neighbourhoods}
        sections={form.sections}
        disabled={sending}
        problems={problems}
        deals={deals}
        photos={form.photosAllowed ? <PhotoFiles photos={photos} disabled={sending} onChange={setPhotos} /> : null}
      >
        <PosterCard title="About you">
          <RealEstateTextField
            id="post-property-name"
            label="Your name"
            hint="It shows on the property's page as who listed it."
            autoComplete="name"
            maxLength={REAL_ESTATE_POSTER_NAME_MAX}
            value={name}
            problem={problems.name}
            disabled={sending}
            onChange={setName}
          />
          <RealEstateTextField
            id="post-property-email"
            label="Your email"
            hint="Visitors never see it. Their questions about the property are sent to it, and so is everything from us."
            type="email"
            autoComplete="email"
            inputMode="email"
            maxLength={REAL_ESTATE_EMAIL_MAX}
            value={email}
            problem={problems.email}
            disabled={sending}
            onChange={setEmail}
          />
          <RealEstateTick
            id="post-property-owns"
            label="I own this property, or I am its landlord."
            checked={owns}
            problem={problems.owns}
            disabled={sending}
            onChange={setOwns}
          />
          <p className="text-sm text-muted-foreground">
            An agent or a brokerage claims their listing on {form.siteName} instead, and posts from their dashboard.
          </p>
        </PosterCard>
      </RealEstatePosterCards>

      <HumanCheck ref={humanCheck} siteKey={form.humanCheckSiteKey} />
      <p className="text-sm text-muted-foreground" role="status">
        {postingTermsWords(form.terms[draft.deal], draft.deal)}
      </p>
      <div className="flex items-center gap-2">
        {/* Stays enabled while empty: the boxes say what is missing when it is clicked. */}
        <Button type="submit" disabled={sending}>
          {sending ? <Loader2Icon className="animate-spin" aria-hidden="true" /> : null}
          Send property
        </Button>
        <Button type="button" variant="ghost" disabled={sending} onClick={() => (dirty ? setLeaving(true) : leave())}>
          Cancel
        </Button>
      </div>
      <ConfirmDialog
        open={leaving}
        onOpenChange={setLeaving}
        title="Leave this form?"
        description={
          photos.length
            ? "What you typed and the photos you picked are not kept."
            : "What you typed is not kept."
        }
        confirmLabel="Leave"
        cancelLabel="Keep editing"
        onConfirm={leave}
      />
    </form>
  )
}

/**
 * After Send: where the link went, and a way to have it sent again. Sending
 * it again makes a new link, and the one before stops working.
 */
function CheckYourEmail({ email, title, siteName }: { email: string; title: string; siteName: string }) {
  const [sentAgain, setSentAgain] = React.useState(false)
  const [run, busy] = useAsyncAction(() => "The email could not be sent. Please try again.")
  const resend = () =>
    void run(async () => {
      setSentAgain(false)
      const answer = await resendPropertyConfirm({ email, title })
      if (answer.sent) setSentAgain(true)
      else showErrorToast(answer.problem)
    })
  return (
    <Card>
      <CardHeader>
        <CardTitle as="h2">Check your email</CardTitle>
        <CardDescription>
          We sent a link to {email}. Open it to confirm your address, and {title} goes to {siteName}'s admin, who reads
          each property before it goes up. The link works for {CONFIRM_DAYS} days.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" disabled={busy} onClick={resend}>
          {busy ? <Loader2Icon className="animate-spin" aria-hidden="true" /> : null}
          Send it again
        </Button>
        <Button asChild variant="ghost">
          <Link to="/real-estate" search={{}}>
            Back to Real estate
          </Link>
        </Button>
        <p role="status" className="basis-full text-sm text-muted-foreground">
          {sentAgain ? `Sent again to ${email}. Use the link in the newest email.` : null}
        </p>
      </CardContent>
    </Card>
  )
}

/**
 * The photos, kept in the browser until Send and sent with the answers. The
 * first one is the property's main photo.
 */
function PhotoFiles({
  photos,
  disabled,
  onChange,
}: {
  photos: File[]
  disabled: boolean
  onChange: (photos: File[]) => void
}) {
  const input = React.useRef<HTMLInputElement>(null)
  // Worked out from the photos, and let go of when they change or the form
  // goes, so a picked picture never stays held in the browser's memory.
  const previews = React.useMemo(() => photos.map((photo) => URL.createObjectURL(photo)), [photos])
  React.useEffect(
    () => () => {
      for (const preview of previews) URL.revokeObjectURL(preview)
    },
    [previews]
  )
  const room = POST_PHOTOS_MAX - photos.length

  return (
    <div className="grid gap-2">
      <span className="text-sm font-medium">
        Photos, {photos.length} of {POST_PHOTOS_MAX}
      </span>
      <input
        ref={input}
        type="file"
        multiple
        accept={POST_PHOTO_TYPES.join(",")}
        className="hidden"
        tabIndex={-1}
        aria-label="Choose photos"
        onChange={(event) => {
          const picked = [...(event.target.files ?? [])]
          event.target.value = ""
          const { kept, leftOut } = keepPickedFiles(
            picked,
            room,
            postPhotoProblem,
            `A property takes ${POST_PHOTOS_MAX} photos.`
          )
          if (leftOut) showErrorToast(leftOut)
          else dismissErrorToast()
          if (kept.length) onChange([...photos, ...kept])
        }}
      />
      <ul className="flex flex-wrap gap-3">
        {photos.map((photo, index) => (
          <li key={previews[index]} className="relative">
            <img
              src={previews[index]}
              alt={index === 0 ? `${photo.name}, the main photo` : photo.name}
              className="size-20 rounded-lg border bg-muted/50 object-cover"
            />
            <Button
              type="button"
              variant="destructive"
              size="icon-sm"
              disabled={disabled}
              className="absolute top-0 right-0 translate-x-1/3 -translate-y-1/3 rounded-full shadow-md ring-2 ring-background"
              onClick={() => onChange(photos.filter((_, each) => each !== index))}
            >
              <XIcon className="size-4" />
              <span className="sr-only">Remove {photo.name}</span>
            </Button>
          </li>
        ))}
        {room > 0 ? (
          <li>
            <button
              type="button"
              disabled={disabled}
              onClick={() => input.current?.click()}
              className="flex size-20 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed bg-muted/50 text-xs text-muted-foreground transition-colors outline-none hover:bg-muted focus-visible:border-ring disabled:cursor-default disabled:opacity-50"
            >
              <ImagePlusIcon className="size-5" aria-hidden="true" />
              Add photos
            </button>
          </li>
        ) : null}
      </ul>
      <p className="text-xs text-muted-foreground">JPG, PNG or WebP, up to 5 MB each. The first one is the main photo.</p>
    </div>
  )
}
