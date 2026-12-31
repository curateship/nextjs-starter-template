import * as React from "react"
import {
  BadgeCheckIcon,
  CopyIcon,
  CrosshairIcon,
  ExternalLinkIcon,
  FileTextIcon,
  GlobeIcon,
  MailIcon,
  MapIcon,
  MousePointerClickIcon,
  PhoneIcon,
  QuoteIcon,
  ShapesIcon,
  Share2Icon,
  StarIcon,
  Trash2Icon,
  UndoIcon,
  UserRoundMinusIcon,
  UserRoundIcon,
} from "lucide-react"
import { useNavigate } from "@tanstack/react-router"

import { RecordFrame } from "@/components/crm/record-frame"
import { LeaveListsWindow } from "@/components/directory-people/people-dashboard/leave-lists-window"
import { NamesFields } from "@/components/directory-people/people-dashboard/person-names"
import { PersonPlacesCard } from "@/components/directory-people/people-dashboard/person-places"
import { PersonRolesFields } from "@/components/directory-people/people-dashboard/person-roles-fields"
import { TakeDownCard } from "@/components/directory-people/people-dashboard/take-down-card"
import { PersonPhoto } from "@/components/directory-people/person-photo"
import { SamePersonNote } from "@/components/directory-people/same-person-note"
import { SocialLinksFields } from "@/components/directory/contact-links-fields"
import { ListingCustomCards } from "@/components/directory/listing-custom-cards"
import { ListingPhotosRow } from "@/components/directory/listing-photos-row"
import { ListingTypeChip } from "@/components/directory/listing-type-chip"
import { ADDRESS_WHY, AddressPartRow, useAddressPart } from "@/components/directory/listings-dashboard/address-part"
import { DetailNote } from "@/components/directory/listings-dashboard/detail-rows"
import {
  AutoSaveWords,
  PickGroup,
  RecordMenu,
  useAutoSave,
  useOpenInMenu,
  type MenuAction,
} from "@/components/directory/listings-dashboard/section-parts"
import { PhotoFocusPicker } from "@/components/directory/photo-focus-picker"
import {
  PropertyBoxRow,
  PropertyButton,
  PropertyMenuRow,
  PropertyRows,
  PropertyText,
  type PropertyTone,
} from "@/components/directory/property-rows"
import { CategoryTicks } from "@/components/directory/public/category-ticks"
import { ViewsTab } from "@/components/directory/views-tab"
import { NewsletterPickLine } from "@/components/newsletters/newsletter-picks"
import { CharacterCount } from "@/components/shared/character-count"
import { PickMenuRow } from "@/components/shared/notes/pick-rows"
import { RecordPreviewLink } from "@/components/shared/record-preview-link"
import { DocumentEditor } from "@/components/shared/rich-text-editor"
import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { ErrorRow } from "@/components/ui/error-row"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { LoadingRow } from "@/components/ui/loading-row"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { savePersonFeatured } from "@/lib/api/directory-people/featured"
import {
  answerPersonTakeDown,
  getPersonErrorMessage,
  loadPersonViews,
  publishDraftPerson,
  putBackOnLists,
  savePerson,
  takeOffLists,
  changeManyPeople,
  type PersonForAdmin,
  type PersonPatch,
} from "@/lib/api/directory-people/people"
import { sectionsFor } from "@/lib/directory/custom-fields"
import { writeUpStart } from "@/lib/directory/listing-lines"
import { hasWords } from "@/lib/directory/needs-work"
import {
  LEFT_REASON_LABELS,
  MAIN_BUTTON_LABELS,
  MAIN_BUTTONS,
  PERSON_EMAIL_MAX,
  PERSON_GALLERY_MAX,
  PERSON_LINK_MAX,
  PERSON_PHONE_MAX,
  PERSON_STATUS_LABELS,
  PERSON_STATUSES,
  PERSON_TAGLINE_MAX,
  mainButtonProblem,
  personFullName,
  personName,
  personPublishProblem,
  readMainButton,
  type PersonStatus,
} from "@/lib/directory-people/person-fields"
import { PHOTO_FOCUS_START } from "@/lib/directory-people/person-photo"
import type { PeopleRole } from "@/lib/directory-people/person-roles"
import { looksLikeEmail } from "@/lib/directory/submission-fields"
import { formatDate } from "@/lib/format/format-time"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLoad } from "@/lib/hooks/use-load"
import { showErrorToast } from "@/lib/toast/error-toast"

const FEATURED_CHOICES = [
  { value: "yes", label: "Featured" },
  { value: "no", label: "Not featured" },
]

type PersonRecordProps = {
  roles: PeopleRole[]
  actions: { busy: boolean; duplicate: () => void; remove: () => void }
  /** What the server holds changed, and the list shows it. */
  onSaved: () => void
  /** The record is read again: its status changed, which moves more than one line. */
  onReadAgain: () => Promise<void>
  /** A request was answered, so this one leaves Needs you and the next opens. */
  onAnswered: () => Promise<void>
}

/**
 * One person on the right of the People dashboard (task people/01, Part 2):
 * the fields as lines, the photos, the places and the site's own fields, saved
 * by themselves 700ms after the last change.
 */
export function PersonRecord({
  personId,
  name,
  version,
  read: readPerson,
  ...rest
}: PersonRecordProps & {
  personId: string
  name: string
  /** Bumped to read the record again. */
  version: number
  read: (id: string) => Promise<PersonForAdmin | null>
}) {
  // Wrapped, so a person who is gone (an answer of null) is told apart from one still being read.
  const read = useLoad(() => readPerson(personId).then((record) => ({ record, version })), getPersonErrorMessage, {
    keys: [personId, version],
  })
  const record = read.data?.record
  if (!record) {
    return (
      <RecordFrame
        avatar={<UserRoundIcon aria-hidden />}
        title={name}
        hideLabel="Hide the person"
        body={
          read.error ? (
            <ErrorRow message={read.error} onRetry={read.retry} />
          ) : read.data ? (
            <DetailNote>That person no longer exists.</DetailNote>
          ) : (
            <LoadingRow label="Opening the person…" />
          )
        }
      />
    )
  }
  return <PersonForm key={`${personId}-${read.data!.version}`} record={record} {...rest} />
}

function PersonForm({ record, roles, actions, onSaved, onReadAgain, onAnswered }: PersonRecordProps & { record: PersonForAdmin }) {
  const { person, takeDowns } = record
  const navigate = useNavigate()
  const [form, setForm] = React.useState(() => ({
    firstName: person.firstName,
    lastName: person.lastName,
    nameBefore: person.nameBefore,
    nameAfter: person.nameAfter,
    otherNames: person.otherNames,
    tagline: person.tagline,
    body: person.body,
    photo: person.photo,
    photoFocus: person.photoFocus,
    gallery: person.gallery,
    phone: person.phone,
    website: person.website,
    socialLinks: person.socialLinks,
    mainButton: person.mainButton,
    bookUrl: person.bookUrl,
    customValues: person.customValues,
    privateEmail: person.privateEmail,
    roleIds: person.roles.map((role) => role.id),
    areaIds: person.areas.map((area) => area.id),
  }))
  const change = (patch: Partial<typeof form>) => setForm((current) => ({ ...current, ...patch }))
  const [places, setPlaces] = React.useState(person.places)
  const [writing, setWriting] = React.useState(false)
  const [openRow, setOpenRow] = React.useState<"names" | "roles" | "email" | null>(null)
  const rowState = (row: NonNullable<typeof openRow>) => ({
    open: openRow === row,
    onOpenChange: (open: boolean) => setOpenRow(open ? row : null),
  })
  const [leaving, setLeaving] = React.useState(false)
  const [askedDown, setAskedDown] = React.useState(false)
  const [run, busy] = useAsyncAction(getPersonErrorMessage)

  const { status } = person
  const published = status === "published"
  const heldRoles = form.roleIds.flatMap((id) => roles.find((role) => role.id === id) ?? [])
  const main = heldRoles[0]
  const named = Boolean(personName(form))
  // Somebody on the site never loses their last role by an edit, the server's own rule.
  const roleNeeded = status !== "draft" && person.roles.length > 0 && form.roleIds.length === 0
  const emailWrong = Boolean(form.privateEmail.trim()) && !looksLikeEmail(form.privateEmail.trim())
  const ready = named && !roleNeeded && !emailWrong

  const value: Required<Omit<PersonPatch, "slug">> = {
    ...form,
    places: places.map((place) =>
      place.listingId ? { listingId: place.listingId } : { listingId: null, name: place.name, address: place.address }
    ),
  }
  /** What the server holds, one piece of JSON to a field, so a save sends only what changed. */
  const [stored] = React.useState(
    () => new Map(Object.entries(value).map(([key, held]) => [key, JSON.stringify(held)]))
  )
  const auto = useAutoSave({
    value,
    ready,
    message: getPersonErrorMessage,
    save: async (next) => {
      const changed = Object.entries(next).filter(([key, held]) => stored.get(key) !== JSON.stringify(held))
      if (!changed.length) return
      await savePerson(person.id, Object.fromEntries(changed) as PersonPatch)
      for (const [key, held] of changed) stored.set(key, JSON.stringify(held))
      onSaved()
    },
  })
  const address = useAddressPart({
    id: "person-slug",
    saved: person.slug,
    save: async (slug) => {
      const saved = await savePerson(person.id, { slug })
      onSaved()
      return saved.slug
    },
    message: getPersonErrorMessage,
  })
  const { menu, openBox } = useOpenInMenu()

  /** Changes where they stand, once everything typed is saved. */
  const settle = (work: () => Promise<unknown>, after: () => Promise<void> = onReadAgain) =>
    void run(async () => {
      if (!(await auto.flush())) throw new Error("Your last changes are not saved yet. Fix what is in red first.")
      await work()
      setLeaving(false)
      setAskedDown(false)
      await after()
    })
  const publish = (evenSo = false) => {
    const problem = personPublishProblem({ ...form, roles: form.roleIds })
    if (problem) {
      showErrorToast(problem)
      setOpenRow(named ? "roles" : "names")
      return
    }
    if (person.takeDownGrantedAt && !evenSo) {
      setAskedDown(true)
      return
    }
    settle(() => publishDraftPerson(person.id, evenSo))
  }
  const pickStatus = (next: PersonStatus) => {
    if (next === status) return
    if (next === "left") setLeaving(true)
    else if (next === "draft") settle(() => changeManyPeople([person.id], { kind: "status", status: "draft" }))
    else if (status === "left") settle(() => putBackOnLists(person.id))
    else publish()
  }

  /** What a published person still lacks reads in amber, as the Needs work filter counts it. */
  const emptyTone = (gap: "photo" | "writeUp" | "role"): PropertyTone =>
    published && record.gaps.includes(gap) ? "missing" : "empty"
  const written = hasWords(form.body)
  const buttonProblem = mainButtonProblem(form)
  const everyPlaceClosed = places.length > 0 && places.every((place) => place.listingStatus === "closed")
  const why = !named
    ? { words: "Give them a name to save", fix: () => setOpenRow("names") }
    : roleNeeded
      ? { words: "Pick a role to save", fix: () => setOpenRow("roles") }
      : emailWrong
        ? { words: "Fix the private email to save", fix: () => setOpenRow("email") }
        : { words: ADDRESS_WHY, fix: () => openBox({ row: `${address.id}-row`, box: address.id }) }

  const { featured, owner } = record
  /** The admin's own switch, then a spot they paid for, which runs whatever the switch says. */
  const featuredWords = [
    featured.on ? "Featured" : featured.paid ? "" : "Not featured",
    featured.paid ? `${featured.paid.plan ?? "A paid spot"}, to ${formatDate(featured.paid.endsAt)}` : "",
  ]
    .filter(Boolean)
    .join(", and ")

  const menuActions: MenuAction[] = [
    ...(status === "left"
      ? [{ label: "Put back on the lists", icon: <UndoIcon className="size-4" />, onSelect: () => pickStatus("published") }]
      : published
        ? [{ label: "Take off the lists", icon: <UserRoundMinusIcon className="size-4" />, onSelect: () => setLeaving(true) }]
        : []),
    { label: "Duplicate", icon: <CopyIcon className="size-4" />, onSelect: actions.duplicate },
    { label: "Delete person", icon: <Trash2Icon className="size-4" />, destructive: true, onSelect: actions.remove },
  ]

  return (
    <>
      <RecordFrame
        avatar={
          <PersonPhoto person={form} color={main?.color} sizes="24px" className="size-6 rounded-full text-[0.625rem]" />
        }
        title={personFullName(form) || "Unnamed person"}
        line={[main?.name, places[0]?.name].filter(Boolean).join(" · ") || "No role yet"}
        hideLabel="Hide the person"
        actions={
          <>
            {status === "draft" ? (
              // The words typed a moment ago are saved before the new tab asks for them.
              <SeeDraft id={person.id} onOpen={() => void auto.flush()} />
            ) : (
              <RecordPreviewLink word="person" path={`/people/${address.address}`} published />
            )}
            <RecordMenu
              label="Person menu"
              menu={menu}
              groups={
                <PickGroup title="Person">
                  <PickMenuRow
                    label="Status"
                    value={PERSON_STATUS_LABELS[status]}
                    options={PERSON_STATUSES.filter((each) => each !== "left" || status !== "draft").map((each) => ({
                      value: each,
                      label: PERSON_STATUS_LABELS[each],
                    }))}
                    selected={status}
                    onPick={(next) => pickStatus(next as PersonStatus)}
                  />
                  <AddressPartRow
                    part={address}
                    title={personName(form)}
                    hint="The part after /people/ in their page's address. Old links forward to the new one."
                  />
                </PickGroup>
              }
              actions={menuActions.map((action) => ({ ...action, disabled: busy || actions.busy }))}
              tabs={[
                {
                  value: "views",
                  label: "Views",
                  content: <ViewsTab id={person.id} load={loadPersonViews} message={getPersonErrorMessage} />,
                },
              ]}
            />
          </>
        }
        bodyClassName="gap-3 pt-2"
        body={
          <>
            {status === "draft" && named ? (
              <SamePersonNote
                exceptId={person.id}
                typed={{
                  names: [personName(form), ...form.otherNames.map((other) => other.name)],
                  phone: form.phone,
                  website: form.website,
                }}
              />
            ) : null}
            {takeDowns.length ? <TakeDownCard requests={takeDowns} onTheSite={status !== "draft"} /> : null}
            <PropertyRows>
              <PropertyBoxRow
                {...rowState("names")}
                icon={<UserRoundIcon />}
                label="Name"
                value={named ? <PropertyText>{personFullName(form)}</PropertyText> : "Missing"}
                tone={named ? "plain" : "wrong"}
              >
                <NamesFields value={form} onChange={change} />
              </PropertyBoxRow>
              <PropertyBoxRow
                {...rowState("roles")}
                icon={<ShapesIcon />}
                label="Roles"
                value={
                  main ? (
                    <span className="flex min-w-0 flex-wrap items-center gap-1">
                      {heldRoles.map((role) => (
                        <ListingTypeChip key={role.id} type={role} />
                      ))}
                    </span>
                  ) : (
                    "None"
                  )
                }
                tone={main ? "plain" : roleNeeded ? "wrong" : emptyTone("role")}
              >
                <PersonRolesFields roles={roles} picked={form.roleIds} onChange={(roleIds) => change({ roleIds })} />
              </PropertyBoxRow>
              <PropertyBoxRow
                icon={<QuoteIcon />}
                label="One line"
                value={form.tagline.trim() ? <PropertyText>{form.tagline.trim()}</PropertyText> : "None"}
                tone={form.tagline.trim() ? "plain" : "empty"}
              >
                <div className="grid gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <FieldLabel htmlFor="person-tagline" hint="Shown under the name on their page.">
                      One line
                    </FieldLabel>
                    <CharacterCount value={form.tagline} max={PERSON_TAGLINE_MAX} />
                  </div>
                  <Input
                    id="person-tagline"
                    maxLength={PERSON_TAGLINE_MAX}
                    placeholder="Gentle care for nervous patients"
                    value={form.tagline}
                    onChange={(event) => change({ tagline: event.target.value })}
                  />
                </div>
              </PropertyBoxRow>
              <PropertyButton
                icon={<FileTextIcon />}
                label="Write-up"
                value={written ? <PropertyText>{writeUpStart(form.body)}</PropertyText> : "None"}
                tone={written ? "plain" : emptyTone("writeUp")}
                aria-haspopup="dialog"
                open={writing}
                onClick={() => setWriting(true)}
              />
              <PropertyBoxRow
                icon={<PhoneIcon />}
                label="Phone"
                value={form.phone.trim() ? <PropertyText>{form.phone.trim()}</PropertyText> : "None"}
                tone={form.phone.trim() ? "plain" : "empty"}
              >
                <div className="grid gap-2">
                  <FieldLabel htmlFor="person-phone" hint="Visitors see it on their page.">
                    Phone
                  </FieldLabel>
                  <Input
                    id="person-phone"
                    inputMode="tel"
                    maxLength={PERSON_PHONE_MAX}
                    placeholder="(416) 555-0100"
                    value={form.phone}
                    onChange={(event) => change({ phone: event.target.value })}
                  />
                </div>
              </PropertyBoxRow>
              <PropertyBoxRow
                icon={<GlobeIcon />}
                label="Website"
                value={form.website.trim() ? <PropertyText>{form.website.trim()}</PropertyText> : "None"}
                tone={form.website.trim() ? "plain" : "empty"}
              >
                <div className="grid gap-2">
                  <FieldLabel htmlFor="person-website">Website</FieldLabel>
                  <Input
                    id="person-website"
                    inputMode="url"
                    maxLength={PERSON_LINK_MAX}
                    placeholder="annalee.example"
                    value={form.website}
                    onChange={(event) => change({ website: event.target.value })}
                  />
                </div>
              </PropertyBoxRow>
              <PropertyBoxRow
                wide
                icon={<Share2Icon />}
                label="Social links"
                value={
                  form.socialLinks.length ? (
                    <PropertyText>
                      {form.socialLinks.map((link) => link.platform || link.url).filter(Boolean).join(", ") || "Not finished"}
                    </PropertyText>
                  ) : (
                    "None"
                  )
                }
                tone={form.socialLinks.length ? "plain" : "empty"}
              >
                <SocialLinksFields links={form.socialLinks} disabled={false} onChange={(socialLinks) => change({ socialLinks })} />
              </PropertyBoxRow>
              <PropertyMenuRow
                icon={<MousePointerClickIcon />}
                label="Main button"
                value={buttonProblem ? `${MAIN_BUTTON_LABELS[form.mainButton]}, not showing` : MAIN_BUTTON_LABELS[form.mainButton]}
                tone={buttonProblem ? "missing" : form.mainButton === "none" ? "empty" : "plain"}
                options={MAIN_BUTTONS.map((each) => ({ value: each, label: MAIN_BUTTON_LABELS[each] }))}
                selected={form.mainButton}
                onPick={(next) => change({ mainButton: readMainButton(next) })}
              />
              {form.mainButton === "book" ? (
                <PropertyBoxRow
                  icon={<MousePointerClickIcon />}
                  label="Booking link"
                  value={form.bookUrl.trim() ? <PropertyText>{form.bookUrl.trim()}</PropertyText> : "Missing"}
                  tone={form.bookUrl.trim() ? "plain" : "missing"}
                >
                  <div className="grid gap-2">
                    <FieldLabel htmlFor="person-book" hint="Where the Book button goes, such as their page on a booking site.">
                      Booking link
                    </FieldLabel>
                    <Input
                      id="person-book"
                      inputMode="url"
                      maxLength={PERSON_LINK_MAX}
                      value={form.bookUrl}
                      onChange={(event) => change({ bookUrl: event.target.value })}
                    />
                  </div>
                </PropertyBoxRow>
              ) : null}
              {buttonProblem ? <p className="px-2 pb-1 text-xs text-amber-700 dark:text-amber-300">{buttonProblem}</p> : null}
              {record.neighbourhoods.length ? (
                <PropertyBoxRow
                  icon={<MapIcon />}
                  label="Areas they serve"
                  value={
                    form.areaIds.length ? (
                      <PropertyText>
                        {record.neighbourhoods
                          .filter((area) => form.areaIds.includes(area.id))
                          .map((area) => area.name)
                          .join(", ")}
                      </PropertyText>
                    ) : (
                      "None"
                    )
                  }
                  tone={form.areaIds.length ? "plain" : "empty"}
                >
                  <p className="text-sm text-muted-foreground">For somebody who goes to the customer, such as a private chef.</p>
                  <CategoryTicks
                    categories={record.neighbourhoods.map((area) => ({ ...area, parentId: null }))}
                    chosen={form.areaIds}
                    noun="area"
                    disabled={false}
                    onChange={(areaIds) => change({ areaIds })}
                  />
                </PropertyBoxRow>
              ) : null}
              <PropertyBoxRow
                {...rowState("email")}
                icon={<MailIcon />}
                label="Private email"
                value={form.privateEmail.trim() ? <PropertyText>{form.privateEmail.trim()}</PropertyText> : "None"}
                tone={emailWrong ? "wrong" : form.privateEmail.trim() ? "plain" : "empty"}
              >
                <div className="grid gap-2">
                  <FieldLabel htmlFor="person-email">Private email</FieldLabel>
                  <Input
                    id="person-email"
                    type="email"
                    autoComplete="off"
                    maxLength={PERSON_EMAIL_MAX}
                    value={form.privateEmail}
                    aria-invalid={emailWrong || undefined}
                    onChange={(event) => change({ privateEmail: event.target.value })}
                  />
                  <p className="text-xs text-muted-foreground">Visitors never see this. It is for inviting them to take over their page.</p>
                </div>
              </PropertyBoxRow>
              {owner ? (
                <PropertyButton
                  icon={<BadgeCheckIcon />}
                  label="Looked after by"
                  value={<PropertyText>{`${owner.email}, since ${formatDate(owner.since)}`}</PropertyText>}
                  onClick={() =>
                    void navigate({ to: "/admin/people", search: { section: "claims", status: "approved", open: owner.claimId } })
                  }
                />
              ) : null}
              {published ? (
                <PropertyMenuRow
                  icon={<StarIcon />}
                  label="Featured"
                  value={<PropertyText>{featuredWords}</PropertyText>}
                  tone={featured.on || featured.paid ? "plain" : "empty"}
                  options={FEATURED_CHOICES}
                  selected={featured.on ? "yes" : "no"}
                  onPick={(next) => {
                    // Not one of the fields the record saves by itself: the switch is the admin's alone.
                    if ((next === "yes") !== featured.on) settle(() => savePersonFeatured(person.id, next === "yes"))
                  }}
                />
              ) : null}
              {form.photo ? (
                <PropertyBoxRow
                  icon={<CrosshairIcon />}
                  label="Photo focus"
                  value={form.photoFocus ? "Moved" : "Near the top"}
                  tone={form.photoFocus ? "plain" : "empty"}
                >
                  <PhotoFocusPicker
                    url={form.photo}
                    {...(form.photoFocus ?? PHOTO_FOCUS_START)}
                    start={PHOTO_FOCUS_START}
                    startLabel="Back to the start"
                    previews={[
                      { label: "Portrait", className: "flex-4", shape: "aspect-[3/4] rounded-md" },
                      { label: "Square", className: "flex-3", shape: "aspect-square rounded-md" },
                      { label: "Face", className: "flex-2", shape: "aspect-square rounded-full" },
                    ]}
                    onChange={(x, y) =>
                      change({ photoFocus: x === PHOTO_FOCUS_START.x && y === PHOTO_FOCUS_START.y ? null : { x, y } })
                    }
                  />
                </PropertyBoxRow>
              ) : null}
              <NewsletterPickLine kind="people" id={person.id} />
            </PropertyRows>

            <ListingPhotosRow
              main="main photo"
              one="more photo"
              max={PERSON_GALLERY_MAX}
              featuredImage={form.photo}
              gallery={form.gallery}
              missing={published && !form.photo}
              onFeaturedImage={(photo) => change({ photo, photoFocus: null })}
              onGallery={(gallery) => change({ gallery })}
            />

            <div className="grid grid-cols-[minmax(0,1fr)]">
              <PersonPlacesCard
                places={places}
                warning={published && everyPlaceClosed ? "Every place is closed for good." : null}
                onChange={setPlaces}
                onOpenListing={(id) => void navigate({ to: "/admin/listings", search: { open: id } })}
              />
              <ListingCustomCards
                noun="person"
                sections={sectionsFor(record.sections, form.roleIds)}
                values={form.customValues}
                onChange={(customValues) => change({ customValues })}
              />
            </div>
          </>
        }
        state={
          <>
            <AutoSaveWords
              state={address.saving ? "saving" : auto.state}
              ready={ready && !address.problem}
              why={why.words}
              onFix={why.fix}
            />
            <span className="text-muted-foreground">
              {status === "left" && person.leftReason
                ? `Off the lists · ${LEFT_REASON_LABELS[person.leftReason]}`
                : person.takeDownGrantedAt
                  ? `Asked to come down on ${formatDate(person.takeDownGrantedAt)}`
                  : PERSON_STATUS_LABELS[status]}
            </span>
          </>
        }
        footer={
          takeDowns.length ? (
            <>
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => settle(() => answerPersonTakeDown(person.id, false), onAnswered)}
              >
                {status === "draft" ? "Close the request" : "Keep it up"}
              </Button>
              {status === "draft" ? null : (
                <Button
                  type="button"
                  variant="destructive"
                  disabled={busy}
                  onClick={() => settle(() => answerPersonTakeDown(person.id, true), onAnswered)}
                >
                  Take it down
                </Button>
              )}
            </>
          ) : status === "draft" ? (
            <Button type="button" disabled={busy} onClick={() => publish()}>
              Publish
            </Button>
          ) : status === "left" ? (
            <Button type="button" variant="outline" disabled={busy} onClick={() => pickStatus("published")}>
              Put back on the lists
            </Button>
          ) : (
            <Button type="button" variant="outline" disabled={busy} onClick={() => pickStatus("draft")}>
              Unpublish
            </Button>
          )
        }
      />
      <LeaveListsWindow
        open={leaving}
        name={personName(form)}
        busy={busy}
        onOpenChange={setLeaving}
        onLeave={(reason) => settle(() => takeOffLists(person.id, reason))}
      >
        {featured.paid ? (
          <p className="text-sm text-amber-700 dark:text-amber-300">
            They paid to be featured until {formatDate(featured.paid.endsAt)}. That ends now, and nothing is refunded.
          </p>
        ) : null}
      </LeaveListsWindow>
      <ConfirmDialog
        open={askedDown}
        onOpenChange={setAskedDown}
        title="Publish somebody who asked to come down?"
        description={
          person.takeDownGrantedAt
            ? `${personName(form)} asked for this page to come down on ${formatDate(person.takeDownGrantedAt)}. Publishing puts it back on the site.`
            : null
        }
        confirmLabel="Publish anyway"
        loading={busy}
        onConfirm={() => publish(true)}
      />
      <Dialog open={writing} onOpenChange={setWriting}>
        <DialogContent variant="admin">
          <DialogHeader>
            <DialogTitle>Write-up</DialogTitle>
            <DialogDescription>The long text on their public page. It saves by itself.</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <DocumentEditor value={form.body} onChange={(body) => change({ body })} placeholder="Write about them…" />
          </DialogBody>
          <DialogFooter>
            <Button type="button" onClick={() => setWriting(false)}>
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

/** Opens a draft as visitors will see it, in a new tab (Part 15). */
function SeeDraft({ id, onOpen }: { id: string; onOpen: () => void }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button asChild variant="ghost" size="icon-sm">
          <a href={`/person-preview/${id}`} target="_blank" rel="noreferrer" aria-label="See the draft as a page in a new tab" onPointerDown={onOpen}>
            <ExternalLinkIcon className="size-4" />
          </a>
        </Button>
      </TooltipTrigger>
      <TooltipContent>See it as a page</TooltipContent>
    </Tooltip>
  )
}
