import * as React from "react"
import { Link } from "@tanstack/react-router"
import { ImagePlusIcon, Loader2Icon, XIcon } from "lucide-react"

import { RealEstateTextField, RealEstateTick } from "@/components/real-estate/real-estate-form-fields"
import { PosterCard, RealEstatePosterCards } from "@/components/real-estate/real-estate-poster-cards"
import { HumanCheck, type HumanCheckHandle } from "@/components/shell/human-check"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { getPostPropertyErrorMessage, postProperty, type PostPropertyForm as FormInfo } from "@/lib/api/real-estate/posting"
import { formCustomValues } from "@/lib/directory/custom-fields"
import { looksLikeEmail } from "@/lib/directory/submission-fields"
import {
  CONFIRM_DAYS,
  POST_PHOTO_TYPES,
  POST_PHOTOS_MAX,
  POST_TRAP,
  postPhotoProblem,
} from "@/lib/real-estate/post-a-property"
import { readRealEstateDraft, realEstateDraft, type RealEstateDraft } from "@/lib/real-estate/real-estate-draft"
import {
  DEALS,
  emptyRealEstateDetails,
  OWNER_TICK_MISSING,
  publishProblem,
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
  const [draft, setDraft] = React.useState<RealEstateDraft>(() => ({
    ...realEstateDraft({ ...emptyRealEstateDetails(), deal: deals[0] ?? "sale" }),
    customValues: formCustomValues(form.sections, {}),
  }))
  const [name, setName] = React.useState("")
  const [email, setEmail] = React.useState("")
  const [owns, setOwns] = React.useState(false)
  const [photos, setPhotos] = React.useState<File[]>([])
  const [trap, setTrap] = React.useState("")
  const [tried, setTried] = React.useState(false)
  const [sending, setSending] = React.useState(false)
  const [sentTo, setSentTo] = React.useState<string | null>(null)
  const humanCheck = React.useRef<HumanCheckHandle>(null)

  const update = (patch: Partial<RealEstateDraft>) => setDraft((current) => ({ ...current, ...patch }))
  const typed = readRealEstateDraft(draft)

  async function send() {
    dismissErrorToast()
    setTried(true)
    // The first thing that is wrong, in the order the page shows its boxes.
    const problem = !typed.details
      ? typed.problem
      : (publishProblem({ ...typed.details, enquiryEmail: looksLikeEmail(email) ? email : "poster@example.com" }) ??
        (!name.trim()
          ? "Add your name, so the admin knows who sent this."
          : !looksLikeEmail(email)
            ? "Add your email. We send you a link to confirm it."
            : !owns
              ? OWNER_TICK_MISSING
              : null))
    if (problem || !typed.details) {
      showErrorToast(problem ?? "")
      return
    }
    setSending(true)
    try {
      const token = form.humanCheckSiteKey ? await humanCheck.current?.getToken() : undefined
      if (form.humanCheckSiteKey && !token) throw new Error("HUMAN_CHECK_FAILED")
      const answer = await postProperty({
        details: typed.details,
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

  if (sentTo !== null) {
    return (
      <Card>
        <CardHeader>
          <CardTitle as="h2">Check your email</CardTitle>
          <CardDescription>
            We sent a link to {sentTo}. Open it to confirm your address, and {draft.title.trim()} goes to{" "}
            {form.siteName}'s admin, who reads each property before it goes up. The link works for {CONFIRM_DAYS} days.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild variant="outline">
            <Link to="/real-estate" search={{}}>
              Back to Real estate
            </Link>
          </Button>
        </CardContent>
      </Card>
    )
  }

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
        tried={tried}
        problem={typed.details ? null : { field: typed.field, words: typed.problem }}
        deals={deals}
        photos={form.photosAllowed ? <PhotoFiles photos={photos} disabled={sending} onChange={setPhotos} /> : null}
      >
        <PosterCard title="About you">
          <RealEstateTextField
            id="post-property-name"
            label="Your name"
            hint="It shows on the property's page as who listed it."
            maxLength={REAL_ESTATE_POSTER_NAME_MAX}
            value={name}
            problem={tried && !name.trim() ? "Add your name." : undefined}
            disabled={sending}
            onChange={setName}
          />
          <RealEstateTextField
            id="post-property-email"
            label="Your email"
            hint="Visitors never see it. Their questions about the property are sent to it, and so is everything from us."
            type="email"
            inputMode="email"
            maxLength={REAL_ESTATE_EMAIL_MAX}
            value={email}
            problem={tried && !looksLikeEmail(email) ? "Add your email." : undefined}
            disabled={sending}
            onChange={setEmail}
          />
          <RealEstateTick
            id="post-property-owns"
            label="I own this property, or I am its landlord."
            checked={owns}
            disabled={sending}
            onChange={setOwns}
          />
          {tried && !owns ? (
            <p role="status" className="text-xs text-destructive">
              {OWNER_TICK_MISSING}
            </p>
          ) : null}
          <p className="text-sm text-muted-foreground">
            An agent or a brokerage claims their listing on {form.siteName} instead, and posts from My listings.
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
        <Button asChild variant="ghost">
          <Link to="/real-estate" search={{}}>
            Cancel
          </Link>
        </Button>
      </div>
    </form>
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
          const wrong = picked.map((file) => postPhotoProblem(file)).find(Boolean)
          if (wrong) {
            showErrorToast(wrong)
            return
          }
          if (picked.length > room) {
            showErrorToast(`A property takes ${POST_PHOTOS_MAX} photos. Pick ${room === 1 ? "1 more" : `up to ${room} more`}.`)
            return
          }
          dismissErrorToast()
          onChange([...photos, ...picked])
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
