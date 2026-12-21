import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import {
  CircleDotIcon,
  ClockIcon,
  CopyIcon,
  FileTextIcon,
  FlagIcon,
  GlobeIcon,
  MailIcon,
  MapIcon,
  MapPinIcon,
  PhoneIcon,
  ShapesIcon,
  SparklesIcon,
  StarIcon,
  StoreIcon,
  TagIcon,
  Trash2Icon,
} from "lucide-react"

import { FooterState, RecordFrame } from "@/components/crm/record-frame"
import { CategoryCombobox } from "@/components/directory/category-combobox"
import { MenuLinksFields, SocialLinksFields } from "@/components/directory/contact-links-fields"
import { ListingCustomCards } from "@/components/directory/listing-custom-cards"
import { MapPinFields } from "@/components/directory/listing-details-fields"
import { ListingPhotosRow } from "@/components/directory/listing-photos-row"
import { ListingTypeChip } from "@/components/directory/listing-type-chip"
import { DetailNote, DetailRow, DetailRows } from "@/components/directory/listings-dashboard/detail-rows"
import {
  AutoSaveWords,
  PickGroup,
  RecordMenu,
  useAutoSave,
  type MenuAction,
} from "@/components/directory/listings-dashboard/section-parts"
import { RowText } from "@/components/directory/pick-search-row"
import {
  PropertyBoxRow,
  PropertyButton,
  PropertyChip,
  PropertyMenuRow,
  PropertyRows,
  PropertyText,
  type PropertyTone,
} from "@/components/directory/property-rows"
import { CharacterCount } from "@/components/shared/character-count"
import { PickRow, RowButton } from "@/components/shared/notes/pick-rows"
import { PanelCard } from "@/components/shared/panel-card"
import { RecordPreviewLink } from "@/components/shared/record-preview-link"
import { DocumentEditor } from "@/components/shared/rich-text-editor"
import { WeekdayHoursFields } from "@/components/shared/weekday-hours-fields"
import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { ErrorRow } from "@/components/ui/error-row"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { LoadingRow } from "@/components/ui/loading-row"
import { Textarea } from "@/components/ui/textarea"
import type { Category } from "@/lib/api/directory/categories"
import type { ListingType } from "@/lib/api/directory/listing-types"
import { getListingErrorMessage, loadFeaturedSpotEnd, saveListing, type ListingForEdit } from "@/lib/api/directory/listings"
import {
  getListingsDashboardErrorMessage,
  loadListingRecordFacts,
  type ListingRecordFacts,
} from "@/lib/api/directory/listings-dashboard"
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
import {
  DIRECTORY_LISTING_STATUSES,
  DIRECTORY_LISTING_STATUS_LABELS,
  type ListingStatus,
} from "@/lib/directory/listing-status"
import { LISTING_TYPE_COLOR_CHIPS } from "@/lib/directory/listing-types"
import { waitedText } from "@/lib/directory/listings-dashboard-page"
import type { ListingsSection } from "@/lib/directory/listings-dashboard-search"
import { hasWords, listingGaps, type NeedsWorkGap } from "@/lib/directory/needs-work"
import { LISTING_REPORT_REASON_LABELS } from "@/lib/directory/report-reasons"
import { slugFromTitle } from "@/lib/directory/slugs"
import { formatEventShortDay } from "@/lib/events/event-time"
import { formatDate } from "@/lib/format/format-time"
import { plural } from "@/lib/format/plural"
import { useLoad } from "@/lib/hooks/use-load"
import type { WrittenPageNode } from "@/lib/pages/written-page-body"
import { showErrorToast } from "@/lib/toast/error-toast"

/** Published stands out, closed reads as shut, and a draft stays quiet. */
const STATUS_CHIPS: Record<ListingStatus, string> = {
  published: LISTING_TYPE_COLOR_CHIPS.green,
  draft: LISTING_TYPE_COLOR_CHIPS.slate,
  closed: LISTING_TYPE_COLOR_CHIPS.red,
}

/** The link lines, in order. The other kinds and the social profiles are in the same box. */
const LINK_LINES: { type: MenuLinkType; label: string; icon: React.ReactNode }[] = [
  { type: "phone", label: "Phone", icon: <PhoneIcon /> },
  { type: "website", label: "Website", icon: <GlobeIcon /> },
  { type: "email", label: "Email", icon: <MailIcon /> },
]

const NO_TYPE = "none"
const RATING_LINE = "listing-line-rating"
const MAP_PIN_LINE = "listing-line-map-pin"

type Facts = { data: ListingRecordFacts | null; error: string | null; retry: () => void }

/**
 * One listing on the right of the Listings dashboard (Tyler, 18 Nov 2026:
 * "Match design pattern of the shell 1 to 1"), in the shell's record frame,
 * and every field saves itself, as the shell's contact and lead records do.
 *
 * - **Header:** the featured photo, the name, which a click renames, what the
 *   place is ("Portuguese · Dovercourt Village"), the public page's link, the
 *   ⋮ and the collapse button. The ⋮ holds Search description, Address part
 *   and Display order (Tyler, 21 Dec 2026: "these can stay in the 3 dot
 *   dropdown"), Owner, Saved by and Views, and Where it appears, then Duplicate and Delete listing.
 * - **Body:** every other field as a line, the way Travel's open activity reads
 *   (Tyler, 21 Dec 2026: "Too much of essestinals info is hidden in the 3 dot
 *   dropdown. I want to bring it out into the right panel. I want to list
 *   things like this"). That replaced his 24 Nov 2026 rule that kept every
 *   field in the ⋮. A line opens a small box, or a window for the write-up.
 *   Then the folding cards: one for each of the site's own sections, Claims
 *   and reports, left out when it has no rows.
 * - **Footer:** whether it is saved, and Publish or Unpublish. When a field
 *   stops the save, its words open that field.
 *
 * `workspace/docs/listings-dashboard.md` has the order of the lines.
 */
export function ListingRecord({
  listingId,
  title,
  categories,
  types,
  customSections,
  actions,
  onSaved,
}: {
  listingId: string
  /** The row's name, for the header while the record is read. */
  title: string
  categories: Category[]
  types: ListingType[]
  customSections: CustomSection[]
  /** Duplicate and Delete, from the list that owns them. */
  actions: { duplicate: () => void; remove: () => void; busy: boolean }
  onSaved: () => void
}) {
  // Wrapped, so a listing that is gone (an answer of null) is told apart
  // from one still being read.
  const read = useLoad(() => getListing(listingId).then((record) => ({ record })), getListingErrorMessage, {
    keys: [listingId],
  })
  const facts = useLoad(() => loadListingRecordFacts(listingId), getListingsDashboardErrorMessage, { keys: [listingId] })
  const record = read.data?.record

  if (!record) {
    return (
      <RecordFrame
        avatar={<StoreIcon aria-hidden />}
        title={title}
        hideLabel="Hide the listing"
        body={
          read.error ? (
            <ErrorRow message={read.error} onRetry={read.retry} />
          ) : read.data ? (
            <DetailNote>That listing no longer exists.</DetailNote>
          ) : (
            <LoadingRow label="Opening the listing…" />
          )
        }
      />
    )
  }

  return (
    <ListingForm
      key={listingId}
      record={record}
      categories={categories}
      types={types}
      customSections={customSections}
      facts={facts}
      actions={actions}
      onSaved={onSaved}
    />
  )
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
  actions,
  onSaved,
}: {
  record: ListingForEdit
  categories: Category[]
  types: ListingType[]
  customSections: CustomSection[]
  facts: Facts
  actions: { duplicate: () => void; remove: () => void; busy: boolean }
  onSaved: () => void
}) {
  const listing = record.listing
  const [title, setTitle] = React.useState(listing.title)
  const [slug, setSlug] = React.useState(listing.slug)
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
  const [writing, setWriting] = React.useState(false)
  /** The line the footer's words opened. Every other line opens itself. */
  const [fixing, setFixing] = React.useState<typeof RATING_LINE | typeof MAP_PIN_LINE | null>(null)

  const ratingInvalid = ratingTextIsInvalid(rating)
  const mapProblem = coordinatesProblem(latitude, longitude)
  const ready = !ratingInvalid && !mapProblem

  const value = {
    title,
    slug,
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

  const auto = useAutoSave({
    value,
    ready,
    message: getListingErrorMessage,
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

  const orderedCategories = React.useMemo(() => categoryTreeOrder(categories), [categories])
  const chosenCategories = orderedCategories.map(({ category }) => category).filter((category) => categoryIds.has(category.id))
  const type = types.find((each) => each.id === typeId) ?? null

  const pickStatus = (next: ListingStatus) => {
    // Closing ends a paid spot, so it asks before anything changes.
    if (next === "closed") setClosing(true)
    else setStatus(next)
  }

  const gaps = listingGaps({ status, featuredImage, hours, body, categories: chosenCategories.length })
  /** Amber for a gap the Needs work row lists, grey for anything else left empty. */
  const emptyTone = (gap: NeedsWorkGap): PropertyTone => (gaps.includes(gap) ? "missing" : "empty")
  const todaysHours = todaysHoursWords(hours, record.site.timeZone, new Date())
  const written = hasWords(body)
  const pinned = !mapProblem && Boolean(latitude.trim() && longitude.trim())

  /** The footer's words open the field that stops the save, wherever the panel is scrolled to. */
  const fix = () => {
    const line = ratingInvalid ? RATING_LINE : MAP_PIN_LINE
    document.getElementById(line)?.scrollIntoView({ block: "nearest" })
    setFixing(line)
  }
  const fixable = (line: typeof RATING_LINE | typeof MAP_PIN_LINE) => ({
    id: line,
    open: fixing === line,
    onOpenChange: (open: boolean) => setFixing(open ? line : null),
  })

  const menuActions: MenuAction[] = [
    { label: "Duplicate", icon: <CopyIcon className="size-4" />, onSelect: actions.duplicate, disabled: actions.busy },
    {
      label: "Delete listing",
      icon: <Trash2Icon className="size-4" />,
      destructive: true,
      onSelect: actions.remove,
      disabled: actions.busy,
    },
  ]

  return (
    <>
      <RecordFrame
        avatar={
          featuredImage ? (
            <img src={featuredImage} alt="" className="size-6 rounded-md object-cover" />
          ) : (
            <StoreIcon aria-hidden />
          )
        }
        title={title.trim() || "Untitled listing"}
        line={whatThePlaceIs(chosenCategories, primaryCategoryId, record.site.neighbourhoodCategoryId)}
        hideLabel="Hide the listing"
        onRename={async (name) => {
          if (name.length > LISTING_TITLE_MAX) {
            const words = `A name can hold ${LISTING_TITLE_MAX} letters. This one has ${name.length}.`
            showErrorToast(words)
            // Thrown so the header's box stays open on what was typed.
            throw new Error(words)
          }
          setTitle(name)
        }}
        actions={
          <>
            {/* A closed listing still has its page, so the link opens it. */}
            <RecordPreviewLink word="listing" path={`/directory/${slug}`} published={status !== "draft"} />
            <RecordMenu
              label="Listing menu"
              actions={menuActions}
              groups={
                <>
                  <PickGroup title="The listing">
                    <PickRow
                      label="Search description"
                      value={metaDescription.trim() ? <RowText>{metaDescription.trim()}</RowText> : "None"}
                      empty={!metaDescription.trim()}
                    >
                      <div className="grid gap-2">
                        <div className="flex items-center justify-between gap-2">
                          <FieldLabel htmlFor="listing-meta" hint="What a search result shows under the title. A sentence or two.">
                            Search description
                          </FieldLabel>
                          <CharacterCount value={metaDescription} max={LISTING_META_DESCRIPTION_MAX} />
                        </div>
                        <Textarea
                          id="listing-meta"
                          rows={4}
                          maxLength={LISTING_META_DESCRIPTION_MAX}
                          value={metaDescription}
                          className="resize-none"
                          onChange={(event) => setMetaDescription(event.target.value)}
                        />
                      </div>
                    </PickRow>
                    <PickRow label="Address part" value={<RowText>{slug}</RowText>}>
                      <div className="grid gap-2">
                        <FieldLabel
                          htmlFor="listing-slug"
                          hint="The public page's address part, like joes-diner. Changing it changes the page's address. Old links forward to the new one."
                        >
                          Address part
                        </FieldLabel>
                        {/* Never mid-word: a half-typed address would move the public page with every key. */}
                        <SavesWhenLeft id="listing-slug" value={slug} onSave={(next) => setSlug(next.trim() || slugFromTitle(title))} />
                      </div>
                    </PickRow>
                    <PickRow label="Display order" value={displayOrder.toLocaleString()}>
                      <div className="grid gap-2">
                        <FieldLabel htmlFor="listing-display-order">Display order</FieldLabel>
                        <SavesWhenLeft
                          id="listing-display-order"
                          inputMode="numeric"
                          value={String(displayOrder)}
                          onSave={(next) => setDisplayOrder(Math.max(-1_000_000, Math.min(1_000_000, Number.parseInt(next, 10) || 0)))}
                        />
                        <p className="text-xs text-muted-foreground">Lower numbers show first.</p>
                      </div>
                    </PickRow>
                  </PickGroup>
                  <PickGroup title="Owner and visitors">
                    <FactRows facts={facts} listingId={listing.id} title={title} />
                  </PickGroup>
                  <PickGroup title="Where it appears">
                    <ElsewhereRows facts={facts} />
                  </PickGroup>
                </>
              }
            />
          </>
        }
        bodyClassName="gap-3 pt-2"
        body={
          <>
            <PropertyRows>
              <PropertyMenuRow
                icon={<ShapesIcon />}
                label="Type"
                value={type ? <ListingTypeChip type={type} /> : "None"}
                tone={type ? "plain" : "empty"}
                options={[
                  ...types.map((each) => ({ value: each.id, label: <ListingTypeChip type={each} /> })),
                  ...(types.length ? [{ value: NO_TYPE, label: "No type" }] : []),
                ]}
                selected={type?.id ?? NO_TYPE}
                onPick={(next) => setTypeId(next === NO_TYPE ? null : next)}
                empty="Make types in the Types row."
              />
              <PropertyMenuRow
                icon={<CircleDotIcon />}
                label="Status"
                value={<PropertyChip className={STATUS_CHIPS[status]}>{DIRECTORY_LISTING_STATUS_LABELS[status]}</PropertyChip>}
                options={DIRECTORY_LISTING_STATUSES.map((each) => ({
                  value: each,
                  label: <PropertyChip className={STATUS_CHIPS[each]}>{DIRECTORY_LISTING_STATUS_LABELS[each]}</PropertyChip>,
                }))}
                selected={status}
                onPick={(next) => pickStatus(next as ListingStatus)}
              />
              <PropertyBoxRow
                icon={<TagIcon />}
                label="Categories"
                value={chosenCategories.length ? <CategoryChips categories={chosenCategories} primaryId={primaryCategoryId} /> : "None"}
                tone={chosenCategories.length ? "plain" : emptyTone("category")}
              >
                <div className="grid gap-2">
                  <FieldLabel htmlFor="listing-category-field">Categories</FieldLabel>
                  <p className="text-sm text-muted-foreground">
                    Where visitors find it when browsing. The starred one is the primary, the category its breadcrumb names.
                  </p>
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
                {...fixable(RATING_LINE)}
                icon={<StarIcon />}
                label="Rating"
                value={ratingInvalid ? "Not a rating" : rating.trim() || "None"}
                tone={ratingInvalid ? "wrong" : rating.trim() ? "plain" : "empty"}
              >
                <div className="grid gap-2">
                  <FieldLabel htmlFor="listing-rating" hint="Use a rating from a trusted editorial source. This is not a visitor review score.">
                    Rating
                  </FieldLabel>
                  <Input
                    id="listing-rating"
                    inputMode="decimal"
                    placeholder="4.3"
                    className="max-w-32"
                    value={rating}
                    aria-invalid={ratingInvalid}
                    onChange={(event) => setRating(event.target.value)}
                  />
                  {ratingInvalid ? <p className="text-xs text-destructive">{LISTING_RATING_ERROR}</p> : null}
                </div>
              </PropertyBoxRow>
              <PropertyBoxRow
                wide
                icon={<ClockIcon />}
                label="Hours"
                value={todaysHours ?? "None"}
                tone={todaysHours ? "plain" : emptyTone("hours")}
              >
                <p className="text-sm text-muted-foreground">
                  Turn on each open day. Closed days stay off and show as closed publicly.
                </p>
                <WeekdayHoursFields
                  idPrefix="listing-hours"
                  words={{ start: "Opens", end: "Closes" }}
                  newDay={{ open: "09:00", close: "17:00" }}
                  hours={hours}
                  disabled={false}
                  onChange={setHours}
                />
              </PropertyBoxRow>
              <PropertyBoxRow
                icon={<MapIcon />}
                label="Street address"
                value={address.trim() ? <PropertyText>{address.trim()}</PropertyText> : "None"}
                tone={address.trim() ? "plain" : "empty"}
              >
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
                {...fixable(MAP_PIN_LINE)}
                icon={<MapPinIcon />}
                label="Map pin"
                value={mapProblem ? "Not finished" : pinned ? "Pinned" : "None"}
                tone={mapProblem ? "wrong" : pinned ? "plain" : "empty"}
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
                    value={link ? <PropertyText>{link.more ? `${link.words} · ${link.more} more` : link.words}</PropertyText> : "None"}
                    tone={link ? "plain" : "empty"}
                  >
                    <MenuLinksFields links={menuLinks} disabled={false} onChange={setMenuLinks} />
                    <SocialLinksFields links={socialLinks} disabled={false} onChange={setSocialLinks} />
                  </PropertyBoxRow>
                )
              })}
              <PropertyButton
                icon={<FileTextIcon />}
                label="Write-up"
                value={written ? <PropertyText>{writeUpStart(body)}</PropertyText> : "None"}
                tone={written ? "plain" : emptyTone("writeUp")}
                aria-haspopup="dialog"
                open={writing}
                onClick={() => setWriting(true)}
              />
            </PropertyRows>

            <ListingPhotosRow
              featuredImage={featuredImage}
              gallery={gallery}
              missing={gaps.includes("photo")}
              onFeaturedImage={setFeaturedImage}
              onGallery={setGallery}
            />

            <FactLines facts={facts} title={title} />

            <div className="grid grid-cols-[minmax(0,1fr)]">
              {/* In the site's own order, the same place they sit on the public page. */}
              <ListingCustomCards sections={customSections} values={customValues} onChange={setCustomValues} />
              <ClaimsCard facts={facts} />
            </div>
          </>
        }
        footer={
          <>
            <FooterState>
              <AutoSaveWords
                state={auto.state}
                ready={ready}
                why={ratingInvalid ? "Fix the rating to save" : "Fix the map pin to save"}
                onFix={fix}
              />
            </FooterState>
            {status === "published" ? (
              <Button type="button" variant="outline" onClick={() => pickStatus("draft")}>
                Unpublish
              </Button>
            ) : (
              <Button type="button" onClick={() => pickStatus("published")}>
                Publish
              </Button>
            )}
          </>
        }
      />
      {closing ? (
        <CloseQuestion
          listingId={listing.id}
          onCancel={() => setClosing(false)}
          onClose={() => {
            setStatus("closed")
            setClosing(false)
          }}
        />
      ) : null}
      <Dialog open={writing} onOpenChange={setWriting}>
        <DialogContent variant="admin">
          <DialogHeader>
            <DialogTitle>Write-up</DialogTitle>
            <DialogDescription>The long text on the listing's public page. It saves by itself.</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <DocumentEditor value={body} onChange={setBody} placeholder="Write about this place…" />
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

/** The last category, then how many more there are (Tyler, 21 Dec 2026: "It should select the last one and says +3 more"). Its box lists them all. */
function CategoryChips({ categories, primaryId }: { categories: Category[]; primaryId: string | null }) {
  const last = [...categories].sort((a, b) => Number(b.id === primaryId) - Number(a.id === primaryId)).at(-1)
  if (!last) return null
  const more = categories.length - 1
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      <PropertyChip className="bg-secondary text-secondary-foreground">
        {last.id === primaryId ? <StarIcon className="size-3 shrink-0 fill-current" aria-label="Primary" /> : null}
        <span className="truncate">{last.name}</span>
      </PropertyChip>
      {more ? <span className="shrink-0 text-muted-foreground">+{more} more</span> : null}
    </span>
  )
}

/** A box whose words are kept when it is left or Enter is pressed, not with every key. */
function SavesWhenLeft({
  value,
  onSave,
  ...props
}: { value: string; onSave: (value: string) => void } & Pick<React.ComponentProps<"input">, "id" | "inputMode">) {
  const [draft, setDraft] = React.useState<string | null>(null)
  return (
    <Input
      {...props}
      value={draft ?? value}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => {
        if (draft !== null) onSave(draft)
        setDraft(null)
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur()
      }}
    />
  )
}

/**
 * "Close this listing?", before anything changes (Tyler, 21 Dec 2026, pick
 * 11). It opens at once and names the paid spot when the server answers,
 * because the open record can be a copy read before a spot was bought.
 */
function CloseQuestion({ listingId, onCancel, onClose }: { listingId: string; onCancel: () => void; onClose: () => void }) {
  const spot = useLoad(() => loadFeaturedSpotEnd(listingId).then((ends) => ({ ends })), getListingErrorMessage, { keys: [listingId] })
  return (
    <ConfirmDialog
      open
      onOpenChange={(open) => {
        if (!open) onCancel()
      }}
      title="Close this listing?"
      description="For a place that has shut for good. Its page stays up and says Permanently closed, without its hours or phone, and it leaves every list, the map and the site's search. Set Status back to Published to reopen it."
      confirmLabel="Close listing"
      onConfirm={onClose}
    >
      {spot.data?.ends ? (
        <p role="note" className="text-sm">
          Closing ends its featured spot, paid until {formatDate(spot.data.ends)}. No money is refunded.
        </p>
      ) : spot.error ? (
        <p role="note" className="text-sm">
          Could not check for a paid featured spot. If it has one, closing ends the spot and no money is refunded.
        </p>
      ) : null}
    </ConfirmDialog>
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

/** A fact that opens its own record in another row of the dashboard. */
function OpenRow({
  name,
  line,
  section,
  id,
  search,
}: {
  name: string
  line?: string
  section: ListingsSection
  id: string
  /** The row's own filter, so a record that is not waiting is still in its list. */
  search?: Record<string, string>
}) {
  const openRecord = useOpenRecordIn()
  return (
    <button
      type="button"
      className="flex w-full min-w-0 items-center gap-2 rounded-md px-1.5 py-1 text-left text-sm hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      onClick={() => openRecord(section, id, search)}
    >
      <span className="min-w-0 flex-1 truncate">{name}</span>
      {line ? <span className="shrink-0 text-xs text-muted-foreground">{line}</span> : null}
    </button>
  )
}

/** Who looks after it, who saved it and its views, in the ⋮ (Tyler, 21 Dec 2026: "move these back into the 3 dot dropdown"). */
function FactRows({ facts, listingId, title }: { facts: Facts; listingId: string; title: string }) {
  const openRecord = useOpenRecordIn()
  const data = facts.data
  if (!data) {
    const value = facts.error ? "Could not be read" : "Reading…"
    return ["Owner", "Saved by", "Views"].map((label) => <RowButton key={label} label={label} value={value} empty disabled open={false} />)
  }
  // Only a listing the Outreach row holds opens there. Any other owner is plain words.
  const invites = data.canInvite && !data.owner
  return (
    <>
      <RowButton
        label="Owner"
        value={data.owner ? <RowText>{data.owner.name}</RowText> : "Not claimed"}
        empty={!data.owner}
        disabled={!invites}
        open={false}
        aria-label={invites ? "Owner: Not claimed. Open its invitation" : undefined}
        onClick={() => openRecord("outreach", listingId, { q: searchForTitle(title) })}
      />
      <RowButton
        label="Saved by"
        value={data.saves ? `${data.savedBy.toLocaleString()} ${plural(data.savedBy, "person", "people")}` : "Nobody yet"}
        empty={!data.saves}
        disabled
        open={false}
      />
      <PickRow
        label="Views"
        value={data.views.all ? `${data.views.all.toLocaleString()} · ${data.views.week.toLocaleString()} this week` : "None yet"}
        empty={!data.views.all}
      >
        <DetailRows>
          <DetailRow label="Last 7 days" value={data.views.week.toLocaleString()} />
          <DetailRow label="Last 30 days" value={data.views.month.toLocaleString()} />
          <DetailRow label="Last year" value={data.views.year.toLocaleString()} />
          <DetailRow label="All time" value={data.views.all.toLocaleString()} />
        </DetailRows>
      </PickRow>
    </>
  )
}

/** Its paid spot and any listing it looks like. Most listings have neither, and then there is no line. */
function FactLines({ facts, title }: { facts: Facts; title: string }) {
  const openRecord = useOpenRecordIn()
  const data = facts.data
  if (!data) return facts.error ? <ErrorRow message={facts.error} onRetry={facts.retry} /> : null
  const { featured, looksLike } = data
  if (!featured && !looksLike.length) return null
  // Those rows show a page at a time, so the listing's name finds the record on them.
  const q = searchForTitle(title)
  return (
    <PropertyRows>
      {featured ? (
        <PropertyButton
          icon={<SparklesIcon />}
          label="Featured"
          value={featuredLineWords(featured)}
          onClick={() => openRecord("placements", featured.id, { q })}
        />
      ) : null}
      {looksLike.map((pair) => (
        <PropertyButton
          key={pair.pairId}
          icon={<CopyIcon />}
          label="Looks like"
          value={<PropertyText>{pair.title}</PropertyText>}
          onClick={() => openRecord("duplicates", pair.pairId, { q })}
        />
      ))}
    </PropertyRows>
  )
}

/** The guides it is in, its upcoming events and its live deals, in the ⋮. Each row opens its own record. */
function ElsewhereRows({ facts }: { facts: Facts }) {
  const openRecord = useOpenRecordIn()
  const navigate = useNavigate()
  const data = facts.data
  if (!data) return <RowButton label="Guides, events and deals" value={facts.error ? "Could not be read" : "Reading…"} empty disabled open={false} />
  if (!data.guides.length && !data.events.length && !data.deals.length) {
    return <RowButton label="Guides, events and deals" value="None" empty disabled open={false} />
  }
  return (
    <>
      {data.guides.map((guide) => (
        <RowButton key={guide.id} label="Guide" value={<RowText>{guide.title}</RowText>} open={false} onClick={() => openRecord("guides", guide.id)} />
      ))}
      {data.events.map((event) => (
        <RowButton
          key={event.id}
          // The events' own day, read as a calendar day. `formatDate` read the
          // stored "2026-09-18" as midnight in London, the day before in Toronto.
          label={`Event, ${formatEventShortDay(event.startDate)}`}
          value={<RowText>{event.title}</RowText>}
          open={false}
          onClick={() => void navigate({ to: "/admin/events", search: { open: event.id } })}
        />
      ))}
      {data.deals.map((deal) => (
        <RowButton key={deal.id} label="Deal" value={<RowText>{deal.title}</RowText>} open={false} onClick={() => openRecord("promotions", deal.id)} />
      ))}
    </>
  )
}

/** What people have asked about it: the owner's claim, waiting claims and open reports. Left out when there are none. */
function ClaimsCard({ facts }: { facts: Facts }) {
  const data = facts.data
  if (!data) return null
  const asked = (data.owner ? 1 : 0) + data.waitingClaims.length + data.reports.length
  if (!asked) return null
  return (
    <PanelCard storageId="listing-claims-reports" icon={<FlagIcon />} title="Claims and reports" meta={asked}>
      <div className="-mx-1.5 grid">
        {data.owner ? (
          <OpenRow name={`${data.owner.name}'s claim`} line="Approved" section="claims" id={data.owner.id} search={{ status: "all" }} />
        ) : null}
        {data.waitingClaims.map((claim) => (
          <OpenRow key={claim.id} name={`${claim.name}'s claim`} line={`Waiting ${waitedText(claim.at)}`} section="claims" id={claim.id} />
        ))}
        {data.reports.map((report) => (
          <OpenRow
            key={report.id}
            name={LISTING_REPORT_REASON_LABELS[report.reason as keyof typeof LISTING_REPORT_REASON_LABELS] ?? "Report"}
            line={waitedText(report.at)}
            section="reports"
            id={report.id}
          />
        ))}
      </div>
    </PanelCard>
  )
}
