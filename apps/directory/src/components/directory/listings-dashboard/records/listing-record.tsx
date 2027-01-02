import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import {
  ArrowDownNarrowWideIcon,
  BookmarkIcon,
  CircleDotIcon,
  ClockIcon,
  CopyIcon,
  FileTextIcon,
  FlagIcon,
  GlobeIcon,
  LinkIcon,
  MailIcon,
  MapPinIcon,
  PhoneIcon,
  SearchIcon,
  ShapesIcon,
  SignpostIcon,
  SparklesIcon,
  StarIcon,
  StoreIcon,
  TagIcon,
  UserIcon,
} from "lucide-react"

import { OpeningRecord, RecordFrame } from "@/components/crm/record-frame"
import { ListingPeopleCard } from "@/components/directory-people/listing-people-card"
import { CategoryWords } from "@/components/directory/categories-cell"
import { CategoryCombobox } from "@/components/directory/category-combobox"
import { MenuLinksFields, SocialLinksFields } from "@/components/directory/contact-links-fields"
import { ListingCustomCards } from "@/components/directory/listing-custom-cards"
import { MapPinFields } from "@/components/directory/listing-details-fields"
import { ListingPhotosRow } from "@/components/directory/listing-photos-row"
import { ListingTypeChip } from "@/components/directory/listing-type-chip"
import { ADDRESS_WHY, PageAddressRow, useAddressPart } from "@/components/directory/listings-dashboard/address-part"
import { CloseListingQuestion } from "@/components/directory/listings-dashboard/close-listing-question"
import { SavesWhenLeft } from "@/components/directory/listings-dashboard/section-parts"
import type { ActionListing } from "@/components/directory/listings-dashboard/use-listing-actions"
import { MissingNotice } from "@/components/directory/missing-notice"
import { ViewsCard } from "@/components/directory/views-card"
import { NewsletterPickLine } from "@/components/newsletters/newsletter-picks"
import { BoxProblem } from "@/components/shared/box-problem"
import { PanelCard, PanelHeading } from "@/components/shared/panel-card"
import {
  PropertyBoxRow,
  PropertyButton,
  PropertyFact,
  PropertyMenuRow,
  PropertyRows,
  PropertySaveRow,
  type PropertyTone,
} from "@/components/shared/property-rows"
import { PropertyTextRow } from "@/components/shared/property-text-row"
import { RecordDetails } from "@/components/shared/record-details"
import { type RecordAction, RecordFooter } from "@/components/shared/record-footer"
import { RecordTabs } from "@/components/shared/record-tabs"
import { DocumentEditor } from "@/components/shared/rich-text-editor"
import { STATUS_DOT } from "@/components/shared/status-label"
import { type RecordWork, useOpenForm } from "@/components/shared/three-panel/record-actions"
import { WeekdayHoursFields } from "@/components/shared/weekday-hours-fields"
import { ErrorRow } from "@/components/ui/error-row"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { getDashboardErrorMessage } from "@/lib/api/directory/dashboard-pages"
import type { Category } from "@/lib/api/directory/categories"
import type { ListingType } from "@/lib/api/directory/listing-types"
import { getListingErrorMessage, saveListing, type ListingForEdit } from "@/lib/api/directory/listings"
import { loadListingRecordFacts, type ListingRecordFacts } from "@/lib/api/directory/listings-dashboard"
import { categoryTreeOrder } from "@/lib/directory/category-tree"
import type { MenuLink, MenuLinkType, SocialLink } from "@/lib/directory/contact-links"
import { formCustomValues, type CustomSection, type CustomValues } from "@/lib/directory/custom-fields"
import { LISTING_META_DESCRIPTION_MAX, LISTING_TITLE_MAX } from "@/lib/directory/field-lengths"
import { forgetListings, getListing } from "@/lib/directory/listing-cache"
import { requireListingCoordinates, type ListingHours } from "@/lib/directory/listing-details"
import {
  featuredLineWords,
  firstLinkOfKind,
  searchForTitle,
  todaysHoursWords,
  whatThePlaceIs,
  writeUpStart,
} from "@/lib/directory/listing-lines"
import { LISTING_RATING_ERROR, listingRatingFromText } from "@/lib/directory/listing-rating"
import { DIRECTORY_LISTING_STATUSES, DIRECTORY_LISTING_STATUS_LABELS, type ListingStatus } from "@/lib/directory/listing-status"
import { waitedText, waitingWords } from "@/lib/format/waiting"
import type { ListingsSection } from "@/lib/directory/listings-dashboard-search"
import { hasWords, listingGaps, NEEDS_WORK_GAP_LABELS, type NeedsWorkGap } from "@/lib/directory/needs-work"
import { LISTING_REPORT_REASON_LABELS } from "@/lib/directory/report-reasons"
import { formatEventShortDay } from "@/lib/events/event-time"
import { plural } from "@/lib/format/plural"
import { useFormAutoSave } from "@/lib/hooks/use-auto-save"
import { useLoad } from "@/lib/hooks/use-load"
import type { WrittenPageNode } from "@/lib/pages/written-page-body"
import { POST_STAGE_LABELS } from "@/lib/posts/post-stages"
import { showErrorToast } from "@/lib/toast/error-toast"

/** The link lines, in order. The other kinds and the social profiles are in the same box. */
const LINK_LINES: { type: MenuLinkType; label: string; icon: React.ReactNode }[] = [
  { type: "phone", label: "Phone", icon: <PhoneIcon /> },
  { type: "website", label: "Website", icon: <GlobeIcon /> },
  { type: "email", label: "Email", icon: <MailIcon /> },
]

const NO_TYPE = "none"
const HIGHEST_ORDER = 1_000_000

/** A line another one can open, because it stops the save. */
type OpenRow = "title" | "rating" | "map-pin" | "page-address"

type Facts = { data: ListingRecordFacts | null; error: string | null; retry: () => void }

type ListingRecordProps = {
  categories: Category[]
  types: ListingType[]
  customSections: CustomSection[]
  work: RecordWork
  /** What can be done to any listing, the same from its row. */
  actionsOf: (listing: ActionListing) => RecordAction[]
  onSaved: () => void
}

/**
 * One listing on the right of the Listings dashboard. Every field is a line of
 * Details and saves itself, 700ms after the last change (Tyler, 21 Dec 2026:
 * "I want to bring it out into the right panel. I want to list things like
 * this"). Then who works there, where it appears, its claims and reports, the
 * site's own fields and its views.
 *
 * `workspace/docs/listings-dashboard.md` has the order of the lines.
 */
export function ListingRecord({
  listingId,
  title,
  onGone,
  ...rest
}: ListingRecordProps & {
  listingId: string
  /** The row's name, for the header while the record is read. */
  title: string
  onGone: () => void
}) {
  const { version } = rest.work
  // Wrapped, so a listing that is gone (an answer of null) is told apart
  // from one still being read.
  const read = useLoad(() => getListing(listingId).then((record) => ({ record, version })), getListingErrorMessage, {
    keys: [listingId, version],
  })
  const facts = useLoad(() => loadListingRecordFacts(listingId), getDashboardErrorMessage, { keys: [listingId, version] })
  const record = read.data?.record
  if (!record) {
    return (
      <OpeningRecord
        icon={<StoreIcon aria-hidden />}
        title={title}
        noun="listing"
        error={read.error}
        onRetry={read.retry}
        gone={Boolean(read.data)}
        onGone={onGone}
      />
    )
  }
  return <ListingForm key={`${listingId}-${read.data!.version}`} record={record} facts={facts} {...rest} />
}

function ratingTextIsInvalid(value: string) {
  try {
    listingRatingFromText(value)
    return false
  } catch {
    return true
  }
}

function coordinatesProblem(latitude: string, longitude: string) {
  try {
    requireListingCoordinates(latitude, longitude)
    return null
  } catch (error) {
    return error instanceof Error ? error.message : "Check the map pin."
  }
}

function ListingForm({
  record,
  categories,
  types,
  customSections,
  facts,
  work,
  actionsOf,
  onSaved,
}: ListingRecordProps & { record: ListingForEdit; facts: Facts }) {
  const listing = record.listing
  const [title, setTitle] = React.useState(listing.title)
  const [metaDescription, setMetaDescription] = React.useState(listing.metaDescription)
  const [rating, setRating] = React.useState(listing.rating === null ? "" : String(listing.rating))
  const [typeId, setTypeId] = React.useState(listing.typeId)
  const [status, setStatus] = React.useState<ListingStatus>(listing.status)
  const [displayOrder, setDisplayOrder] = React.useState(listing.displayOrder)
  const [featuredImage, setFeaturedImage] = React.useState(listing.featuredImage)
  const [gallery, setGallery] = React.useState<string[]>(listing.gallery)
  const [hours, setHours] = React.useState<ListingHours>(listing.hours)
  const [latitude, setLatitude] = React.useState(listing.latitude === null ? "" : String(listing.latitude))
  const [longitude, setLongitude] = React.useState(listing.longitude === null ? "" : String(listing.longitude))
  const [address, setAddress] = React.useState(listing.contactLinks.address)
  const [menuLinks, setMenuLinks] = React.useState<MenuLink[]>(listing.contactLinks.menuLinks)
  const [socialLinks, setSocialLinks] = React.useState<SocialLink[]>(listing.contactLinks.socialLinks)
  const [body, setBody] = React.useState<WrittenPageNode>(listing.body)
  const [customValues, setCustomValues] = React.useState<CustomValues>(() =>
    formCustomValues(customSections, listing.customValues)
  )
  const [categoryIds, setCategoryIds] = React.useState<Set<string>>(() => new Set(record.categoryIds))
  const [primaryCategoryId, setPrimaryCategoryId] = React.useState<string | null>(record.primaryCategoryId)
  const [closing, setClosing] = React.useState(false)
  /** The line that "Changes" opened, because it stops the save. Every other line opens itself. */
  const [openRow, setOpenRow] = React.useState<OpenRow | null>(null)
  const rowState = (row: OpenRow) => ({ open: openRow === row, onOpenChange: (open: boolean) => setOpenRow(open ? row : null) })

  const ratingInvalid = ratingTextIsInvalid(rating)
  const mapProblem = coordinatesProblem(latitude, longitude)
  // One that had no name when it opened still saves its other fields.
  const nameless = !title.trim() && Boolean(listing.title.trim())
  const ready = !nameless && !ratingInvalid && !mapProblem

  const value = {
    title,
    metaDescription,
    rating,
    typeId,
    status,
    displayOrder,
    featuredImage,
    gallery,
    hours,
    latitude,
    longitude,
    contactLinks: { address, menuLinks, socialLinks },
    body,
    customValues,
    // Sorted so choosing a category and dropping it is not read as an edit.
    categoryIds: [...categoryIds].sort(),
    primaryCategoryId: primaryCategoryId && categoryIds.has(primaryCategoryId) ? primaryCategoryId : null,
  }

  const savedTypeId = React.useRef(listing.typeId)
  const savedPin = React.useRef({ latitude, longitude })
  // What the owner, Featured and Looks like lines hang on, so only a change to one of these reads them again.
  const factsHangOn = (from: typeof value) => JSON.stringify([from.title, from.status, from.contactLinks, from.latitude, from.longitude])
  const factsReadFor = React.useRef(factsHangOn(value))

  const auto = useFormAutoSave({
    value,
    ready,
    describeError: getListingErrorMessage,
    save: async (next) => {
      const coordinates = requireListingCoordinates(next.latitude, next.longitude)
      const { rating: ratingText, latitude: _latitude, longitude: _longitude, typeId: nextTypeId, ...rest } = next
      // Forgotten before as well as after, so the record opened again while
      // this save is on its way is read fresh rather than from the old copy.
      forgetListings()
      const pinChanged = next.latitude !== savedPin.current.latitude || next.longitude !== savedPin.current.longitude
      const saved = await saveListing({
        id: listing.id,
        ...rest,
        // Sent only when it was picked here. A type deleted while this listing
        // is open would otherwise refuse every later save of any field.
        ...(nextTypeId === savedTypeId.current ? {} : { typeId: nextTypeId }),
        rating: listingRatingFromText(ratingText),
        // Sent only when it was changed here, which marks it as placed by hand.
        ...(pinChanged ? { latitude: coordinates?.latitude ?? null, longitude: coordinates?.longitude ?? null } : {}),
      })
      savedPin.current = { latitude: next.latitude, longitude: next.longitude }
      if (!pinChanged && (saved.latitude !== (coordinates?.latitude ?? null) || saved.longitude !== (coordinates?.longitude ?? null))) {
        // The server moved the pin to the street address. A pin typed since this save began is kept.
        const pin = { latitude: saved.latitude?.toString() ?? "", longitude: saved.longitude?.toString() ?? "" }
        savedPin.current = pin
        setLatitude((now) => (now === next.latitude ? pin.latitude : now))
        setLongitude((now) => (now === next.longitude ? pin.longitude : now))
      }
      savedTypeId.current = nextTypeId
      // The kept copy of the record is stale now, so the next open reads it again.
      forgetListings()
      if (factsHangOn(next) !== factsReadFor.current) {
        factsReadFor.current = factsHangOn(next)
        facts.retry()
      }
      onSaved()
    },
  })

  const pagePart = useAddressPart({
    id: "listing-slug",
    saved: listing.slug,
    save: async (slug) => {
      forgetListings()
      const saved = await saveListing({ id: listing.id, slug })
      forgetListings()
      onSaved()
      return saved.slug
    },
    message: getListingErrorMessage,
  })
  useOpenForm(work.openForm, listing.id, auto.flush)

  const orderedCategories = React.useMemo(() => categoryTreeOrder(categories), [categories])
  const chosenCategories = orderedCategories.map(({ category }) => category).filter((category) => categoryIds.has(category.id))
  const type = types.find((each) => each.id === typeId) ?? null
  const name = title.trim() || "Untitled listing"

  const pickStatus = (next: ListingStatus) => {
    // Closing ends a paid spot, so it asks before anything changes.
    if (next === "closed") setClosing(true)
    else setStatus(next)
  }

  const gaps = listingGaps({ status, featuredImage, hours, body, categories: chosenCategories.length })
  /** "Missing" in orange for a gap the Needs work list counts, a grey "None" for anything else left empty. */
  const empty = (gap: NeedsWorkGap): { value: string; tone: PropertyTone } =>
    gaps.includes(gap) ? { value: "Missing", tone: "missing" } : { value: "None", tone: "empty" }
  const plainOr = (words: string): { value: string; tone: PropertyTone } => (words ? { value: words, tone: "plain" } : { value: "None", tone: "empty" })
  const todaysHours = todaysHoursWords(hours, record.site.timeZone, new Date())
  const pinned = !mapProblem && Boolean(latitude.trim() && longitude.trim())

  return (
    <>
      <RecordFrame
        avatar={featuredImage ? <img src={featuredImage} alt="" className="size-6 rounded-md object-cover" /> : <StoreIcon aria-hidden />}
        title={name}
        line={[DIRECTORY_LISTING_STATUS_LABELS[status], whatThePlaceIs(chosenCategories, primaryCategoryId, record.site.neighbourhoodCategoryId)]
          .filter(Boolean)
          .join(" · ")}
        hideLabel="Hide the listing"
        status={{ label: DIRECTORY_LISTING_STATUS_LABELS[status], dot: STATUS_DOT[status === "published" ? "live" : "quiet"] }}
        onRename={async (next) => {
          if (next.length > LISTING_TITLE_MAX) {
            const words = `A name can hold ${LISTING_TITLE_MAX} letters. This one has ${next.length}.`
            showErrorToast(words)
            // Thrown so the header's box stays open on what was typed.
            throw new Error(words)
          }
          setTitle(next)
        }}
        body={
          <>
            <MissingNotice lines={gaps.map((gap) => NEEDS_WORK_GAP_LABELS[gap])} />
            <RecordDetails
              storageId="listing-details"
              tabs={[
                {
                  key: "general",
                  name: "General",
                  lines: (
                    <PropertyRows>
                      <PropertyTextRow
                        {...rowState("title")}
                        icon={<StoreIcon />}
                        label="Name"
                        value={title}
                        shown={title.trim() ? undefined : "Missing"}
                        tone={title.trim() ? "plain" : "wrong"}
                        maxLength={LISTING_TITLE_MAX}
                        onType={setTitle}
                      />
                      <PropertyMenuRow
                        icon={<CircleDotIcon />}
                        label="Status"
                        value={DIRECTORY_LISTING_STATUS_LABELS[status]}
                        options={DIRECTORY_LISTING_STATUSES.map((each) => ({ value: each, label: DIRECTORY_LISTING_STATUS_LABELS[each] }))}
                        selected={status}
                        onPick={(next) => pickStatus(next as ListingStatus)}
                      />
                      <PropertyMenuRow
                        icon={<ShapesIcon />}
                        label="Type"
                        value={type ? <ListingTypeChip type={type} /> : "None"}
                        tone={type ? "plain" : "empty"}
                        options={[
                          ...types.map((each) => ({ value: each.id, label: <ListingTypeChip type={each} /> })),
                          ...(types.length ? [{ value: NO_TYPE, label: "None" }] : []),
                        ]}
                        selected={type?.id ?? NO_TYPE}
                        onPick={(next) => setTypeId(next === NO_TYPE ? null : next)}
                        empty="Make a type first, under Listing types on the left."
                      />
                      <PropertyBoxRow
                        icon={<TagIcon />}
                        label="Categories"
                        {...(chosenCategories.length
                          ? { value: <CategoryWords categories={chosenCategories} primaryId={primaryCategoryId} /> }
                          : empty("category"))}
                      >
                        <div className="grid gap-2">
                          <FieldLabel
                            htmlFor="listing-category-field"
                            hint="Where visitors find it when browsing. The starred one is the primary, the category its breadcrumb names."
                          >
                            Categories
                          </FieldLabel>
                          <CategoryCombobox
                            idPrefix="listing-category"
                            rows={orderedCategories}
                            checked={categoryIds}
                            primary={{ id: primaryCategoryId, onChange: setPrimaryCategoryId }}
                            onToggle={(id) => {
                              const next = new Set(categoryIds)
                              if (next.delete(id)) {
                                if (id === primaryCategoryId) setPrimaryCategoryId(null)
                              } else next.add(id)
                              setCategoryIds(next)
                            }}
                          />
                        </div>
                      </PropertyBoxRow>
                      <PropertyBoxRow
                        {...rowState("rating")}
                        icon={<StarIcon />}
                        label="Rating"
                        {...(ratingInvalid ? { value: "Not a rating", tone: "wrong" } : plainOr(rating.trim()))}
                      >
                        <div className="grid gap-2">
                          <FieldLabel htmlFor="listing-rating" hint="Use a rating from a trusted editorial source. This is not a visitor review score.">
                            Rating
                          </FieldLabel>
                          <Input
                            id="listing-rating"
                            autoFocus
                            inputMode="decimal"
                            placeholder="4.3"
                            className="max-w-32"
                            value={rating}
                            aria-invalid={ratingInvalid}
                            aria-describedby={ratingInvalid ? "listing-rating-problem" : undefined}
                            onChange={(event) => setRating(event.target.value)}
                          />
                          <BoxProblem id="listing-rating" words={ratingInvalid ? LISTING_RATING_ERROR : undefined} />
                        </div>
                      </PropertyBoxRow>
                      <FactLines facts={facts} listingId={listing.id} title={title} />
                      <PropertyBoxRow icon={<ArrowDownNarrowWideIcon />} label="Display order" value={displayOrder.toLocaleString()}>
                        <div className="grid gap-2">
                          <FieldLabel htmlFor="listing-display-order" hint="Lower numbers show first.">
                            Display order
                          </FieldLabel>
                          <SavesWhenLeft
                            id="listing-display-order"
                            inputMode="numeric"
                            value={String(displayOrder)}
                            onSave={(next) =>
                              setDisplayOrder(Math.max(-HIGHEST_ORDER, Math.min(HIGHEST_ORDER, Number.parseInt(next, 10) || 0)))
                            }
                          />
                        </div>
                      </PropertyBoxRow>
                      <NewsletterPickLine kind="listings" id={listing.id} />
                      <PropertySaveRow
                        state={pagePart.saving ? "saving" : auto.state}
                        stopped={
                          nameless
                            ? { words: "Give it a name to save", fix: () => setOpenRow("title") }
                            : ratingInvalid
                            ? { words: "Fix the rating to save", fix: () => setOpenRow("rating") }
                            : mapProblem
                              ? { words: "Fix the map pin to save", fix: () => setOpenRow("map-pin") }
                              : pagePart.problem
                                ? { words: ADDRESS_WHY, fix: () => setOpenRow("page-address") }
                                : null
                        }
                      />
                      <ListingPhotosRow
                        featuredImage={featuredImage}
                        gallery={gallery}
                        missing={gaps.includes("photo")}
                        onFeaturedImage={setFeaturedImage}
                        onGallery={setGallery}
                      />
                    </PropertyRows>
                  ),
                },
                {
                  key: "visit",
                  name: "Visit",
                  openWhen: openRow === "map-pin",
                  lines: (
                    <>
                      <PropertyRows>
                        <PropertyBoxRow wide icon={<ClockIcon />} label="Hours" {...(todaysHours ? { value: todaysHours } : empty("hours"))}>
                          <div className="grid gap-2">
                            <FieldLabel hint="Turn on each open day. Closed days stay off and show as closed publicly.">Hours</FieldLabel>
                            <WeekdayHoursFields
                              idPrefix="listing-hours"
                              words={{ start: "Opens", end: "Closes" }}
                              newDay={{ open: "09:00", close: "17:00" }}
                              hours={hours}
                              disabled={false}
                              onChange={setHours}
                            />
                          </div>
                        </PropertyBoxRow>
                        <PropertyBoxRow icon={<SignpostIcon />} label="Address" {...plainOr(address.trim())}>
                          <div className="grid gap-2">
                            <FieldLabel
                              htmlFor="listing-address"
                              hint="Shown as text on the page. A Get directions link, added in the Phone, Website or Email line, is what makes it clickable."
                            >
                              Street address
                            </FieldLabel>
                            {/* Never mid-word: each address saved is looked up for the map pin. */}
                            <SavesWhenLeft id="listing-address" value={address} onSave={setAddress} />
                          </div>
                        </PropertyBoxRow>
                        <PropertyBoxRow
                          {...rowState("map-pin")}
                          icon={<MapPinIcon />}
                          label="Map pin"
                          {...(mapProblem ? { value: "Not finished", tone: "wrong" } : plainOr(pinned ? "Pinned" : ""))}
                        >
                          <MapPinFields
                            latitude={latitude}
                            longitude={longitude}
                            fromAddress={record.site.pinsFromAddress}
                            disabled={false}
                            onLatitudeChange={setLatitude}
                            onLongitudeChange={setLongitude}
                          />
                        </PropertyBoxRow>
                      </PropertyRows>
                      {/* A fourth tab has no place, so how to reach the place is under the tab about going there. */}
                      <div className="grid grid-cols-[minmax(0,1fr)] gap-2">
                        <PanelHeading>Contact</PanelHeading>
                        <PropertyRows>
                          {LINK_LINES.map((line) => {
                            const link = firstLinkOfKind(menuLinks, line.type)
                            return (
                              // Each opens the whole list, so a directions link, a link of
                              // its own and the social profiles are reached from any of them.
                              <PropertyBoxRow
                                key={line.type}
                                wide
                                icon={line.icon}
                                label={line.label}
                                {...plainOr(link ? (link.more ? `${link.words} · ${link.more} more` : link.words) : "")}
                              >
                                <MenuLinksFields links={menuLinks} disabled={false} onChange={setMenuLinks} />
                                <SocialLinksFields links={socialLinks} disabled={false} onChange={setSocialLinks} />
                              </PropertyBoxRow>
                            )
                          })}
                        </PropertyRows>
                      </div>
                    </>
                  ),
                },
                {
                  key: "page",
                  name: "Page",
                  openWhen: openRow === "page-address",
                  lines: (
                    <PropertyRows>
                      <PropertyBoxRow
                        wide="writing"
                        icon={<FileTextIcon />}
                        label="Description"
                        {...(hasWords(body) ? { value: writeUpStart(body) } : empty("writeUp"))}
                      >
                        <DocumentEditor value={body} onChange={setBody} placeholder="Write about this place…" />
                      </PropertyBoxRow>
                      <PropertyTextRow
                        icon={<SearchIcon />}
                        label="Search description"
                        tip="What a search result shows under the title. A sentence or two."
                        value={metaDescription}
                        multiline
                        maxLength={LISTING_META_DESCRIPTION_MAX}
                        counted
                        onType={setMetaDescription}
                      />
                      <PageAddressRow
                        {...rowState("page-address")}
                        part={pagePart}
                        title={title}
                        hint="The part after /directory/ in the page's address, like joes-diner. Old links forward to the new one."
                      />
                    </PropertyRows>
                  ),
                },
              ]}
            />
            {facts.error ? <ErrorRow message={facts.error} onRetry={facts.retry} /> : null}
            <ListingPeopleCard listingId={listing.id} />
            <LinkedCards facts={facts} />
            {/* In the site's own order, the same place they sit on the public page. */}
            <ListingCustomCards sections={customSections} values={customValues} onChange={setCustomValues} />
            <ViewsCard kind="listing" id={listing.id} />
          </>
        }
        footer={
          <RecordFooter
            kind="listing"
            defaults={["publish", "page"]}
            label="More for this listing"
            actions={actionsOf({ id: listing.id, title: name, slug: pagePart.address, status }).map((action) =>
              // The status is one of the fields the open record saves by itself.
              action.tick === "publish" ? { ...action, act: () => pickStatus(status === "published" ? "draft" : "published") } : action
            )}
          />
        }
      />
      {closing ? (
        <CloseListingQuestion
          listingId={listing.id}
          name={title}
          onBefore={auto.flush}
          onCancel={() => setClosing(false)}
          onClosed={() => {
            setStatus("closed")
            setClosing(false)
          }}
        />
      ) : null}
    </>
  )
}

/** Opens a record of another row of the dashboard. */
function useOpenRecordIn() {
  const navigate = useNavigate()
  return (section: ListingsSection, id: string, search?: Record<string, string>) =>
    void navigate({
      to: "/admin/listings",
      search: { ...(section === "listings" ? {} : { section }), ...search, open: id },
    })
}

/** A row of a card that opens its own record, with what it is on the right. */
function LinkedRow({ name, line, onOpen }: { name: string; line: string; onOpen: () => void }) {
  return (
    <button
      type="button"
      className="flex w-full min-w-0 cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 text-left text-sm hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset"
      onClick={onOpen}
    >
      <span className="min-w-0 flex-1 truncate">{name}</span>
      <span className="shrink-0 text-xs text-muted-foreground">{line}</span>
    </button>
  )
}

/** What the rest of the site knows about it: its paid spot, any listing it looks like, who looks after it and who saved it. */
function FactLines({ facts, listingId, title }: { facts: Facts; listingId: string; title: string }) {
  const openRecord = useOpenRecordIn()
  const data = facts.data
  if (!data) return null
  // Those lists show a page at a time, so the listing's name finds the record on them.
  const q = searchForTitle(title)
  const owner = { icon: <UserIcon />, label: "Owner" }
  return (
    <>
      {data.featured ? (
        <PropertyButton
          icon={<SparklesIcon />}
          label="Featured"
          value={featuredLineWords(data.featured)}
          onClick={() => openRecord("placements", data.featured!.id, { q })}
        />
      ) : null}
      {data.looksLike.map((pair) => (
        <PropertyButton
          key={pair.pairId}
          icon={<CopyIcon />}
          label="Looks like"
          value={pair.title}
          onClick={() => openRecord("duplicates", pair.pairId, { q })}
        />
      ))}
      {/* Only a listing Outreach holds opens there. Any other owner is plain words. */}
      {data.canInvite && !data.owner ? (
        <PropertyButton
          {...owner}
          value="Not claimed"
          tone="empty"
          aria-label="Owner: Not claimed. Open its invitation"
          onClick={() => openRecord("outreach", listingId, { q })}
        />
      ) : (
        <PropertyFact {...owner} value={data.owner?.name ?? "Not claimed"} tone={data.owner ? "plain" : "empty"} />
      )}
      <PropertyFact
        icon={<BookmarkIcon />}
        label="Saved by"
        value={data.saves ? `${data.savedBy.toLocaleString()} ${plural(data.savedBy, "person", "people")}` : "Nobody yet"}
        tone={data.saves ? "plain" : "empty"}
      />
    </>
  )
}

/**
 * What the listing is linked to. Where it appears: the posts with its card in,
 * its upcoming events and its live deals. Claims and reports: the owner's
 * claim, waiting claims and open reports. Each row opens its own record.
 *
 * With both, they are the two tabs of one block (Tyler, 1 Jan 2027: "Consolidate
 * them into as one blocks with 3 tabs that make sense"). One alone keeps its own
 * heading and count, and with neither nothing is drawn.
 */
function LinkedCards({ facts }: { facts: Facts }) {
  const openRecord = useOpenRecordIn()
  const navigate = useNavigate()
  const data = facts.data
  if (!data) return null
  const count = data.posts.length + data.events.length + data.deals.length
  const asked = (data.owner ? 1 : 0) + data.waitingClaims.length + data.reports.length
  const appears = count ? (
    <div className="-mx-1.5 grid">
      {data.posts.map(({ id, title, tab }) => (
        <LinkedRow
          key={id}
          name={title}
          line={tab ? `Post, ${POST_STAGE_LABELS[tab]}` : "Post"}
          onOpen={() => void navigate({ to: "/admin/posts", search: { tab, open: id } })}
        />
      ))}
      {data.events.map((event) => (
        <LinkedRow
          key={event.id}
          name={event.title}
          // The event's own day, read as a calendar day. `formatDate` read the
          // stored "2026-09-18" as midnight in London, the day before in Toronto.
          line={`Event, ${formatEventShortDay(event.startDate)}`}
          onOpen={() => void navigate({ to: "/admin/events", search: { open: event.id } })}
        />
      ))}
      {data.deals.map((deal) => (
        <LinkedRow key={deal.id} name={deal.title} line="Deal" onOpen={() => openRecord("promotions", deal.id)} />
      ))}
    </div>
  ) : null
  const claims = asked ? (
    <div className="-mx-1.5 grid">
      {data.owner ? (
        <LinkedRow name={`${data.owner.name}'s claim`} line="Approved" onOpen={() => openRecord("claims", data.owner!.id, { status: "all" })} />
      ) : null}
      {data.waitingClaims.map((claim) => (
        <LinkedRow key={claim.id} name={`${claim.name}'s claim`} line={waitingWords(claim.at)} onOpen={() => openRecord("claims", claim.id)} />
      ))}
      {data.reports.map((report) => (
        <LinkedRow
          key={report.id}
          name={LISTING_REPORT_REASON_LABELS[report.reason as keyof typeof LISTING_REPORT_REASON_LABELS] ?? "Report"}
          line={waitedText(report.at)}
          onOpen={() => openRecord("reports", report.id)}
        />
      ))}
    </div>
  ) : null
  if (appears && claims) {
    return (
      <RecordTabs
        storageId="listing-linked"
        icon={<LinkIcon />}
        title="Linked"
        tabs={[
          { key: "appears", name: "Where it appears", count, lines: appears },
          { key: "claims", name: "Claims and reports", count: asked, lines: claims },
        ]}
      />
    )
  }
  return (
    <>
      {appears ? (
        <PanelCard storageId="listing-appears" icon={<LinkIcon />} title="Where it appears" meta={count}>
          {appears}
        </PanelCard>
      ) : null}
      {claims ? (
        <PanelCard storageId="listing-claims-reports" icon={<FlagIcon />} title="Claims and reports" meta={asked}>
          {claims}
        </PanelCard>
      ) : null}
    </>
  )
}
