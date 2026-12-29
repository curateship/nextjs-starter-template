import * as React from "react"
import { useRouter } from "@tanstack/react-router"
import { Loader2Icon } from "lucide-react"

import { ListingPhotosRow } from "@/components/directory/listing-photos-row"
import { WrappedTitle } from "@/components/directory/wrapped-title"
import {
  RealEstateEnquiryEmailField,
  RealEstateSelect,
  RealEstateTextField,
  RealEstateTick,
} from "@/components/real-estate/real-estate-form-fields"
import { PosterCard, RealEstatePosterCards } from "@/components/real-estate/real-estate-poster-cards"
import { RealEstateUnitsDialog } from "@/components/real-estate/real-estate-units-dialog"
import { Button } from "@/components/ui/button"
import {
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { ErrorRow } from "@/components/ui/error-row"
import { FormDialog } from "@/components/ui/form-dialog"
import { LoadingRow } from "@/components/ui/loading-row"
import type { OwnedListing } from "@/lib/api/directory/claims"
import {
  getOwnerRealEstateErrorMessage,
  loadMyPropertyForm,
  sendChangeToMyProperty,
  sendPropertyForMyListing,
  type OwnerProperty,
  type OwnerRealEstateFormData,
} from "@/lib/api/real-estate/owner"
import { formCustomValues } from "@/lib/directory/custom-fields"
import { MAX_REAL_ESTATE_FLOOR_PLANS, MAX_REAL_ESTATE_GALLERY_IMAGES } from "@/lib/directory/listing-details"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useFirstBoxFocus } from "@/lib/hooks/use-first-box-focus"
import { useLoad } from "@/lib/hooks/use-load"
import { realEstateDraft, type RealEstateDraft } from "@/lib/real-estate/real-estate-draft"
import { agentFormProblems, firstAgentBox, readPosterDraft } from "@/lib/real-estate/poster-problems"
import {
  AGENT_TITLE_LABELS,
  AGENT_TITLES,
  emptyRealEstateDetails,
  REAL_ESTATE_BROKERAGE_MAX,
  REAL_ESTATE_DAYS,
} from "@/lib/real-estate/real-estate-fields"
import type { RealEstateUnitInput } from "@/lib/real-estate/real-estate-input"
import { postingTermsWords } from "@/lib/real-estate/real-estate-settings"

/** What the window opens on: the property as it is, or the usual answers for a new one. */
function startOf(form: OwnerRealEstateFormData, property: OwnerProperty | null): RealEstateDraft {
  const details = property ? property.details : { ...emptyRealEstateDetails(), enquiryEmail: form.email }
  return { ...realEstateDraft(details), customValues: formCustomValues(form.sections, details.customValues) }
}

/**
 * An agent's window for a new property, a change to an active one, or a fix
 * to one that was not approved (task real-estate/01, Part 10). It is always
 * listed by their own listing, and nothing is public until the admin says so.
 * What the property costs is said above Send, before anything is sent.
 */
export function OwnerRealEstateDialog({
  open,
  listing,
  property,
  onClose,
}: {
  open: boolean
  listing: OwnedListing
  /** The property being changed or fixed, or null for a new one. */
  property: OwnerProperty | null
  onClose: () => void
}) {
  const router = useRouter()
  const openKey = open ? (property?.id ?? "new") : null
  const [draft, setDraft] = React.useState<RealEstateDraft | null>(null)
  const [units, setUnits] = React.useState<RealEstateUnitInput[]>([])
  const [consent, setConsent] = React.useState(false)
  const [startedWith, setStartedWith] = React.useState("")
  const [tried, setTried] = React.useState(false)
  const [unitsOpen, setUnitsOpen] = React.useState(false)
  const [run, busy] = useAsyncAction(getOwnerRealEstateErrorMessage)

  // Read afresh each time the window opens, so a second property starts clean.
  const read = useLoad(
    async () => {
      if (!openKey) return null
      const form = await loadMyPropertyForm(listing.claimId, property?.id)
      if (!form) throw new Error("You do not look after that listing any more.")
      return form
    },
    getOwnerRealEstateErrorMessage,
    {
      keys: [openKey, listing.claimId],
      onLoad: (form) => {
        if (!form) return
        const start = startOf(form, property)
        const startUnits = property?.units ?? []
        setDraft(start)
        setUnits(startUnits)
        setConsent(false)
        setStartedWith(JSON.stringify([start, startUnits]))
        setTried(false)
      },
    }
  )
  const [lastKey, setLastKey] = React.useState(openKey)
  if (lastKey !== openKey) {
    setLastKey(openKey)
    // Kept while it closes, so the window does not empty on its way out.
    if (openKey) setDraft(null)
  }

  const form = read.data
  const startInTitle = useFirstBoxFocus(draft !== null && Boolean(form), "owner-property-title")
  const live = property?.status === "active"
  const update = (patch: Partial<RealEstateDraft>) => setDraft((current) => (current ? { ...current, ...patch } : current))
  const building = draft?.deal === "rent" && units.length > 0
  const problems = draft ? agentFormProblems(draft, { building, consent, tried }) : {}

  const send = () => {
    if (!draft || !form) return
    setTried(true)
    // The reason is under the box, so the cursor goes there rather than a
    // toast. Checked before the send starts, while the boxes can still take it.
    const wrong = firstAgentBox(agentFormProblems(draft, { building, consent, tried: true }))
    if (wrong) {
      document.getElementById(`owner-property-${wrong}`)?.focus()
      return
    }
    const read = readPosterDraft(draft, building)
    if (!read.details) return
    // A building's rent comes from its units, so its own box is never asked for.
    const details = building ? { ...read.details, priceCents: Math.min(...units.map((unit) => unit.rentCents)) } : read.details
    const sent = { details, units: draft.deal === "rent" ? units.map(({ id: _id, ...unit }) => unit) : [], consent }
    void run(async () => {
      const result = property
        ? await sendChangeToMyProperty(property.id, sent)
        : await sendPropertyForMyListing(listing.claimId, sent)
      if (!result.sent) throw new Error(result.problem)
      // Read again before the window closes, so the row is there when it does.
      await router.invalidate()
      onClose()
    })
  }

  const dirty = draft !== null && JSON.stringify([draft, units]) !== startedWith
  const terms = draft && form && !live ? postingTermsWords(form.terms[draft.deal], draft.deal) : ""
  return (
    <>
      <FormDialog open={open} dirty={dirty} busy={busy} onClose={onClose}>
        {(requestClose) => (
          <DialogContent variant="admin" {...startInTitle}>
            <DialogHeader>
              <DialogTitle>
                {property ? (
                  <WrappedTitle>{`${live ? "Change" : "Fix"} ${property.details.title}`}</WrappedTitle>
                ) : (
                  "Add a property"
                )}
              </DialogTitle>
              <DialogDescription>
                {live
                  ? `Listed by ${listing.title}. The property on the site stays as it is until the change is approved.`
                  : `Listed by ${listing.title}. It goes to ${listing.siteName}'s admin to approve.`}
              </DialogDescription>
            </DialogHeader>
            <DialogBody>
              {draft && form ? (
                <>
                  <RealEstatePosterCards
                    idPrefix="owner-property"
                    draft={draft}
                    update={update}
                    kinds={form.kinds}
                    neighbourhoods={form.neighbourhoods}
                    sections={form.sections}
                    disabled={busy}
                    problems={problems}
                    size="sm"
                    units={{ count: units.length, onOpen: () => setUnitsOpen(true) }}
                    photos={
                      <>
                        <div className="grid gap-2">
                          <span className="text-sm font-medium">Photos</span>
                          <ListingPhotosRow
                            featuredImage={draft.featuredImage}
                            gallery={draft.gallery}
                            max={MAX_REAL_ESTATE_GALLERY_IMAGES}
                            onFeaturedImage={(featuredImage) => update({ featuredImage })}
                            onGallery={(gallery) => update({ gallery })}
                          />
                        </div>
                        <div className="grid gap-2">
                          <span className="text-sm font-medium">Floor plans</span>
                          <ListingPhotosRow
                            name="Floor plans"
                            one="floor plan"
                            gallery={draft.floorPlans}
                            max={MAX_REAL_ESTATE_FLOOR_PLANS}
                            onGallery={(floorPlans) => update({ floorPlans })}
                          />
                          <p className="text-xs text-muted-foreground">Pictures only. Save the plan as a picture first.</p>
                        </div>
                      </>
                    }
                  >
                    <PosterCard title="Who is advertising it" size="sm">
                      <RealEstateTextField
                        id="owner-property-brokerage"
                        label="Brokerage"
                        hint="Your brokerage's registered name, as RECO has it. It shows on the property's page."
                        maxLength={REAL_ESTATE_BROKERAGE_MAX}
                        value={draft.brokerageName}
                        problem={problems.brokerage}
                        disabled={busy}
                        onChange={(brokerageName) => update({ brokerageName })}
                      />
                      <RealEstateSelect
                        id="owner-property-agent-title"
                        label="Your title"
                        hint="How you are described on the property's page. Ontario allows only these."
                        value={draft.agentTitle}
                        options={AGENT_TITLES.map((title) => ({ value: title, label: AGENT_TITLE_LABELS[title] }))}
                        problem={problems["agent-title"]}
                        disabled={busy}
                        onChange={(agentTitle) => update({ agentTitle })}
                      />
                      <RealEstateEnquiryEmailField
                        idPrefix="owner-property"
                        draft={draft}
                        update={update}
                        disabled={busy}
                        problem={problems["enquiry-email"]}
                      />
                      <RealEstateTick
                        id="owner-property-consent"
                        label="The owner agreed in writing to this ad."
                        checked={consent}
                        problem={problems.consent}
                        disabled={busy}
                        onChange={setConsent}
                      />
                    </PosterCard>
                  </RealEstatePosterCards>
                  <p className="text-sm text-muted-foreground" role="status">
                    {live
                      ? "A change adds no days and costs nothing."
                      : terms ||
                        `Once it is approved it is on the Real estate page for ${REAL_ESTATE_DAYS[draft.deal]} days, free.`}
                  </p>
                </>
              ) : read.error ? (
                <ErrorRow message={read.error} onRetry={read.retry} />
              ) : (
                <LoadingRow label="Opening the form…" />
              )}
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="outline" disabled={busy} onClick={requestClose}>
                Cancel
              </Button>
              <Button type="button" disabled={busy || !draft} onClick={send}>
                {busy ? <Loader2Icon className="size-4 animate-spin" /> : null}
                Send for approval
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </FormDialog>
      {unitsOpen && draft ? (
        <RealEstateUnitsDialog
          open
          title={draft.title.trim() || "this property"}
          units={units.map((unit, index) => ({ ...unit, id: unit.id ?? `unit-${index}` }))}
          message={getOwnerRealEstateErrorMessage}
          onClose={() => setUnitsOpen(false)}
          onSave={async (next) => {
            setUnits(next)
            setUnitsOpen(false)
          }}
        />
      ) : null}
    </>
  )
}
