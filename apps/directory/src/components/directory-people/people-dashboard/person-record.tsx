import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import {
  BadgeCheckIcon,
  CalendarXIcon,
  CheckIcon,
  CircleDotIcon,
  EyeOffIcon,
  GlobeIcon,
  LinkIcon,
  MailIcon,
  MapIcon,
  MousePointerClickIcon,
  PhoneIcon,
  QuoteIcon,
  ShapesIcon,
  Share2Icon,
  StarIcon,
  UserRoundIcon,
  UserRoundMinusIcon,
} from "lucide-react"

import { OpeningRecord, RecordFrame } from "@/components/crm/record-frame"
import { LeaveListsForm } from "@/components/directory-people/people-dashboard/leave-lists-form"
import { NamesFields } from "@/components/directory-people/people-dashboard/person-names"
import { PersonPlacesCard } from "@/components/directory-people/people-dashboard/person-places"
import { PersonRolesFields } from "@/components/directory-people/people-dashboard/person-roles-fields"
import { TakeDownCard } from "@/components/directory-people/people-dashboard/take-down-card"
import { PersonPhoto } from "@/components/directory-people/person-photo"
import { SamePersonNote } from "@/components/directory-people/same-person-note"
import { CategoryCombobox } from "@/components/directory/category-combobox"
import { SocialLinksFields } from "@/components/directory/contact-links-fields"
import { ListingCustomCards } from "@/components/directory/listing-custom-cards"
import { ListingPhotosRow } from "@/components/directory/listing-photos-row"
import { ListingTypeChip } from "@/components/directory/listing-type-chip"
import { ADDRESS_WHY, PageAddressRow, useAddressPart } from "@/components/directory/listings-dashboard/address-part"
import { MissingNotice } from "@/components/directory/missing-notice"
import { PhotoFocusPicker } from "@/components/directory/photo-focus-picker"
import { ViewsCard } from "@/components/directory/views-card"
import { WriteUpRow } from "@/components/directory/write-up-row"
import { NewsletterPickLine } from "@/components/newsletters/newsletter-picks"
import { QuestionDropdown } from "@/components/shared/clicked-dropdown"
import {
  PropertyBoxRow,
  PropertyButton,
  PropertyDate,
  PropertyFact,
  PropertyMenuRow,
  PropertyRows,
  PropertySaveRow,
} from "@/components/shared/property-rows"
import { PropertyTextRow } from "@/components/shared/property-text-row"
import { RecordDetails } from "@/components/shared/record-details"
import { type RecordAction, RecordFooter } from "@/components/shared/record-footer"
import { STATUS_DOT } from "@/components/shared/status-label"
import { changeOne, type RecordWork, useOpenForm } from "@/components/shared/three-panel/record-actions"
import { FieldLabel } from "@/components/ui/field-label"
import { savePersonFeatured } from "@/lib/api/directory-people/featured"
import {
  answerPersonTakeDown,
  changeManyPeople,
  getPersonErrorMessage,
  type PersonForAdmin,
  type PersonPatch,
  publishDraftPerson,
  putBackOnLists,
  savePerson,
  takeOffLists,
} from "@/lib/api/directory-people/people"
import {
  LEFT_REASON_LABELS,
  MAIN_BUTTON_LABELS,
  MAIN_BUTTONS,
  mainButtonProblem,
  PERSON_EMAIL_MAX,
  PERSON_GALLERY_MAX,
  PERSON_GAP_LABELS,
  PERSON_GAPS,
  PERSON_LINK_MAX,
  PERSON_PHONE_MAX,
  PERSON_STATUS_LABELS,
  PERSON_STATUSES,
  PERSON_TAGLINE_MAX,
  personFullName,
  type PersonGap,
  personName,
  personPublishProblem,
  type PersonStatus,
  readMainButton,
} from "@/lib/directory-people/person-fields"
import { PHOTO_FOCUS_START } from "@/lib/directory-people/person-photo"
import type { PeopleRole } from "@/lib/directory-people/person-roles"
import { toggled } from "@/lib/directory/category-tree"
import { sectionsFor } from "@/lib/directory/custom-fields"
import { hasWords } from "@/lib/directory/needs-work"
import { looksLikeEmail } from "@/lib/directory/submission-fields"
import { formatDate } from "@/lib/format/format-time"
import { useFormAutoSave } from "@/lib/hooks/use-auto-save"
import { useLoad } from "@/lib/hooks/use-load"
import { showErrorToast } from "@/lib/toast/error-toast"

const FEATURED_CHOICES = [
  { value: "yes", label: "Featured" },
  { value: "no", label: "Not featured" },
]

type PersonRecordProps = {
  roles: PeopleRole[]
  work: RecordWork
  /** What can be done to any person, the same from their row. */
  actionsOf: (person: ActionPerson) => RecordAction[]
  /** What the server holds changed, and the list shows it. */
  onSaved: () => void
  /** On Needs you: a request was answered, so this one leaves it and the next opens. */
  onAnswered?: () => void
}

/** What the actions need to know of a person. */
export type ActionPerson = { id: string; name: string; slug: string; status: PersonStatus }

/**
 * One person on the right of the People dashboard (task people/01, Part 2):
 * the fields as lines, the photos, the places and the site's own fields, saved
 * by themselves 700ms after the last change.
 */
export function PersonRecord({
  personId,
  name,
  read: readPerson,
  onGone,
  ...rest
}: PersonRecordProps & {
  personId: string
  name: string
  onGone: () => void
  read: (id: string) => Promise<PersonForAdmin | null>
}) {
  const { version } = rest.work
  // Wrapped, so a person who is gone (an answer of null) is told apart from one still being read.
  const read = useLoad(() => readPerson(personId).then((record) => ({ record, version })), getPersonErrorMessage, {
    keys: [personId, version],
  })
  const record = read.data?.record
  if (!record) {
    return (
      <OpeningRecord
        icon={<UserRoundIcon aria-hidden />}
        title={name}
        noun="person"
        error={read.error}
        onRetry={read.retry}
        gone={Boolean(read.data)}
        onGone={onGone}
      />
    )
  }
  return <PersonForm key={`${personId}-${read.data!.version}`} record={record} {...rest} />
}

function PersonForm({ record, roles, work, actionsOf, onSaved, onAnswered }: PersonRecordProps & { record: PersonForAdmin }) {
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
  const [openRow, setOpenRow] = React.useState<"names" | "roles" | "email" | "page-address" | null>(null)
  const rowState = (row: NonNullable<typeof openRow>) => ({
    open: openRow === row,
    onOpenChange: (open: boolean) => setOpenRow(open ? row : null),
  })
  /** What the open dropdown asks. */
  const [asking, setAsking] = React.useState<"leaving" | "asked-down" | null>(null)
  const { busy } = work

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
  const auto = useFormAutoSave({
    value,
    ready,
    describeError: getPersonErrorMessage,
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
  useOpenForm(work.openForm, person.id, auto.flush)

  /** Changes where they stand, once everything typed is saved. The record is read again after it. */
  const settle = (job: () => Promise<unknown>) =>
    work.act(person.id, async () => {
      await job()
      setAsking(null)
    })
  const publish = (evenSo = false) => {
    const problem = personPublishProblem({ ...form, roles: form.roleIds })
    if (problem) {
      showErrorToast(problem)
      setOpenRow(named ? "roles" : "names")
      return
    }
    if (person.takeDownGrantedAt && !evenSo) {
      setAsking("asked-down")
      return
    }
    settle(() => publishDraftPerson(person.id, evenSo))
  }
  const pickStatus = (next: PersonStatus) => {
    if (next === status) return
    if (next === "left") setAsking("leaving")
    else if (next === "draft") settle(() => changeOne(changeManyPeople([person.id], { kind: "status", status: "draft" })))
    else if (status === "left") settle(() => putBackOnLists(person.id))
    else publish()
  }

  /** What a published person still lacks, as the Needs work filter counts it. */
  const lacks = (gap: PersonGap) =>
    published &&
    record.gaps.includes(gap) &&
    {
      photo: !form.photo,
      writeUp: !hasWords(form.body),
      role: !main,
      closed: places.length > 0 && places.every((place) => place.listingStatus === "closed"),
    }[gap]
  const buttonProblem = mainButtonProblem(form)
  const stopped = !named
    ? { words: "Give them a name to save", fix: () => setOpenRow("names") }
    : roleNeeded
      ? { words: "Pick a role to save", fix: () => setOpenRow("roles") }
      : emailWrong
        ? { words: "Fix the private email to save", fix: () => setOpenRow("email") }
        : address.problem
          ? { words: ADDRESS_WHY, fix: () => setOpenRow("page-address") }
          : null

  const { featured, owner } = record
  /** The admin's own switch, then a spot they paid for, which runs whatever the switch says. */
  const featuredWords = [
    featured.on ? "Featured" : featured.paid ? "" : "Not featured",
    featured.paid ? `${featured.paid.plan ?? "A paid spot"}, to ${formatDate(featured.paid.endsAt)}` : "",
  ]
    .filter(Boolean)
    .join(", and ")

  const always = actionsOf({ id: person.id, name: personName(form) || "Unnamed person", slug: address.address, status }).map((action) =>
    // Here it can say which line is missing, and go to it.
    action.tick === "publish" && status === "draft" ? { ...action, act: () => publish() } : action
  )
  /** What waits for an answer stands in the footer, before what can always be done. */
  const answer = (approve: boolean) => {
    work.act(person.id, async () => {
      await answerPersonTakeDown(person.id, approve)
      onAnswered?.()
    })
  }
  const actions: RecordAction[] = [
    ...(takeDowns.length
      ? [
          {
            tick: "keep-up",
            label: status === "draft" ? "Close the request" : "Keep it up",
            icon: CheckIcon,
            pinned: true,
            busy,
            act: () => answer(false),
          },
          ...(status === "draft"
            ? []
            : [{ tick: "take-down", label: "Take it down", icon: EyeOffIcon, destructive: true, pinned: true, busy, act: () => answer(true) }]),
        ]
      : []),
    ...always.filter((action) => !action.destructive),
    ...(published
      ? [{ tick: "leave", label: "Take off the lists", short: "Off lists", icon: UserRoundMinusIcon, act: () => setAsking("leaving") }]
      : []),
    ...always.filter((action) => action.destructive),
  ]

  return (
    <>
      <RecordFrame
        avatar={
          <PersonPhoto person={form} color={main?.color} sizes="24px" className="size-6 rounded-full text-[0.625rem]" />
        }
        title={personFullName(form) || "Unnamed person"}
        line={[
          status === "left" && person.leftReason ? `Off the lists, ${LEFT_REASON_LABELS[person.leftReason].toLowerCase()}` : PERSON_STATUS_LABELS[status],
          main?.name,
        ]
          .filter(Boolean)
          .join(" · ")}
        hideLabel="Hide the person"
        status={{ label: PERSON_STATUS_LABELS[status], dot: STATUS_DOT[status === "published" ? "live" : "quiet"] }}
        body={
          <>
            {takeDowns.length ? <TakeDownCard requests={takeDowns} onTheSite={status !== "draft"} /> : null}
            <MissingNotice lines={PERSON_GAPS.filter(lacks).map((gap) => PERSON_GAP_LABELS[gap])} />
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
            <RecordDetails
              storageId="person-details"
              tabs={[
                {
                  key: "general",
                  name: "General",
                  openWhen: openRow === "names" || openRow === "roles",
                  lines: (
            <PropertyRows>
              <PropertyBoxRow
                {...rowState("names")}
                icon={<UserRoundIcon />}
                label="Name"
                value={named ? personFullName(form) : "Missing"}
                tone={named ? "plain" : "wrong"}
              >
                <NamesFields value={form} onChange={change} />
              </PropertyBoxRow>
              <PropertyMenuRow
                icon={<CircleDotIcon />}
                label="Status"
                value={PERSON_STATUS_LABELS[status]}
                options={PERSON_STATUSES.filter((each) => each !== "left" || status !== "draft").map((each) => ({
                  value: each,
                  label: PERSON_STATUS_LABELS[each],
                }))}
                selected={status}
                onPick={(next) => pickStatus(next as PersonStatus)}
              />
              <PropertyBoxRow
                {...rowState("roles")}
                icon={<ShapesIcon />}
                label="Roles"
                value={
                  main ? (
                    <span className="flex min-w-0 items-center gap-1">
                      <ListingTypeChip type={main} />
                      {heldRoles.length > 1 ? `+${heldRoles.length - 1}` : null}
                    </span>
                  ) : roleNeeded || lacks("role") ? (
                    "Missing"
                  ) : (
                    "None"
                  )
                }
                tone={main ? "plain" : roleNeeded ? "wrong" : lacks("role") ? "missing" : "empty"}
              >
                <PersonRolesFields roles={roles} picked={form.roleIds} onChange={(roleIds) => change({ roleIds })} />
              </PropertyBoxRow>
              {record.neighbourhoods.length ? (
                <PropertyBoxRow
                  icon={<MapIcon />}
                  label="Areas they serve"
                  value={
                    form.areaIds.length ? (
                      record.neighbourhoods
                        .filter((area) => form.areaIds.includes(area.id))
                        .map((area) => area.name)
                        .join(", ")
                    ) : (
                      "None"
                    )
                  }
                  tone={form.areaIds.length ? "plain" : "empty"}
                >
                  <div className="grid gap-2">
                    <FieldLabel htmlFor="person-area-field" hint="For somebody who goes to the customer, such as a private chef.">
                      Areas they serve
                    </FieldLabel>
                    <CategoryCombobox
                      idPrefix="person-area"
                      noun="area"
                      rows={record.neighbourhoods.map((area) => ({ category: { ...area, parentId: null }, depth: 0 }))}
                      checked={new Set(form.areaIds)}
                      onToggle={(id) => change({ areaIds: toggled(form.areaIds, id) })}
                    />
                  </div>
                </PropertyBoxRow>
              ) : null}
              {owner ? (
                <PropertyButton
                  icon={<BadgeCheckIcon />}
                  label="Looked after by"
                  value={`${owner.email}, since ${formatDate(owner.since)}`}
                  onClick={() =>
                    void navigate({ to: "/admin/people", search: { section: "claims", status: "approved", open: owner.claimId } })
                  }
                />
              ) : null}
              {published ? (
                <PropertyMenuRow
                  icon={<StarIcon />}
                  label="Featured"
                  value={featuredWords}
                  tone={featured.on || featured.paid ? "plain" : "empty"}
                  options={FEATURED_CHOICES}
                  selected={featured.on ? "yes" : "no"}
                  onPick={(next) => {
                    // Not one of the fields the record saves by itself: the switch is the admin's alone.
                    if ((next === "yes") !== featured.on) settle(() => savePersonFeatured(person.id, next === "yes"))
                  }}
                />
              ) : null}
              {person.takeDownGrantedAt ? (
                <PropertyFact icon={<CalendarXIcon />} label="Asked to come down" value={<PropertyDate value={person.takeDownGrantedAt} />} />
              ) : null}
              <NewsletterPickLine kind="people" id={person.id} />
              <PropertySaveRow state={address.saving ? "saving" : auto.state} stopped={stopped} />
              <ListingPhotosRow
                max={PERSON_GALLERY_MAX}
                featuredImage={form.photo}
                gallery={form.gallery}
                missing={lacks("photo")}
                settings={(photo) =>
                  photo === "featured" ? (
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
                  ) : null
                }
                onFeaturedImage={(photo) => change({ photo, photoFocus: null })}
                onGallery={(gallery) => change({ gallery })}
              />
            </PropertyRows>
                  ),
                },
                {
                  key: "contact",
                  name: "Contact",
                  openWhen: openRow === "email",
                  lines: (
            <PropertyRows>
              <PropertyTextRow
                icon={<PhoneIcon />}
                label="Phone"
                tip="Visitors see it on their page."
                value={form.phone}
                inputMode="tel"
                placeholder="(416) 555-0100"
                maxLength={PERSON_PHONE_MAX}
                onType={(phone) => change({ phone })}
              />
              <PropertyTextRow
                icon={<GlobeIcon />}
                label="Website"
                value={form.website}
                inputMode="url"
                placeholder="annalee.example"
                maxLength={PERSON_LINK_MAX}
                onType={(website) => change({ website })}
              />
              <PropertyBoxRow
                wide
                icon={<Share2Icon />}
                label="Social links"
                value={
                  form.socialLinks.length ? (
                    form.socialLinks.map((link) => link.platform || link.url).filter(Boolean).join(", ") || "Not finished"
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
                <PropertyTextRow
                  icon={<LinkIcon />}
                  label="Booking link"
                  tip="Where the Book button goes, such as their page on a booking site."
                  value={form.bookUrl}
                  shown={form.bookUrl.trim() ? undefined : "Missing"}
                  tone={form.bookUrl.trim() ? "plain" : "missing"}
                  inputMode="url"
                  maxLength={PERSON_LINK_MAX}
                  onType={(bookUrl) => change({ bookUrl })}
                />
              ) : null}
              {buttonProblem ? <p className="px-2 pb-1 text-xs text-amber-700 dark:text-amber-300">{buttonProblem}</p> : null}
              <PropertyTextRow
                {...rowState("email")}
                icon={<MailIcon />}
                label="Private email"
                tip="Visitors never see this. It is for inviting them to take over their page."
                value={form.privateEmail}
                tone={emailWrong ? "wrong" : undefined}
                inputMode="email"
                maxLength={PERSON_EMAIL_MAX}
                onType={(privateEmail) => change({ privateEmail })}
              />
            </PropertyRows>
                  ),
                },
                {
                  key: "page",
                  name: "Page",
                  openWhen: openRow === "page-address",
                  lines: (
            <PropertyRows>
              <PropertyTextRow
                icon={<QuoteIcon />}
                label="One line"
                tip="Shown under the name on their page."
                value={form.tagline}
                counted
                placeholder="Gentle care for nervous patients"
                maxLength={PERSON_TAGLINE_MAX}
                onType={(tagline) => change({ tagline })}
              />
              <WriteUpRow value={form.body} missing={lacks("writeUp")} placeholder="Write about them…" onChange={(body) => change({ body })} />
              <PageAddressRow
                {...rowState("page-address")}
                part={address}
                title={personName(form)}
                hint="The part after /people/ in their page's address. Old links forward to the new one."
              />
            </PropertyRows>
                  ),
                },
              ]}
            />
              <PersonPlacesCard
                places={places}
                warning={lacks("closed") ? "Every place is closed for good." : null}
                onChange={setPlaces}
                onOpenListing={(id) => void navigate({ to: "/admin/listings", search: { open: id } })}
              />
              <ListingCustomCards
                noun="person"
                sections={sectionsFor(record.sections, form.roleIds)}
                values={form.customValues}
                onChange={(customValues) => change({ customValues })}
              />
              <ViewsCard kind="person" id={person.id} />
          </>
        }
        footer={<RecordFooter kind="person" defaults={["publish", "page"]} label="More for this person" actions={actions} />}
      />
      {asking === "leaving" ? (
        <LeaveListsForm
          name={personName(form)}
          busy={busy}
          onClose={() => setAsking(null)}
          onLeave={(reason) => settle(() => takeOffLists(person.id, reason))}
        >
          {featured.paid ? (
            <p className="text-sm text-amber-700 dark:text-amber-300">
              They paid to be featured until {formatDate(featured.paid.endsAt)}. That ends now, and nothing is refunded.
            </p>
          ) : null}
        </LeaveListsForm>
      ) : null}
      <QuestionDropdown
        open={asking === "asked-down"}
        onOpenChange={() => setAsking(null)}
        title={`Publish ${personName(form)}?`}
        description={
          person.takeDownGrantedAt
            ? `They asked for this page to come down on ${formatDate(person.takeDownGrantedAt)}. Publishing puts it back on the site.`
            : null
        }
        confirmLabel="Publish anyway"
        loading={busy}
        onConfirm={() => publish(true)}
      />
    </>
  )
}
