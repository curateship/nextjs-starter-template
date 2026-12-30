import * as React from "react"
import { useRouter } from "@tanstack/react-router"
import { ContactRoundIcon, ExternalLinkIcon, Loader2Icon, Trash2Icon } from "lucide-react"

import { SocialLinksFields } from "@/components/directory/contact-links-fields"
import { FeaturedPlansPopover } from "@/components/directory/featured-plans-popover"
import { CustomFieldControl } from "@/components/directory/listing-custom-fields"
import { ListingPhotosRow } from "@/components/directory/listing-photos-row"
import { CategoryTicks } from "@/components/directory/public/category-ticks"
import { FormTextField } from "@/components/directory/public/form-text-field"
import { ViewsTab } from "@/components/directory/views-tab"
import { WrappedTitle } from "@/components/directory/wrapped-title"
import { OtherNamesFields } from "@/components/directory-people/other-names-fields"
import { PersonPlacesEditor } from "@/components/directory-people/person-places-editor"
import { ThisIsMeQuestion } from "@/components/directory-people/public/person-claim-button"
import { CopyCodeButton } from "@/components/promotions/public/copy-code-button"
import { SettingsSwitchRow } from "@/components/settings/settings-switch-row"
import { DocumentEditor } from "@/components/shared/rich-text-editor"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { FieldLabel } from "@/components/ui/field-label"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import {
  findPlacesForMyPage,
  getPersonClaimErrorMessage,
  loadMyPersonViews,
  proposePersonChange,
  withdrawPersonChange,
  type MyPersonPages,
} from "@/lib/api/directory-people/claims"
import type { PersonPlace } from "@/lib/api/directory-people/people"
import { saveTakesMessages } from "@/lib/api/directory-people/messages"
import { loadPersonFeaturedPurchase, startPersonFeaturedCheckout } from "@/lib/api/directory/featured"
import { LISTING_BADGE_SIZES, type ListingBadgeTheme } from "@/lib/directory/listing-badge"
import { personBadgePath, personBadgeSnippet } from "@/lib/directory-people/person-badge"
import {
  MAIN_BUTTON_LABELS,
  MAIN_BUTTONS,
  PERSON_GALLERY_MAX,
  PERSON_LINK_MAX,
  PERSON_NAME_AFTER_MAX,
  PERSON_NAME_BEFORE_MAX,
  PERSON_NAME_MAX,
  PERSON_PHONE_MAX,
  PERSON_TAGLINE_MAX,
  readMainButton,
} from "@/lib/directory-people/person-fields"
import { ownerAreas, ownerChangesBetween, ownerPlace, type PersonOwnerDetails } from "@/lib/directory-people/person-owner"
import { formatDate } from "@/lib/format/format-time"
import { useAsyncAction } from "@/lib/hooks/use-async-action"

type OwnPage = MyPersonPages["pages"][number]

const BADGE = LISTING_BADGE_SIZES.badge

/** A place that isn't one of the site's listings, before its name. */
const TYPED_PLACE = { listingId: null, listingSlug: null, listingStatus: null, image: "", latitude: null, longitude: null }

/**
 * "Your page" on My listings (task people/01, Part 49): a claimed page's
 * boxes, then how often it was opened. As with a listing, nothing typed here
 * changes the page. It goes to the site's admin first. The one thing that
 * counts at once is the switch for messages (Part 54).
 */
export function OwnPersonPageCards({
  page,
  featuredOnSale,
  onUnsent,
}: {
  page: OwnPage
  /** A featured plan this page can buy is on sale. */
  featuredOnSale: boolean
  /** Hears whether the card holds changes that are not sent, so the page can ask before they are lost. */
  onUnsent?: (claimId: string, unsent: boolean) => void
}) {
  return (
    <section aria-label={`${page.name}'s page`} className="grid gap-2 md:gap-3">
      <OwnPageCard page={page} featuredOnSale={featuredOnSale} onUnsent={onUnsent} />
      <Card>
        <CardHeader>
          <CardTitle>Views of {page.name}'s page</CardTitle>
        </CardHeader>
        <CardContent className="px-1">
          <ViewsTab id={page.claimId} load={loadMyPersonViews} message={() => "The views could not be loaded."} />
        </CardContent>
      </Card>
    </section>
  )
}

function OwnPageCard({ page, featuredOnSale, onUnsent }: React.ComponentProps<typeof OwnPersonPageCards>) {
  const router = useRouter()
  const { claimId, details, name, siteName } = page
  // The change already waiting, laid over what the page says, so sending again carries both.
  const start: PersonOwnerDetails = { ...details, ...page.pendingChanges }
  const [form, setForm] = React.useState(start)
  const [send, sending] = useAsyncAction(getPersonClaimErrorMessage)
  const [withdraw, withdrawing] = useAsyncAction(getPersonClaimErrorMessage)
  const [asking, setAsking] = React.useState(false)

  // Back to what the page says whenever it changes underneath: an admin's own
  // edit, an answer to the change that waits, or a withdrawal.
  const opened = JSON.stringify(start)
  const stamp = `${page.pendingEditId}:${opened}`
  const [loadedFrom, setLoadedFrom] = React.useState(stamp)
  if (loadedFrom !== stamp) {
    setLoadedFrom(stamp)
    setForm(start)
  }

  const waiting = page.pendingEditId !== null
  const notSent = Object.keys(ownerChangesBetween(start, form)).length > 0
  React.useEffect(() => {
    onUnsent?.(claimId, notSent)
    return () => onUnsent?.(claimId, false)
  }, [onUnsent, claimId, notSent])

  const change = (patch: Partial<PersonOwnerDetails>) => setForm((was) => ({ ...was, ...patch }))
  // A listing picked now has its name here until the page is read again.
  const [picked, setPicked] = React.useState<PersonPlace[]>([])
  const listingOf = (id: string | null) => [...picked, ...page.listings].find((place) => place.listingId === id)
  const places = form.places.flatMap((place): PersonPlace[] => {
    if (!place.listingId) return [{ ...TYPED_PLACE, id: `typed-${place.name}|${place.address}`, name: place.name, address: place.address }]
    const listing = listingOf(place.listingId)
    return listing ? [listing] : []
  })
  const findPlaces = React.useCallback((search: string) => findPlacesForMyPage(claimId, search), [claimId])

  const box = (key: "firstName" | "lastName" | "nameBefore" | "nameAfter" | "tagline" | "phone" | "website" | "bookUrl", max: number) => ({
    id: `own-page-${key}-${claimId}`,
    max,
    value: form[key],
    onChange: (value: string) => change({ [key]: value }),
    disabled: sending,
  })

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center gap-2">
          <ContactRoundIcon className="size-4 text-muted-foreground" aria-hidden="true" />
          <CardTitle>Your page: {name}</CardTitle>
          <Badge variant="outline">{siteName}</Badge>
          {page.status === "left" ? <Badge variant="secondary">Off the lists</Badge> : null}
          {page.status === "draft" ? <Badge variant="secondary">Not published</Badge> : null}
          {waiting ? <Badge>A change is waiting to be read</Badge> : null}
        </div>
        <CardDescription>
          {waiting
            ? "The boxes show the change you sent. Send again, and the new one replaces it."
            : "Changes here go to the site's admin before they appear on the page. To change what you do, ask them."}
        </CardDescription>
        {page.changeRefused !== null ? (
          <p className="text-sm whitespace-pre-wrap text-muted-foreground">
            Your last change was not made.
            {page.changeRefused ? ` The admin said: ${page.changeRefused}` : ""}
          </p>
        ) : null}
        {page.onTheSite ? (
          <div>
            <Button asChild variant="outline" size="sm">
              <a href={`${page.siteUrl}/people/${page.slug}`} target="_blank" rel="noopener noreferrer">
                <ExternalLinkIcon /> Open your page
              </a>
            </Button>
          </div>
        ) : null}
      </CardHeader>
      <CardContent className="grid gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormTextField {...box("firstName", PERSON_NAME_MAX)} label="First name" />
          <FormTextField {...box("lastName", PERSON_NAME_MAX)} label="Last name" />
          <FormTextField {...box("nameBefore", PERSON_NAME_BEFORE_MAX)} label="Before the name" placeholder="Dr." />
          <FormTextField {...box("nameAfter", PERSON_NAME_AFTER_MAX)} label="After the name" placeholder="DDS" />
        </div>
        <Group id={`own-page-other-names-${claimId}`} label="Other names people know you by">
          <OtherNamesFields showLabel="Show on your page" names={form.otherNames} disabled={sending} onChange={(otherNames) => change({ otherNames })} />
        </Group>
        <FormTextField {...box("tagline", PERSON_TAGLINE_MAX)} label="One line about you" hint="It shows under your name on the site's lists." />

        <Group id={`own-page-photos-${claimId}`} label="Photos">
          <ListingPhotosRow
            main="main photo"
            one="more photo"
            max={PERSON_GALLERY_MAX}
            featuredImage={form.photo}
            gallery={form.gallery}
            onFeaturedImage={(photo) => change({ photo })}
            onGallery={(gallery) => change({ gallery })}
          />
        </Group>

        <Group id={`own-page-body-${claimId}`} label="Write-up">
          <DocumentEditor value={form.body} onChange={(body) => change({ body })} disabled={sending} placeholder="Write about yourself…" />
        </Group>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormTextField {...box("phone", PERSON_PHONE_MAX)} label="Phone" hint="It shows on your page. Leave it empty to keep it private." type="tel" />
          <FormTextField {...box("website", PERSON_LINK_MAX)} label="Website" type="url" placeholder="https://" />
          <div className="grid content-start gap-2">
            <FieldLabel htmlFor={`own-page-button-${claimId}`} hint="The one button at the top of your page.">
              Main button
            </FieldLabel>
            <Select value={form.mainButton} disabled={sending} onValueChange={(value) => change({ mainButton: readMainButton(value) })}>
              <SelectTrigger id={`own-page-button-${claimId}`} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MAIN_BUTTONS.map((each) => (
                  <SelectItem key={each} value={each}>
                    {MAIN_BUTTON_LABELS[each]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {form.mainButton === "book" ? (
            <FormTextField {...box("bookUrl", PERSON_LINK_MAX)} label="Booking link" type="url" placeholder="https://" />
          ) : null}
        </div>

        <Group id={`own-page-social-${claimId}`} label="Social profiles">
          <SocialLinksFields links={form.socialLinks} disabled={sending} onChange={(socialLinks) => change({ socialLinks })} />
        </Group>

        <Group id={`own-page-places-${claimId}`} label="Where you work">
          <PersonPlacesEditor
            id={`own-page-${claimId}`}
            places={places}
            none="No place yet. That is fine if you work on your own."
            disabled={sending}
            find={findPlaces}
            onChange={(next) => {
              setPicked(next.filter((place) => place.listingId))
              change({ places: next.map(ownerPlace) })
            }}
          />
        </Group>

        {page.choices.neighbourhoods.length ? (
          <Group id={`own-page-areas-${claimId}`} label="Areas you serve">
            <p className="text-sm text-muted-foreground">For somebody who goes to the customer, such as a private chef.</p>
            <CategoryTicks
              categories={page.choices.neighbourhoods.map((area) => ({ ...area, parentId: null }))}
              chosen={form.areaIds}
              noun="area"
              disabled={sending}
              onChange={(areaIds) => change({ areaIds: ownerAreas(page.choices, areaIds) })}
            />
          </Group>
        ) : null}

        {page.choices.fields.map((section) => {
          const answers = form.customValues[section.slug] ?? {}
          return (
            <Group key={section.id} id={`own-page-fields-${claimId}-${section.id}`} label={section.name}>
              {section.fields.map((field) => (
                <CustomFieldControl
                  key={field.id}
                  idPrefix={`own-page-${claimId}`}
                  section={section}
                  field={field}
                  value={answers[field.key]}
                  disabled={sending}
                  onChange={(next) =>
                    change({ customValues: { ...form.customValues, [section.slug]: { ...answers, [field.key]: next } } })
                  }
                />
              ))}
            </Group>
          )
        })}

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            disabled={sending}
            onClick={() =>
              void send(async () => {
                const changes = ownerChangesBetween(details, form)
                if (waiting && !Object.keys(changes).length) {
                  throw new Error("Everything is back to what is on your page. To take your change back, click Withdraw change.")
                }
                if (waiting && !notSent) throw new Error("Nothing has changed since you sent it.")
                await proposePersonChange(claimId, changes)
                await router.invalidate()
              })
            }
          >
            {sending ? <Loader2Icon className="animate-spin" /> : null}
            Send these changes for approval
          </Button>
          {waiting ? (
            <Button
              type="button"
              variant="ghost"
              disabled={sending}
              aria-label={`Withdraw your change to ${name}'s page`}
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
          title={<WrappedTitle>Withdraw your change to {name}'s page?</WrappedTitle>}
          description="The change is dropped, and your page stays exactly as it is. The boxes go back to what is on it."
          confirmLabel="Withdraw"
          loading={withdrawing}
          onConfirm={() =>
            void withdraw(async () => {
              const result = await withdrawPersonChange(page.pendingEditId ?? "")
              // Already answered by the admin: the card is read again so it shows how.
              await router.invalidate()
              setAsking(false)
              if (!result.withdrawn) throw new Error(result.problem)
            })
          }
        />

        {page.takesMessages !== null ? <MessagesSwitch key={String(page.takesMessages)} page={page} /> : null}
        <FeaturedSpot page={page} onSale={featuredOnSale} />
        {page.badge && page.onTheSite && page.status === "published" ? <PersonBadge page={page} /> : null}
      </CardContent>
    </Card>
  )
}

/** One of the card's groups that is more than one box, under its name. */
function Group({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-2" role="group" aria-labelledby={id}>
      <Label asChild>
        <span id={id}>{label}</span>
      </Label>
      {children}
    </div>
  )
}

function MessagesSwitch({ page }: { page: OwnPage }) {
  const router = useRouter()
  const [on, setOn] = React.useState(page.takesMessages ?? false)
  const [save, saving] = useAsyncAction(getPersonClaimErrorMessage)
  return (
    <div className="border-t pt-4">
      <SettingsSwitchRow
        id={`own-page-messages-${page.claimId}`}
        label="Visitors can message you from your page"
        hint="We email you what they write, and you answer them by email. Your address is never shown. This counts at once, with no approval."
        checked={on}
        disabled={saving}
        onCheckedChange={(next) => {
          setOn(next)
          void save(async () => {
            await saveTakesMessages(page.claimId, next)
            await router.invalidate()
          }).then((done) => {
            if (!done) setOn(!next)
          })
        }}
      />
    </div>
  )
}

/** A spot at the top of the People page (Part 55): until when, or the button that buys one. */
function FeaturedSpot({ page, onSale }: { page: OwnPage; onSale: boolean }) {
  const { on, paid } = page.featured
  if (page.status !== "published" || (!on && !paid && !onSale)) return null
  return (
    <div className="grid gap-2 border-t pt-4">
      {paid ? <p className="text-sm text-muted-foreground">Featured until {formatDate(paid.endsAt)}.</p> : null}
      <div>
        <FeaturedPlansPopover
          key={String(Boolean(on || paid))}
          featuredNow={on || Boolean(paid)}
          noun="page"
          load={() => loadPersonFeaturedPurchase(page.personId)}
          start={(planId) => startPersonFeaturedCheckout(page.personId, planId)}
        />
      </div>
    </div>
  )
}

/** The badge for their own website (Part 56): one size, light or dark. */
function PersonBadge({ page }: { page: OwnPage }) {
  const [theme, setTheme] = React.useState<ListingBadgeTheme>("light")
  const snippet = personBadgeSnippet({
    origin: page.siteUrl,
    personId: page.personId,
    name: page.name,
    siteName: page.siteName,
    theme,
  })
  return (
    <div className="grid gap-4 border-t pt-4">
      <div>
        <p className="text-sm font-medium">Website badge</p>
        <p className="mt-1 text-sm text-muted-foreground">Choose a look, then paste the code into your website.</p>
      </div>
      <div className="grid gap-2">
        <FieldLabel htmlFor={`person-badge-theme-${page.claimId}`}>Theme</FieldLabel>
        <Select value={theme} onValueChange={(value) => setTheme(value as ListingBadgeTheme)}>
          <SelectTrigger id={`person-badge-theme-${page.claimId}`}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="light">Light</SelectItem>
            <SelectItem value="dark">Dark</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="rounded-lg bg-muted/40 p-3">
        <iframe
          src={`${page.siteUrl}${personBadgePath(page.personId, theme)}`}
          width={BADGE.width}
          height={BADGE.height}
          className="block max-w-full border-0"
          title={`${page.name} badge preview`}
        />
      </div>
      <div className="grid gap-2">
        <FieldLabel htmlFor={`person-badge-code-${page.claimId}`}>Code to paste</FieldLabel>
        <Textarea
          id={`person-badge-code-${page.claimId}`}
          rows={3}
          readOnly
          value={snippet}
          onFocus={(event) => event.currentTarget.select()}
        />
        <div>
          <CopyCodeButton code={snippet} words="Copy code" failed="The badge code could not be copied." />
        </div>
      </div>
    </div>
  )
}

/** Who works at this account's listings with nobody looking after their page (Part 51). Nobody else is told whose listing it is. */
export function PeopleAtMyListings({ people }: { people: MyPersonPages["claimable"] }) {
  const [asking, setAsking] = React.useState<MyPersonPages["claimable"][number] | null>(null)
  // The person asked about stays named while the window closes.
  const [last, setLast] = React.useState(asking)
  if (asking && asking !== last) setLast(asking)
  if (!people.length) return null
  return (
    <Card>
      <CardHeader>
        <CardTitle>Is one of these you?</CardTitle>
        <CardDescription>
          They have a page here and work at a listing you look after. Say which is yours, and you can look after that page too.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="divide-y">
          {people.map((person) => (
            <li key={`${person.personId}:${person.listingId}`} className="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-0 last:pb-0">
              <p className="min-w-0 text-sm">
                <span className="font-medium wrap-break-word">{person.name}</span>
                <span className="text-muted-foreground wrap-break-word"> at {person.listingTitle}</span>
              </p>
              {person.mine === "pending_review" ? (
                <p className="text-sm text-muted-foreground">Waiting for the site's admin</p>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-label={`This is me: ${person.name}`}
                  onClick={() => setAsking(person)}
                >
                  This is me
                </Button>
              )}
            </li>
          ))}
        </ul>
      </CardContent>
      {last ? (
        <ThisIsMeQuestion
          person={{ id: last.personId, name: last.name }}
          listing={{ id: last.listingId, title: last.listingTitle }}
          open={asking !== null}
          onClose={() => setAsking(null)}
        />
      ) : null}
    </Card>
  )
}
