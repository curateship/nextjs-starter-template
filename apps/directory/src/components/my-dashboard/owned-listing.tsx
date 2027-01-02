import * as React from "react"
import { useRouter } from "@tanstack/react-router"
import { EyeIcon, Loader2Icon, StoreIcon, Trash2Icon } from "lucide-react"

import {
  MenuLinksFields,
  SocialLinksFields,
} from "@/components/directory/contact-links-fields"
import { CustomFieldControl } from "@/components/directory/listing-custom-fields"
import { ListingPhotosRow } from "@/components/directory/listing-photos-row"
import { WrappedTitle } from "@/components/directory/wrapped-title"
import { hasNoHours, hasNoPhoto } from "@/lib/directory/needs-work"
import { ImageUpload } from "@/components/shared/image-upload"
import { WeekdayHoursFields } from "@/components/shared/weekday-hours-fields"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { CharacterCount } from "@/components/shared/character-count"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import {
  getClaimErrorMessage,
  proposeListingChange,
  withdrawMyListingChange,
  type OwnedListing,
} from "@/lib/api/directory/claims"
import type { OwnerDesk } from "@/lib/api/my-dashboard/owner"
import type { ContactLinks } from "@/lib/directory/contact-links"
import { type CustomSection, type CustomValues, formCustomValues, mergeCustomValues } from "@/lib/directory/custom-fields"
import { halfFilledDay, LISTING_WEEKDAY_LABELS, type ListingHours, type ListingWeekday } from "@/lib/directory/listing-details"
import { useAsyncAction } from "@/lib/hooks/use-async-action"

/**
 * The Listing entry of the business dashboard: the boxes that ask for a change
 * to one listing.
 *
 * **Nothing here changes a public page.** Saving files a request that an admin
 * reads, which the words on the button say out loud. An owner who thought they
 * had edited their page and then found it unchanged would have been misled by a
 * button labelled "Save".
 */
export function OwnedListingCard({
  listing,
  form,
  onUnsent,
}: {
  listing: OwnedListing
  /** The site's own fields and the categories it has to pick from. */
  form: OwnerDesk["form"]
  /** Hears whether the card holds changes that are not sent, so the page can ask before they are lost. */
  onUnsent?: (claimId: string, unsent: boolean) => void
}) {
  const router = useRouter()
  // The change already waiting, laid over the published values, so sending
  // again carries both. The server keeps one change at a time and drops the
  // one before it.
  const pending = listing.pendingChanges
  const published = formCustomValues(form.sections, listing.customValues)
  const start = {
    ...listing,
    ...pending,
    categoryId: pending?.categoryId ?? listing.category?.id ?? "",
    customValues: mergeCustomValues(published, pending?.customValues ?? {}),
  }
  const [title, setTitle] = React.useState(start.title)
  const [metaDescription, setMetaDescription] = React.useState(
    start.metaDescription
  )
  const [featuredImage, setFeaturedImage] = React.useState(start.featuredImage)
  const [contactLinks, setContactLinks] = React.useState<ContactLinks>(
    start.contactLinks
  )
  const [hours, setHours] = React.useState<ListingHours>(start.hours)
  const [gallery, setGallery] = React.useState(start.gallery)
  const [categoryId, setCategoryId] = React.useState(start.categoryId)
  const [customValues, setCustomValues] = React.useState<CustomValues>(start.customValues)
  // The day a send was refused for, marked until its missing time is filled in.
  const [refusedDay, setRefusedDay] = React.useState<ListingWeekday>()
  const [send, sending] = useAsyncAction(getClaimErrorMessage)
  const [asking, setAsking] = React.useState(false)
  const [withdraw, withdrawing] = useAsyncAction(getClaimErrorMessage)

  // Back to what the listing actually says whenever the record underneath
  // changes — an admin editing the page while the owner has this open would
  // otherwise leave them typing over values that no longer exist, and
  // `whatChanged()` comparing against the new ones would report differences
  // they never made. Same reset the edit windows elsewhere in this app use.
  // The change that waits counts too: once it is answered or withdrawn, the
  // boxes stop showing it.
  const boxes = JSON.stringify([
    start.title,
    start.metaDescription,
    start.featuredImage,
    start.contactLinks,
    start.hours,
    start.gallery,
    start.categoryId,
    start.customValues,
  ])
  const stamp = `${listing.listingId}:${listing.pendingRequestId}:${boxes}`
  const [loadedFrom, setLoadedFrom] = React.useState(stamp)
  if (loadedFrom !== stamp) {
    setLoadedFrom(stamp)
    setTitle(start.title)
    setMetaDescription(start.metaDescription)
    setFeaturedImage(start.featuredImage)
    setContactLinks(start.contactLinks)
    setHours(start.hours)
    setGallery(start.gallery)
    setCategoryId(start.categoryId)
    setCustomValues(start.customValues)
    setRefusedDay(undefined)
  }

  const waiting = Boolean(listing.pendingRequestId)
  // Against what the boxes opened with, so a change already waiting counts as sent.
  const notSent = JSON.stringify([title, metaDescription, featuredImage, contactLinks, hours, gallery, categoryId, customValues]) !== boxes
  React.useEffect(() => {
    onUnsent?.(listing.claimId, notSent)
    return () => onUnsent?.(listing.claimId, false)
  }, [onUnsent, listing.claimId, notSent])

  /**
   * Only what they actually changed, against the published listing and never
   * against a change still waiting: this replaces that one, so it has to say
   * everything that differs from the page.
   *
   * Sending every field each time would be simpler here and wrong on the
   * admin's screen: a request that lists every field makes them hunt for
   * the one that moved, and a photo that was always empty would be reported as
   * "removed". Comparing the links as text is enough — they are small, already
   * cleaned, and the alternative is a deep-compare that says the same thing.
   * The week is compared the same way, and sent whole: one changed day still
   * sends seven, because a day left out of a week is a closed day.
   */
  function whatChanged() {
    const changes: {
      title?: string
      metaDescription?: string
      featuredImage?: string
      contactLinks?: ContactLinks
      hours?: ListingHours
      gallery?: string[]
      categoryId?: string
      customValues?: CustomValues
    } = {}
    if (title !== listing.title) changes.title = title
    if (metaDescription !== listing.metaDescription) {
      changes.metaDescription = metaDescription
    }
    if (featuredImage !== listing.featuredImage) {
      changes.featuredImage = featuredImage
    }
    if (
      JSON.stringify(contactLinks) !== JSON.stringify(listing.contactLinks)
    ) {
      changes.contactLinks = contactLinks
    }
    if (JSON.stringify(hours) !== JSON.stringify(listing.hours)) {
      changes.hours = hours
    }
    if (JSON.stringify(gallery) !== JSON.stringify(listing.gallery)) changes.gallery = gallery
    if (categoryId && categoryId !== listing.category?.id) changes.categoryId = categoryId
    const answers = changedAnswers(form.sections, published, customValues)
    if (Object.keys(answers).length) changes.customValues = answers
    return changes
  }

  // A day switched on with one of its times rubbed out. The server keeps only
  // a complete pair, so sending it would ask the admin to close that day.
  const halfDay = halfFilledDay(hours)

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center gap-2">
          <StoreIcon className="size-4 text-muted-foreground" aria-hidden="true" />
          <CardTitle>{listing.title}</CardTitle>
          <Badge variant="outline">{listing.siteName}</Badge>
          {waiting ? <Badge>A change is waiting to be read</Badge> : null}
        </div>
        <CardDescription>
          {waiting
            ? "The boxes show the change you sent. Send again, and the new one replaces it."
            : "Changes here go to the site's admin before they appear on the page."}
        </CardDescription>
        {listing.pendingRequestId ? (
          <Button asChild variant="outline" className="w-fit">
            <a href={`/change-preview/${listing.pendingRequestId}`} target="_blank" rel="noreferrer">
              <EyeIcon />
              See it as the page
            </a>
          </Button>
        ) : null}
        {/* The words an owner's deal and job use for the same thing. */}
        {listing.changeRefused !== null ? (
          <p className="text-sm whitespace-pre-wrap text-muted-foreground">
            Your last change was not made.
            {listing.changeRefused ? ` The admin said: ${listing.changeRefused}` : ""}
          </p>
        ) : null}
      </CardHeader>
      <CardContent className="grid gap-4">
        <div className="grid gap-2">
          <div className="flex items-center justify-between gap-2">
            <FieldLabel htmlFor={`owner-title-${listing.claimId}`}>
              Name
            </FieldLabel>
            <CharacterCount value={title} max={200} />
          </div>
          <Input
            id={`owner-title-${listing.claimId}`}
            maxLength={200}
            value={title}
            disabled={sending}
            onChange={(event) => setTitle(event.target.value)}
          />
        </div>

        <div className="grid gap-2">
          <div className="flex items-center justify-between gap-2">
            <FieldLabel
              htmlFor={`owner-summary-${listing.claimId}`}
              hint="The line under your name in search results and on listing cards."
            >
              Short description
            </FieldLabel>
            <CharacterCount value={metaDescription} max={300} />
          </div>
          <Textarea
            id={`owner-summary-${listing.claimId}`}
            rows={1}
            maxLength={300}
            value={metaDescription}
            disabled={sending}
            onChange={(event) => setMetaDescription(event.target.value)}
          />
        </div>

        {/* The same small square the admin's own form uses, and the shared
            uploader rather than a second one — the label sits outside the cap
            or it wraps. */}
        <div className="grid gap-2">
          {/* One of the two gaps an owner can fill from here (Tyler, 24 Nov 2026: "Only gaps they can fix"). */}
          {hasNoPhoto(start) ? (
            <p className="text-sm text-muted-foreground">
              Your listing has no photo yet. Add one here, then send the change for approval.
            </p>
          ) : null}
          <div className="max-w-24">
            <ImageUpload
              label="Photo"
              value={featuredImage}
              aspect="square"
              disabled={sending}
              onChange={(url) => setFeaturedImage(url)}
            />
          </div>
        </div>

        {/* The row draws its own name, in a line with room at its sides this card already has. */}
        <div className="-mx-2">
          <ListingPhotosRow
            name="More photos"
            one="photo"
            gallery={gallery}
            tip="Shown in a row at the top of your page, after the photo above. Drag them into order."
            readOnly={sending}
            onGallery={setGallery}
          />
        </div>

        {form.categories.length ? (
          <div className="grid gap-2">
            <FieldLabel
              htmlFor={`owner-category-${listing.claimId}`}
              hint="It decides which category page you are on, and where you are ranked."
            >
              Category
            </FieldLabel>
            <Select value={categoryId} disabled={sending} onValueChange={setCategoryId}>
              <SelectTrigger id={`owner-category-${listing.claimId}`} className="w-full">
                <SelectValue placeholder="Pick a category" />
              </SelectTrigger>
              <SelectContent>
                {categoryOptions(form.categories, listing.category).map((category) => (
                  <SelectItem key={category.id} value={category.id}>
                    {category.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {listing.featured.active && listing.category && categoryId !== listing.category.id ? (
              <p className="text-sm text-muted-foreground">
                Moving ends a featured spot you bought in {listing.category.name}. It is not refunded.
              </p>
            ) : null}
          </div>
        ) : null}

        <div className="grid gap-2" role="group" aria-labelledby={`owner-hours-${listing.claimId}-label`}>
          {/* The shared label's look on a name for the whole week: no one box is "the" hours field. */}
          <Label asChild>
            <span id={`owner-hours-${listing.claimId}-label`}>Opening hours</span>
          </Label>
          {/* The other gap an owner can fill from here, in the photo line's words. */}
          {hasNoHours(start) ? (
            <p className="text-sm text-muted-foreground">
              Your listing has no opening hours yet. Add them here, then send the change for approval.
            </p>
          ) : null}
          <WeekdayHoursFields
            idPrefix={`owner-hours-${listing.claimId}`}
            words={{ start: "Opens", end: "Closes" }}
            newDay={{ open: "09:00", close: "17:00" }}
            hours={hours}
            problem={
              refusedDay && refusedDay === halfDay
                ? { day: refusedDay, words: `${LISTING_WEEKDAY_LABELS[refusedDay]} needs both an opening and a closing time.` }
                : undefined
            }
            disabled={sending}
            onChange={setHours}
          />
        </div>

        <div className="grid gap-2">
          <div className="flex items-center justify-between gap-2">
            <FieldLabel htmlFor={`owner-address-${listing.claimId}`}>
              Address
            </FieldLabel>
            <CharacterCount value={contactLinks.address} max={300} />
          </div>
          <Input
            id={`owner-address-${listing.claimId}`}
            maxLength={300}
            value={contactLinks.address}
            disabled={sending}
            onChange={(event) =>
              setContactLinks((was) => ({ ...was, address: event.target.value }))
            }
          />
        </div>

        <BoxGroup id={`owner-contact-links-${listing.claimId}`} label="Contact links">
          <MenuLinksFields
            links={contactLinks.menuLinks}
            disabled={sending}
            onChange={(menuLinks) =>
              setContactLinks((was) => ({ ...was, menuLinks }))
            }
          />
        </BoxGroup>

        <BoxGroup id={`owner-social-links-${listing.claimId}`} label="Social profiles">
          <SocialLinksFields
            links={contactLinks.socialLinks}
            disabled={sending}
            onChange={(socialLinks) =>
              setContactLinks((was) => ({ ...was, socialLinks }))
            }
          />
        </BoxGroup>

        {form.sections
          .filter((section) => section.fields.length)
          .map((section) => (
            <BoxGroup key={section.id} id={`owner-fields-${listing.claimId}-${section.id}`} label={section.name}>
              <div className="grid gap-4">
                {section.fields.map((field) => (
                  <CustomFieldControl
                    key={field.id}
                    idPrefix={`owner-${listing.claimId}`}
                    section={section}
                    field={field}
                    value={customValues[section.slug]?.[field.key]}
                    disabled={sending}
                    onChange={(next) =>
                      setCustomValues((was) => ({ ...was, [section.slug]: { ...was[section.slug], [field.key]: next } }))
                    }
                  />
                ))}
              </div>
            </BoxGroup>
          ))}

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            disabled={sending}
            onClick={() => {
              setRefusedDay(halfDay)
              // The reason is under the day, so the cursor goes to its empty time rather than a toast.
              if (halfDay) {
                document.getElementById(`owner-hours-${listing.claimId}-${halfDay}-${hours[halfDay]?.open ? "close" : "open"}`)?.focus()
                return
              }
              void send(async () => {
                const changes = whatChanged()
                if (waiting && Object.keys(changes).length === 0) {
                  throw new Error("Everything is back to what is on your page. To take your change back, click Withdraw change.")
                }
                if (waiting && !notSent) {
                  throw new Error("Nothing has changed since you sent it.")
                }
                // The server refuses an empty one with a sentence, which is
                // the right answer for "you pressed send without changing
                // anything" — better than a button that greys itself out and
                // never says why.
                await proposeListingChange({
                  claimId: listing.claimId,
                  ...changes,
                })
                await router.invalidate()
              })
            }}
          >
            {sending ? <Loader2Icon className="animate-spin" /> : null}
            Send these changes for approval
          </Button>
          {waiting ? (
            <Button
              type="button"
              variant="ghost"
              disabled={sending}
              aria-label={`Withdraw your change to ${listing.title}`}
              onClick={() => setAsking(true)}
            >
              <Trash2Icon />
              Withdraw change
            </Button>
          ) : null}
          <p role="status" className="text-sm text-muted-foreground">
            {notSent ? "Not sent yet" : null}
          </p>
        </div>
        <ConfirmDialog
          open={asking}
          onOpenChange={setAsking}
          title={<WrappedTitle>Withdraw your change to {listing.title}?</WrappedTitle>}
          description="The change is dropped, and your page stays exactly as it is. The boxes go back to what is on it."
          confirmLabel="Withdraw"
          loading={withdrawing}
          onConfirm={() =>
            void withdraw(async () => {
              const result = await withdrawMyListingChange(listing.pendingRequestId ?? "")
              // Already answered by the admin: the card is read again so it shows how.
              await router.invalidate()
              setAsking(false)
              if (!result.withdrawn) throw new Error(result.problem)
            })
          }
        />
      </CardContent>
    </Card>
  )
}

/** The site's categories, with the one the listing is in even where it can't be asked for, such as a neighbourhood. */
function categoryOptions(choices: OwnerDesk["form"]["categories"], now: OwnedListing["category"]) {
  return now && !choices.some((choice) => choice.id === now.id) ? [now, ...choices] : choices
}

/** Only the answers that differ from the page, so the admin reads those and nothing else. */
function changedAnswers(sections: CustomSection[], published: CustomValues, asked: CustomValues): CustomValues {
  const changed: CustomValues = {}
  for (const { slug, fields } of sections) {
    for (const { key } of fields) {
      const answer = asked[slug]?.[key]
      if (answer === undefined || JSON.stringify(answer) === JSON.stringify(published[slug]?.[key])) continue
      changed[slug] = { ...changed[slug], [key]: answer }
    }
  }
  return changed
}

/** A group of the card's boxes under its name: its links, and each section of the site's own fields. */
function BoxGroup({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-2" role="group" aria-labelledby={id}>
      <Label asChild>
        <span id={id}>{label}</span>
      </Label>
      {children}
    </div>
  )
}
