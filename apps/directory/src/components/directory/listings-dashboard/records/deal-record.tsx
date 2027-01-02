import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import {
  BadgePercentIcon,
  CalendarDaysIcon,
  CalendarOffIcon,
  CircleDotIcon,
  ClockIcon,
  FileTextIcon,
  LockIcon,
  ScaleIcon,
  ScanLineIcon,
  StarIcon,
  StoreIcon,
  TagIcon,
  TicketIcon,
  UserIcon,
  UsersIcon,
} from "lucide-react"

import { OpeningRecord, RecordFrame } from "@/components/crm/record-frame"
import { ListingPhotosRow } from "@/components/directory/listing-photos-row"
import { ListingPicker } from "@/components/directory/listing-picker"
import { ADDRESS_WHY, PageAddressRow, useAddressPart } from "@/components/directory/listings-dashboard/address-part"
import { NewsletterPickLine } from "@/components/newsletters/newsletter-picks"
import { COUNTER_TIP, CounterForm } from "@/components/promotions/counter-panel"
import {
  CODE_MAX,
  DealClaimsFields,
  DealHeadlineFields,
  DealTimesFields,
  DESCRIPTION_MAX,
  headlinePreview,
  SMALL_PRINT_MAX,
} from "@/components/promotions/deal-fields"
import { WhoClaimedList } from "@/components/promotions/who-claimed"
import { CharacterCount } from "@/components/shared/character-count"
import { QuestionDropdown } from "@/components/shared/clicked-dropdown"
import { PanelCard } from "@/components/shared/panel-card"
import {
  PropertyBoxRow,
  PropertyDayRow,
  PropertyFact,
  PropertyMenuRow,
  PropertyRows,
  PropertySaveRow,
} from "@/components/shared/property-rows"
import { PropertyTextRow } from "@/components/shared/property-text-row"
import { RecordDetails } from "@/components/shared/record-details"
import { RecordNotice } from "@/components/shared/record-status"
import { type RecordAction, RecordFooter } from "@/components/shared/record-footer"
import { STATUS_DOT } from "@/components/shared/status-label"
import { type RecordWork, useOpenForm } from "@/components/shared/three-panel/record-actions"
import { Button } from "@/components/ui/button"
import { FieldLabel } from "@/components/ui/field-label"
import { Textarea } from "@/components/ui/textarea"
import type { ListingChoice } from "@/lib/api/posts/posts"
import { type DealClaim, removeDealClaim } from "@/lib/api/promotions/claims"
import {
  getPromotionErrorMessage,
  loadListingHoursForDeal,
  type PromotionSummary,
  type PromotionWindowData,
  reopenEndedPromotion,
  savePromotion,
  savePromotionAddress,
} from "@/lib/api/promotions/promotions"
import { dayForPicker, dayFromPicker } from "@/lib/events/picker-day"
import { formatDate } from "@/lib/format/format-time"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useFormAutoSave } from "@/lib/hooks/use-auto-save"
import { useLoad } from "@/lib/hooks/use-load"
import { codesClaimedText } from "@/lib/promotions/claim-fields"
import { dealContentFrom, type DealContentFields, dealContentInput } from "@/lib/promotions/deal-content"
import { dealAdminDaysText } from "@/lib/promotions/deal-days"
import { shownHeadline } from "@/lib/promotions/deal-headline"
import { MAX_PROMOTION_TITLE } from "@/lib/promotions/deal-limits"
import { dealProblems } from "@/lib/promotions/deal-problems"
import { dealStage, dealTimesLines, hasDealTimes } from "@/lib/promotions/deal-times"

export type DealStatus = PromotionSummary["status"]
export const DEAL_STATUS_LABELS: Record<DealStatus, string> = { draft: "Draft", published: "Published" }
export const DEAL_STATUS_OPTIONS = (["published", "draft"] as const).map((value) => ({ value, label: DEAL_STATUS_LABELS[value] }))

/** What the actions need to know of a deal. */
export type ActionDeal = Pick<PromotionSummary, "id" | "title" | "slug" | "status" | "listingId">

type DealRecordProps = {
  /** The site's wall clock, so the header says the deal has ended, as its row does. */
  now: string
  work: RecordWork
  /** What can be done to any deal, the same from its row. */
  actionsOf: (deal: ActionDeal) => RecordAction[]
  onSaved: () => void
}

/** A line another one can open, because it stops the save. */
type OpenRow = "title" | "headline" | "start" | "end" | "times" | "claims" | "page-address"

/**
 * One deal on the right of the Listings dashboard: each field a line of
 * Details, saving itself 700ms after the last change. Then the counter and
 * who claimed it, while the deal is one visitors claim.
 */
export function DealRecord({
  dealId,
  title,
  read: readDeal,
  onGone,
  ...rest
}: DealRecordProps & {
  dealId: string
  /** The row's name, for the header while the record is read. */
  title: string
  /** The row's own read, which a hover may have started already. */
  read: (id: string) => Promise<PromotionWindowData | null>
  onGone: () => void
}) {
  const { version } = rest.work
  // Wrapped, so a deal that is gone (an answer of null) is told apart from one still being read.
  const read = useLoad(() => readDeal(dealId).then((record) => ({ record, version })), getPromotionErrorMessage, { keys: [dealId, version] })
  const record = read.data?.record
  if (!record) {
    return (
      <OpeningRecord
        icon={<TagIcon aria-hidden />}
        title={title}
        noun="deal"
        error={read.error}
        onRetry={read.retry}
        gone={Boolean(read.data)}
        onGone={onGone}
      />
    )
  }
  return <DealForm key={`${dealId}-${read.data!.version}`} record={record} {...rest} />
}

type DealFields = DealContentFields & { listingId: string; status: DealStatus; featured: boolean }

function DealForm({ record, now, work, actionsOf, onSaved }: DealRecordProps & { record: PromotionWindowData }) {
  const navigate = useNavigate()
  const promotion = record.promotion
  const [fields, setFields] = React.useState<DealFields>(() => ({
    ...dealContentFrom(promotion),
    listingId: promotion.listingId,
    status: promotion.status,
    featured: promotion.featured,
  }))
  const [picked, setPicked] = React.useState<ListingChoice | null>(record.listing)
  const [claims, setClaims] = React.useState<DealClaim[]>(record.claims)
  /** Taking a claim away frees the place at once and can't be undone, so it asks. */
  const [taking, setTaking] = React.useState<DealClaim | null>(null)
  const [copyHours, copyingHours] = useAsyncAction(getPromotionErrorMessage)
  const [takeClaim, takingClaim] = useAsyncAction(getPromotionErrorMessage)
  const [openRow, setOpenRow] = React.useState<OpenRow | null>(null)
  const rowState = (row: OpenRow) => ({ open: openRow === row, onOpenChange: (open: boolean) => setOpenRow(open ? row : null) })

  const change = (next: Partial<DealFields>) => setFields((current) => ({ ...current, ...next }))
  /** The same, as the fields shared with the owner's window hand it over. */
  const update = <Key extends keyof DealContentFields>(key: Key, value: DealContentFields[Key]) => setFields((current) => ({ ...current, [key]: value }))

  const problems = dealProblems(fields)
  /** The first thing the server would refuse, in a line's few words, and the line it is on. */
  const stopped: { row: OpenRow; words: string } | null = problems.title
    ? { row: "title", words: "Give it a name to save" }
    : (problems.dealType ?? problems.amount ?? problems.headline)
      ? { row: "headline", words: "Finish its headline to save" }
      : problems.startDate
        ? { row: "start", words: "Pick its first day to save" }
        : problems.endDate
          ? { row: "end", words: "It ends before it starts" }
          : problems.times
            ? { row: "times", words: "Finish its times to save" }
            : problems.claimLimit
              ? { row: "claims", words: "Check how many can claim it" }
              : null
  const auto = useFormAutoSave({
    value: fields,
    ready: stopped === null,
    describeError: getPromotionErrorMessage,
    save: async (next) => {
      await savePromotion({ id: promotion.id, ...next, ...dealContentInput(next) })
      onSaved()
    },
  })
  const address = useAddressPart({
    id: "deal-slug",
    saved: promotion.slug,
    save: async (slug) => {
      const saved = await savePromotionAddress({ id: promotion.id, slug })
      onSaved()
      return saved.slug
    },
    message: getPromotionErrorMessage,
  })
  useOpenForm(work.openForm, promotion.id, auto.flush)
  const blocked = stopped ?? (address.problem ? { row: "page-address" as const, words: ADDRESS_WHY } : null)

  /** Fills every day from the listing's opening hours. */
  const copyListingHours = () =>
    void copyHours(async () => {
      const hours = await loadListingHoursForDeal(fields.listingId)
      if (!hours) throw new Error("That listing is not on this site any more.")
      if (!hasDealTimes(hours)) throw new Error(`${picked?.title ?? "That listing"} has no opening hours to copy.`)
      change({ times: hours })
    })

  const name = fields.title.trim() || "Untitled deal"
  const published = fields.status === "published"
  const headline = headlinePreview(fields)
  const wrongHeadline = problems.dealType ?? problems.amount ?? problems.headline
  const times = dealTimesLines(fields.times)
  const limit = /^[1-9]\d*$/.test(fields.claimLimit.trim()) ? Number(fields.claimLimit) : null
  const ended = dealStage({ startDate: fields.startDate, endDate: fields.endDate || null, times: fields.times, endedAt: promotion.endedAt }, now) === "ended"
  const actions = actionsOf({ id: promotion.id, title: name, slug: address.address, status: fields.status, listingId: fields.listingId }).map((action) =>
    // Saved with the rest of the form.
    action.tick === "publish" ? { ...action, act: () => change({ status: published ? "draft" : "published" }) } : action
  )

  return (
    <>
      <RecordFrame
        avatar={fields.coverImage ? <img src={fields.coverImage} alt="" className="size-6 rounded-md object-cover" /> : <TagIcon aria-hidden />}
        title={name}
        line={`${published && ended ? "Ended" : DEAL_STATUS_LABELS[fields.status]} · ${picked?.title ?? "No listing"}`}
        onRename={async (next) => change({ title: next.slice(0, MAX_PROMOTION_TITLE) })}
        hideLabel="Hide the deal"
        status={{
          label: published && ended ? "Ended" : DEAL_STATUS_LABELS[fields.status],
          dot: STATUS_DOT[published && !ended ? "live" : "quiet"],
        }}
        body={
          <>
            {promotion.endedAt ? (
              <RecordNotice>
                <span>
                  {promotion.ownerUserId ? "The owner" : "Somebody"} ended it early on {formatDate(promotion.endedAt)}. It is off every public list, and
                  its page says it has ended.
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="w-fit"
                  disabled={work.busy}
                  onClick={() => work.act(promotion.id, () => reopenEndedPromotion(promotion.id))}
                >
                  Start it again
                </Button>
              </RecordNotice>
            ) : null}
            {picked?.status === "draft" ? (
              <RecordNotice>Its listing is a draft, so the deal stays off the Deals page until the listing is published.</RecordNotice>
            ) : picked?.status === "closed" ? (
              <RecordNotice>Its listing is closed for good, so the deal stays off the Deals page.</RecordNotice>
            ) : null}
            <RecordDetails
              storageId="deal-details"
              tabs={[
                {
                  key: "general",
                  name: "General",
                  lines: (
                    <PropertyRows>
                      <PropertyTextRow
                        {...rowState("title")}
                        icon={<TagIcon />}
                        label="Name"
                        value={fields.title}
                        shown={problems.title ? "Missing" : undefined}
                        tone={problems.title ? "wrong" : "plain"}
                        maxLength={MAX_PROMOTION_TITLE}
                        counted
                        onType={(title) => change({ title })}
                      />
                      <PropertyMenuRow
                        icon={<CircleDotIcon />}
                        label="Status"
                        value={`${DEAL_STATUS_LABELS[fields.status]}${published && ended ? ", ended" : ""}`}
                        options={DEAL_STATUS_OPTIONS}
                        selected={fields.status}
                        onPick={(next) => change({ status: next as DealStatus })}
                      />
                      <PropertyBoxRow
                        {...rowState("headline")}
                        icon={<BadgePercentIcon />}
                        label="Headline"
                        value={wrongHeadline ? (promotion.dealType || fields.dealType ? "Not finished" : shownHeadline("")) : headline}
                        tone={wrongHeadline ? "wrong" : "plain"}
                      >
                        <DealHeadlineFields
                          idPrefix="deal"
                          fields={fields}
                          update={update}
                          disabled={false}
                          problems={problems}
                          oldDeal={!promotion.dealType}
                        />
                      </PropertyBoxRow>
                      <PropertyBoxRow icon={<StoreIcon />} label="Listing" value={picked?.title ?? "None"} tone={picked ? "plain" : "empty"}>
                        <p className="text-sm text-muted-foreground">
                          The deal is at {picked?.title ?? "no listing"}, and its page links there. Deleting the listing deletes its deals.
                        </p>
                        <div className="flex flex-wrap gap-2">
                          <ListingPicker
                            label="Change the listing"
                            changes
                            inputId="deal-listing-search"
                            size="sm"
                            onPick={(listing) => {
                              setPicked(listing)
                              change({ listingId: listing.id })
                            }}
                          />
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => void navigate({ to: "/admin/listings", search: { open: fields.listingId } })}
                          >
                            Open the listing
                          </Button>
                        </div>
                      </PropertyBoxRow>
                      <PropertyTextRow
                        icon={<ScanLineIcon />}
                        label="Code"
                        value={fields.code}
                        tip="What a visitor says or types to get the deal. The page hides it once the deal has ended, and while visitors claim it."
                        placeholder="PASTA2FOR1"
                        maxLength={CODE_MAX}
                        onType={(code) => change({ code })}
                      />
                      <PropertyBoxRow
                        {...rowState("claims")}
                        icon={<TicketIcon />}
                        label="Claims"
                        value={
                          problems.claimLimit ? "Not a number" : !fields.takesClaims ? "Off" : limit ? `The first ${limit.toLocaleString("en-US")}` : "Anyone"
                        }
                        tone={problems.claimLimit ? "wrong" : fields.takesClaims ? "plain" : "empty"}
                      >
                        <p className="text-sm text-muted-foreground">
                          Visitors claim the deal with a name and an email, and each gets their own code, shown once and sent by email. The deal&apos;s own Code
                          is then never shown.
                        </p>
                        <DealClaimsFields idPrefix="deal" fields={fields} update={update} disabled={false} problems={problems} />
                      </PropertyBoxRow>
                      {/* Hidden while the site sells no paid plan, unless the deal is
                          already kept for members, so it can be opened up again. */}
                      {record.sellsMemberships || fields.membersOnly ? (
                        <PropertyMenuRow
                          icon={<LockIcon />}
                          label="Open to"
                          value={fields.membersOnly ? "Paying members" : "Everyone"}
                          tip="Kept for paying members, everyone else sees the deal with Join to unlock, which opens the plans."
                          options={[
                            { value: "everyone", label: "Everyone" },
                            { value: "members", label: "Paying members" },
                          ]}
                          selected={fields.membersOnly ? "members" : "everyone"}
                          onPick={(next) => change({ membersOnly: next === "members" })}
                        />
                      ) : null}
                      <PropertyMenuRow
                        icon={<StarIcon />}
                        label="Featured"
                        value={fields.featured ? "Featured" : record.paidSpot ? `Paid for until ${formatDate(record.paidSpot.endsAt)}` : "Not featured"}
                        tone={fields.featured || record.paidSpot ? "plain" : "empty"}
                        tip={
                          record.paidSpot
                            ? `${record.paidSpot.buyerEmail} paid to feature it until ${formatDate(record.paidSpot.endsAt)}, or until the deal ends if sooner, so it stays featured whatever is picked here. Stop it in Featured listings.`
                            : "A featured deal is at the top of the Deals page until it ends. It is free when picked here."
                        }
                        options={[
                          { value: "yes", label: "Featured" },
                          { value: "no", label: "Not featured" },
                        ]}
                        selected={fields.featured ? "yes" : "no"}
                        onPick={(next) => change({ featured: next === "yes" })}
                      />
                      <PropertyFact
                        icon={<UserIcon />}
                        label="Made by"
                        value={`${record.createdBy ?? "An account that is gone"}, ${formatDate(promotion.createdAt)}`}
                      />
                      <NewsletterPickLine kind="deals" id={promotion.id} />
                      <PropertySaveRow
                        state={address.saving ? "saving" : auto.state}
                        stopped={blocked ? { words: blocked.words, fix: () => setOpenRow(blocked.row) } : null}
                      />
                      <ListingPhotosRow
                        name="Cover photo"
                        main="cover photo"
                        tip="Shown on the deal's card and at the top of its page. With none, the listing's own photo is used."
                        featuredImage={fields.coverImage}
                        gallery={[]}
                        max={0}
                        onFeaturedImage={(url) => change({ coverImage: url })}
                        onGallery={() => undefined}
                      />
                    </PropertyRows>
                  ),
                },
                {
                  key: "when",
                  name: "When",
                  openWhen: openRow === "start" || openRow === "end" || openRow === "times",
                  lines: (
                    <PropertyRows>
                      <PropertyDayRow
                        {...rowState("start")}
                        icon={<CalendarDaysIcon />}
                        label="Starts"
                        value={fields.startDate ? dealAdminDaysText({ startDate: fields.startDate, endDate: fields.startDate }) : "None"}
                        tone={fields.startDate ? "plain" : "wrong"}
                        day={dayForPicker(fields.startDate) ?? null}
                        onPick={(day) => change({ startDate: dayFromPicker(day ?? undefined) })}
                      />
                      <PropertyDayRow
                        {...rowState("end")}
                        icon={<CalendarOffIcon />}
                        label="Ends"
                        tip={`The last day it is on, in ${record.zone}. The deal leaves the Deals page the morning after. With none, it runs until you end it.`}
                        value={fields.endDate ? dealAdminDaysText({ startDate: fields.endDate, endDate: fields.endDate }) : "None"}
                        tone={problems.endDate ? "wrong" : fields.endDate ? "plain" : "empty"}
                        day={dayForPicker(fields.endDate) ?? null}
                        clearLabel="No end day"
                        onPick={(day) => change({ endDate: dayFromPicker(day ?? undefined) })}
                      />
                      <PropertyBoxRow
                        {...rowState("times")}
                        wide
                        icon={<ClockIcon />}
                        label="Times"
                        value={problems.times ? "Not finished" : times.join(" · ") || "All day, every day"}
                        tone={problems.times ? "wrong" : "plain"}
                      >
                        <p className="text-sm text-muted-foreground">
                          With every day off it runs all day, every day. An end earlier than the start runs past midnight.
                        </p>
                        <DealTimesFields
                          idPrefix="deal"
                          fields={fields}
                          update={update}
                          disabled={false}
                          problems={problems}
                          copying={copyingHours}
                          onCopyHours={copyListingHours}
                        />
                      </PropertyBoxRow>
                    </PropertyRows>
                  ),
                },
                {
                  key: "page",
                  name: "Page",
                  openWhen: openRow === "page-address",
                  lines: (
                    <PropertyRows>
                      <PropertyBoxRow
                        icon={<FileTextIcon />}
                        label="Description"
                        value={fields.description.trim().slice(0, 200) || "None"}
                        tone={fields.description.trim() ? "plain" : "empty"}
                        wide="writing"
                      >
                        <div className="grid gap-2">
                          <div className="flex items-center justify-between gap-2">
                            <FieldLabel htmlFor="deal-description">Description</FieldLabel>
                            <CharacterCount value={fields.description} max={DESCRIPTION_MAX} />
                          </div>
                          <Textarea
                            id="deal-description"
                            autoFocus
                            className="min-h-40"
                            maxLength={DESCRIPTION_MAX}
                            value={fields.description}
                            onChange={(event) => change({ description: event.target.value })}
                          />
                        </div>
                      </PropertyBoxRow>
                      <PropertyTextRow
                        icon={<ScaleIcon />}
                        label="Small print"
                        value={fields.smallPrint}
                        placeholder="Dine-in only. Not with other offers."
                        multiline
                        maxLength={SMALL_PRINT_MAX}
                        counted
                        onType={(smallPrint) => change({ smallPrint })}
                      />
                      <PageAddressRow
                        {...rowState("page-address")}
                        part={address}
                        title={fields.title}
                        hint="The part after /deals/ in the deal's address. Changing it changes the address. Old links forward to the new one."
                      />
                    </PropertyRows>
                  ),
                },
              ]}
            />
            {/* The fields as they are now, not as last read, so switching claims on or changing the limit shows here at once. */}
            {fields.takesClaims ? (
              <>
                <PanelCard storageId="deal-counter" icon={<ScanLineIcon />} title="Check a code" tip={COUNTER_TIP}>
                  <CounterForm promotionId={promotion.id} dealTitle={promotion.title} onClaims={setClaims} />
                </PanelCard>
                <PanelCard
                  storageId="deal-claimed"
                  icon={<UsersIcon />}
                  title="Who claimed"
                  tip="Taking a claim away frees the place, and the same email can claim again. A code already used stays."
                  meta={claims.length || undefined}
                >
                  <p className="text-sm text-muted-foreground">{codesClaimedText(claims, limit)}.</p>
                  <WhoClaimedList claims={claims} removingId={takingClaim ? taking?.id : null} onRemove={setTaking} />
                </PanelCard>
              </>
            ) : null}
          </>
        }
        footer={<RecordFooter kind="deal" defaults={["publish", "page"]} label="More for this deal" actions={actions} />}
      />
      <QuestionDropdown
        open={taking !== null}
        onOpenChange={(open) => {
          if (!open) setTaking(null)
        }}
        title={`Take ${taking?.name ?? "this"}'s claim away?`}
        description="The place opens up for somebody else, and their code stops working. The same email can claim again."
        confirmLabel="Take it away"
        destructive
        loading={takingClaim}
        onConfirm={() => {
          if (!taking) return
          void takeClaim(async () => {
            setClaims(await removeDealClaim({ promotionId: promotion.id, claimId: taking.id }))
            setTaking(null)
          })
        }}
      />
    </>
  )
}
