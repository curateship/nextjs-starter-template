import type * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import {
  BadgeCheckIcon,
  CalendarIcon,
  CheckIcon,
  FileTextIcon,
  GlobeIcon,
  ImageIcon,
  ImagesIcon,
  ListIcon,
  MailCheckIcon,
  MapIcon,
  MessageSquareTextIcon,
  MousePointerClickIcon,
  PencilRulerIcon,
  PhoneIcon,
  QuoteIcon,
  ReplyIcon,
  Share2Icon,
  StoreIcon,
  Trash2Icon,
  UserRoundIcon,
  UserRoundPlusIcon,
  XIcon,
} from "lucide-react"
import { toast } from "sonner"

import { Chip } from "@/components/crm/crm-table"
import { RecordFrame } from "@/components/crm/record-frame"
import { SamePersonNote } from "@/components/directory-people/same-person-note"
import { ContactLink } from "@/components/directory/contact-link"
import { DetailNote, DetailRow, DetailRows } from "@/components/directory/listings-dashboard/detail-rows"
import { useAskFirst, type useKeptNotes } from "@/components/directory/listings-dashboard/queue-parts"
import { ProofLink, RecordMenu } from "@/components/directory/listings-dashboard/section-parts"
import { PropertyChange, PropertyFact, PropertyRows } from "@/components/directory/property-rows"
import { WrittenPageBody } from "@/components/pages/written-page-body"
import { CharacterCount } from "@/components/shared/character-count"
import { PanelCard } from "@/components/shared/panel-card"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { FieldLabel } from "@/components/ui/field-label"
import { LoadingRow } from "@/components/ui/loading-row"
import { Textarea } from "@/components/ui/textarea"
import {
  decidePersonClaim,
  decidePersonEdit,
  getPersonClaimErrorMessage,
  loadPersonClaim,
  loadPersonEdit,
  type PersonClaimSummary,
  type PersonEditSummary,
} from "@/lib/api/directory-people/claims"
import {
  decidePersonSuggestion,
  loadPersonSuggestion,
  removePersonSuggestion,
  type PersonSuggestion,
} from "@/lib/api/directory-people/suggestions"
import { MAIN_BUTTON_LABELS } from "@/lib/directory-people/person-fields"
import type { PersonNeedKind } from "@/lib/directory-people/person-needs"
import { PERSON_OWNER_FIELDS, type PersonOwnerDetails, type PersonOwnerField } from "@/lib/directory-people/person-owner"
import {
  answerText,
  isBlankValue,
  type CustomField,
  type CustomFieldValue,
  type CustomRepeaterRow,
} from "@/lib/directory/custom-fields"
import { waitingWords } from "@/lib/directory/listings-dashboard-page"
import { EDIT_REQUEST_STATUS_LABELS, REVIEW_STATUS_LABELS } from "@/lib/directory/review-status"
import { personDecisionMessage } from "@/lib/directory/submission-decision-message"
import { hasWords } from "@/lib/directory/needs-work"
import { formatDate } from "@/lib/format/format-time"
import type { WrittenPageNode } from "@/lib/pages/written-page-body"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLoad } from "@/lib/hooks/use-load"

/**
 * The right panel for what waits on somebody's page (task people/01, Parts 49
 * to 52): a claim, a suggestion or a page change, each answered in its footer.
 * Laid out as the Listings dashboard's Claims and Owner changes records are.
 */

type Decision = "approve" | "reject"

type AnswerProps = ReturnType<ReturnType<typeof useKeptNotes>["noteFor"]> & {
  /** `draftId` is the draft a suggestion became, for the dashboard to open. */
  onDecided: (draftId?: string) => void
}

/** Answers one, says so in amber when the email about it did not go, and moves on. */
function useAnswer(kind: "claim" | "suggestion" | "change", onDecided: AnswerProps["onDecided"]) {
  const [run, busy] = useAsyncAction(getPersonClaimErrorMessage)
  const answer = (
    decision: Decision,
    send: () => Promise<{ emailed: boolean; person?: { id: string; published: boolean } | null }>
  ) =>
    void run(async () => {
      const { emailed, person } = await send()
      if (!emailed) toast.warning(personDecisionMessage(kind, decision, emailed))
      onDecided(person && !person.published ? person.id : undefined)
    })
  return { answer, run, busy }
}

/** The note that goes back with the answer, or the one that went. */
function NoteBack({ id, sent, busy, note, setNote }: { id: string; sent: string | null; busy: boolean } & Pick<AnswerProps, "note" | "setNote">) {
  if (sent !== null) {
    return sent ? (
      <PanelCard storageId="person-need-sent" icon={<MessageSquareTextIcon />} title="The note that was sent">
        <p className="text-sm whitespace-pre-wrap">{sent}</p>
      </PanelCard>
    ) : null
  }
  return (
    <PanelCard storageId="person-need-note" icon={<ReplyIcon />} title="A note back">
      <div className="grid gap-2">
        <p className="text-sm text-muted-foreground">Emailed to them either way.</p>
        <div className="flex items-center justify-between gap-2">
          <FieldLabel htmlFor={id}>Note</FieldLabel>
          <CharacterCount value={note} max={500} />
        </div>
        <Textarea id={id} rows={3} maxLength={500} value={note} disabled={busy} onChange={(event) => setNote(event.target.value)} />
      </div>
    </PanelCard>
  )
}

function AnswerButtons({ busy, yes, no, onYes, onNo }: { busy: boolean; yes: string; no: string; onYes: () => void; onNo: () => void }) {
  return (
    <>
      <Button type="button" variant="outline" disabled={busy} onClick={onNo}>
        {no}
      </Button>
      <Button type="button" disabled={busy} onClick={onYes}>
        {yes}
      </Button>
    </>
  )
}

const quiet = (words: string) => <span className="text-muted-foreground">{words}</span>
const answeredOn = (label: string, at: Date | null) => quiet(at ? `${label} on ${formatDate(at)}` : label)

function useOpenPerson() {
  const navigate = useNavigate()
  return (id: string) => void navigate({ to: "/admin/people", search: { open: id } })
}

/** "Is this you?", answered. */
export function PersonClaimRecord({ claim, note, setNote, onDecided }: { claim: PersonClaimSummary } & AnswerProps) {
  const { answer, busy } = useAnswer("claim", onDecided)
  const openPerson = useOpenPerson()
  const decided = claim.status !== "pending_review"
  const decide = (decision: Decision) => answer(decision, () => decidePersonClaim({ id: claim.id, decision, note }))
  const askFirst = useAskFirst({
    title: "Reject this claim?",
    description: `${claim.contactEmail} is emailed that they can't have ${claim.personName}'s page.`,
    confirmLabel: "Reject",
    busy,
  })
  const reject = () => askFirst.ask(() => decide("reject"))
  return (
    <RecordFrame
      avatar={<BadgeCheckIcon aria-hidden />}
      title={claim.personName}
      line={decided ? REVIEW_STATUS_LABELS[claim.status] : `Claim, ${waitingWords(claim.createdAt)}`}
      hideLabel="Hide the claim"
      actions={
        <RecordMenu
          label="Claim menu"
          actions={[
            { label: "Open the person", icon: <UserRoundIcon className="size-4" />, onSelect: () => openPerson(claim.personId) },
            ...(decided
              ? []
              : [
                  { label: "Approve", icon: <CheckIcon className="size-4" />, onSelect: () => decide("approve"), disabled: busy },
                  { label: "Reject", icon: <XIcon className="size-4" />, destructive: true, onSelect: reject, disabled: busy },
                ]),
          ]}
        />
      }
      body={
        <>
          {askFirst.dialog}
          <PanelCard storageId="person-claim-proved" icon={<MailCheckIcon />} title={claim.provedBy ? "Their listing" : "Their email"}>
            <div className="grid gap-3">
              {claim.provedBy ? (
                <p className="text-sm">The owner of {claim.provedBy.title} says this is them. {claim.personName} is linked to that listing.</p>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="min-w-0 truncate text-sm">
                    <ContactLink value={claim.contactEmail} />
                  </span>
                  {claim.isPrivateEmail ? <Chip>Your private email</Chip> : null}
                  <Chip muted={!claim.emailDomainMatches}>
                    {claim.emailDomainMatches ? "Same domain as their website" : "Not their website's domain"}
                  </Chip>
                </div>
              )}
              {claim.proofUrl ? (
                <DetailRows>
                  <DetailRow label="Link they gave" value={<ProofLink url={claim.proofUrl} />} multiline />
                </DetailRows>
              ) : null}
              {claim.message ? <p className="text-sm whitespace-pre-wrap">{claim.message}</p> : null}
            </div>
          </PanelCard>
          <PanelCard storageId="person-claim-account" icon={<UserRoundIcon />} title="The account">
            <div className="grid gap-2">
              <p className="text-sm text-muted-foreground">This is who gets the page.</p>
              <DetailRows>
                <DetailRow label="Signed in as" value={claim.accountName || "Not given"} />
                <DetailRow label="Account email" value={<ContactLink value={claim.accountEmail} />} />
              </DetailRows>
            </div>
          </PanelCard>
          <NoteBack id="person-claim-note" sent={decided ? claim.reviewNote : null} busy={busy} note={note} setNote={setNote} />
        </>
      }
      state={decided ? answeredOn(REVIEW_STATUS_LABELS[claim.status], claim.reviewedAt) : quiet("Approving gives this account the page.")}
      footer={decided ? undefined : <AnswerButtons busy={busy} yes="Approve" no="Reject" onYes={() => decide("approve")} onNo={reject} />}
    />
  )
}

/** Somebody sent in at /add-person. */
function SuggestionRecord({ sent, note, setNote, onDecided }: { sent: PersonSuggestion } & AnswerProps) {
  const { answer, run, busy } = useAnswer("suggestion", onDecided)
  const decided = sent.status !== "pending_review"
  const decide = (decision: Decision, alreadyHereId?: string) =>
    answer(decision, () => decidePersonSuggestion({ id: sent.id, decision, note, alreadyHereId }))
  const askReject = useAskFirst({
    title: "Reject this suggestion?",
    description: `${sent.contactEmail} is emailed that ${sent.name} isn't being added.`,
    confirmLabel: "Reject",
    busy,
  })
  const askPoint = useAskFirst({
    title: "Reject and point to the page?",
    description: `${sent.contactEmail} is emailed that ${sent.name} is on the site already, with a link to the page.`,
    confirmLabel: "Reject",
    busy,
  })
  const askDelete = useAskFirst({
    title: "Delete this suggestion?",
    description: "It goes for good, and nobody is emailed.",
    confirmLabel: "Delete",
    busy,
  })
  const reject = () => askReject.ask(() => decide("reject"))
  const remove = () =>
    askDelete.ask(
      () =>
        void run(async () => {
          await removePersonSuggestion(sent.id)
          onDecided()
        })
    )
  const yes = sent.thisIsMe ? "Approve" : "Make a draft"
  const place = sent.place ? [sent.place.name, sent.place.address].filter(Boolean).join(", ") : "Not given"
  return (
    <RecordFrame
      avatar={<UserRoundPlusIcon aria-hidden />}
      title={sent.name}
      line={decided ? REVIEW_STATUS_LABELS[sent.status] : `Suggestion, ${waitingWords(sent.createdAt)}`}
      hideLabel="Hide the suggestion"
      actions={
        decided ? undefined : (
          <RecordMenu
            label="Suggestion menu"
            actions={[
              { label: yes, icon: <CheckIcon className="size-4" />, onSelect: () => decide("approve"), disabled: busy },
              { label: "Reject", icon: <XIcon className="size-4" />, destructive: true, onSelect: reject, disabled: busy },
              { label: "Delete suggestion", icon: <Trash2Icon className="size-4" />, destructive: true, onSelect: remove, disabled: busy },
            ]}
          />
        )
      }
      body={
        <>
          {askReject.dialog}
          {askPoint.dialog}
          {askDelete.dialog}
          {decided ? null : (
            <SamePersonNote
              typed={{ names: [sent.name], phone: sent.phone, website: sent.website }}
              busy={busy}
              onReject={(personId) => askPoint.ask(() => decide("reject", personId))}
            />
          )}
          <PanelCard storageId="person-suggestion-who" icon={<UserRoundIcon />} title="Who they are">
            <div className="grid gap-3">
              {sent.photoUrl ? <img src={sent.photoUrl} alt={`${sent.name}, the photo sent in`} className="max-h-48 max-w-full justify-self-start rounded-lg border object-contain" /> : null}
              <DetailRows>
                <DetailRow label="Role" value={sent.role ?? "The one picked is deleted"} />
                <DetailRow label="Works at" value={place} multiline />
                <DetailRow label="One line" value={sent.tagline || "Not given"} multiline />
                <DetailRow label="Website" value={sent.website ? <ProofLink url={sent.website} /> : "Not given"} multiline />
                {sent.thisIsMe ? <DetailRow label="Phone" value={sent.phone ? <ContactLink value={sent.phone} /> : "Not given"} /> : null}
              </DetailRows>
            </div>
          </PanelCard>
          <PanelCard storageId="person-suggestion-from" icon={<MailCheckIcon />} title="Who sent it">
            <div className="grid gap-2">
              <span className="min-w-0 truncate text-sm">
                <ContactLink value={sent.contactEmail} />
              </span>
              <p className="text-sm text-muted-foreground">
                {sent.thisIsMe
                  ? "They say this is them. The page becomes theirs when an account with this email signs in."
                  : "Somebody else's details, so it opens as a draft for you to finish."}
              </p>
            </div>
          </PanelCard>
          <NoteBack id="person-suggestion-note" sent={decided ? sent.reviewNote : null} busy={busy} note={note} setNote={setNote} />
        </>
      }
      state={
        decided
          ? answeredOn(REVIEW_STATUS_LABELS[sent.status], sent.reviewedAt)
          : quiet(sent.thisIsMe ? "Approving publishes the page." : "Visitors see nothing until you publish the draft.")
      }
      footer={decided ? undefined : <AnswerButtons busy={busy} yes={yes} no="Reject" onYes={() => decide("approve")} onNo={reject} />}
    />
  )
}

type ChangedField = Exclude<PersonOwnerField, "customValues">

type OwnerValueProps = { field: ChangedField; value: PersonOwnerDetails[ChangedField]; change: PersonEditSummary }

/** Each field's icon, the one the person's own line has. */
const CHANGE_ICONS: Record<ChangedField, React.ReactNode> = {
  firstName: <UserRoundIcon />,
  lastName: <UserRoundIcon />,
  nameBefore: <UserRoundIcon />,
  nameAfter: <UserRoundIcon />,
  otherNames: <UserRoundIcon />,
  tagline: <QuoteIcon />,
  photo: <ImageIcon />,
  gallery: <ImagesIcon />,
  body: <FileTextIcon />,
  phone: <PhoneIcon />,
  website: <GlobeIcon />,
  socialLinks: <Share2Icon />,
  mainButton: <MousePointerClickIcon />,
  bookUrl: <MousePointerClickIcon />,
  places: <StoreIcon />,
  areaIds: <MapIcon />,
}

/** An answer with nothing in it, as `PropertyChange` reads it. */
const NONE = "None"

/** The answers to the site's own fields that differ, a line each. */
function answersThatDiffer({ choices: { fields }, now, changes }: PersonEditSummary) {
  return fields.flatMap((section) =>
    section.fields.flatMap((field) => {
      const [before, asked] = [now, changes].map((each) => each.customValues?.[section.slug]?.[field.key])
      return JSON.stringify(before) === JSON.stringify(asked) ? [] : [{ field, section, was: before, now: asked }]
    })
  )
}

/** One field of their page, drawn as what it is, or "None". */
function ownerValue({ field, value, change }: OwnerValueProps): React.ReactNode {
  const none = NONE
  if (field === "places" || field === "areaIds") {
    const names =
      field === "places"
        ? (value as PersonOwnerDetails["places"]).map((place) =>
            place.listingId
              ? (change.listings.find((each) => each.listingId === place.listingId)?.name ?? "A listing that is gone")
              : [place.name, place.address].filter(Boolean).join(", ")
          )
        : (value as string[]).flatMap((id) => change.choices.neighbourhoods.find((area) => area.id === id)?.name ?? [])
    return names.length ? (
      <ul className="grid gap-1 text-sm wrap-anywhere">
        {names.map((name) => (
          <li key={name}>{name}</li>
        ))}
      </ul>
    ) : (
      none
    )
  }
  if (field === "photo") {
    return value ? <img src={value as string} alt="" className="max-w-24 rounded border object-cover" /> : none
  }
  if (field === "gallery") {
    const photos = value as PersonOwnerDetails["gallery"]
    return photos.length ? (
      <div className="flex flex-wrap gap-2">
        {photos.map((url) => (
          <img key={url} src={url} alt="" className="size-16 rounded border object-cover" />
        ))}
      </div>
    ) : (
      none
    )
  }
  if (field === "body") {
    const body = value as PersonOwnerDetails["body"]
    return hasWords(body) ? (
      <div className="text-sm">
        <WrittenPageBody body={body} />
      </div>
    ) : (
      none
    )
  }
  if (field === "otherNames") {
    const names = value as PersonOwnerDetails["otherNames"]
    return names.length ? (
      <ul className="grid gap-1 text-sm [overflow-wrap:anywhere]">
        {names.map((other) => (
          <li key={other.name}>{other.shown ? `${other.name}, shown on the page` : `${other.name}, for searches only`}</li>
        ))}
      </ul>
    ) : (
      none
    )
  }
  if (field === "socialLinks") {
    const links = value as PersonOwnerDetails["socialLinks"]
    return links.length ? (
      <ul className="grid gap-1 text-sm [overflow-wrap:anywhere]">
        {links.map((link) => (
          <li key={`${link.platform}-${link.url}`}>{[link.platform, link.url].filter(Boolean).join(": ")}</li>
        ))}
      </ul>
    ) : (
      none
    )
  }
  const text = field === "mainButton" ? MAIN_BUTTON_LABELS[value as PersonOwnerDetails["mainButton"]] : (value as string)
  return text ? <p className="text-sm [overflow-wrap:anywhere]">{text}</p> : none
}

function ChangeRecord({ change, note, setNote, onDecided }: { change: PersonEditSummary } & AnswerProps) {
  const { answer, busy } = useAnswer("change", onDecided)
  const openPerson = useOpenPerson()
  const decided = change.status !== "pending"
  const decide = (decision: Decision) => answer(decision, () => decidePersonEdit({ id: change.id, decision, note }))
  const askFirst = useAskFirst({
    title: "Reject this change?",
    description: `Nothing on ${change.personName}'s page changes, and ${change.ownerEmail} is emailed.`,
    confirmLabel: "Reject",
    busy,
  })
  const reject = () => askFirst.ask(() => decide("reject"))
  const touched = PERSON_OWNER_FIELDS.filter(({ key }) => change.changes[key] !== undefined)
  return (
    <RecordFrame
      avatar={<PencilRulerIcon aria-hidden />}
      title={change.personName}
      line={decided ? EDIT_REQUEST_STATUS_LABELS[change.status] : `Page change, ${waitingWords(change.createdAt)}`}
      hideLabel="Hide the change"
      actions={
        <RecordMenu
          label="Change menu"
          actions={[
            { label: "Open the person", icon: <UserRoundIcon className="size-4" />, onSelect: () => openPerson(change.personId) },
            ...(decided
              ? []
              : [
                  { label: "Approve", icon: <CheckIcon className="size-4" />, onSelect: () => decide("approve"), disabled: busy },
                  { label: "Reject", icon: <XIcon className="size-4" />, destructive: true, onSelect: reject, disabled: busy },
                ]),
          ]}
        />
      }
      bodyClassName="gap-3 pt-2"
      body={
        <>
          {askFirst.dialog}
          <PropertyRows>
            <PropertyFact icon={<UserRoundIcon />} label="Asked for by" value={change.ownerName || change.ownerEmail} />
            <PropertyFact icon={<CalendarIcon />} label="Asked on" value={formatDate(change.createdAt)} />
            {touched.map(({ key, label }) =>
              key === "customValues" ? (
                answersThatDiffer(change).map(({ field, section, was, now }) => (
                  <PropertyChange
                    key={`${section.id}-${field.id}`}
                    icon={<ListIcon />}
                    label={field.label}
                    was={siteAnswer(field, was)}
                    now={siteAnswer(field, now)}
                  />
                ))
              ) : (
                <PropertyChange
                  key={key}
                  icon={CHANGE_ICONS[key]}
                  label={label}
                  was={ownerValue({ field: key, value: change.now[key], change })}
                  now={ownerValue({ field: key, value: change.changes[key]!, change })}
                />
              )
            )}
          </PropertyRows>
          <NoteBack id="person-change-note" sent={decided ? change.reviewNote : null} busy={busy} note={note} setNote={setNote} />
        </>
      }
      state={decided ? answeredOn(EDIT_REQUEST_STATUS_LABELS[change.status], change.reviewedAt) : quiet("Approving puts it live at once.")}
      footer={decided ? undefined : <AnswerButtons busy={busy} yes="Approve" no="Reject" onYes={() => decide("approve")} onNo={reject} />}
    />
  )
}

/** An answer to a field of the site's own, or "None". */
const siteAnswer = (field: CustomField, answer: CustomFieldValue | undefined): React.ReactNode =>
  answer === undefined || isBlankValue(field, answer) ? NONE : <Answer field={field} answer={answer} none={NONE} />

/** One answer to a field of the site's own. A picture and written text are shown whole, because the admin is approving them. */
function Answer({ field, answer, none }: { field: CustomField; answer: CustomFieldValue | undefined; none: React.ReactNode }) {
  if (answer === undefined || isBlankValue(field, answer)) return none
  if (field.type === "image") return <img src={answer as string} alt="" className="max-w-24 rounded border object-cover" />
  if (field.type === "richText") return <WrittenPageBody body={answer as WrittenPageNode} />
  if (field.type !== "repeater") return <p>{answerText(field, answer)}</p>
  return (
    <ul className="grid gap-2">
      {(answer as CustomRepeaterRow[]).map((row, index) => (
        <li key={index} className="grid gap-1 rounded-md border p-2">
          {field.fields.map((each) => (
            <div key={each.id} className="grid gap-1">
              <span className="text-xs text-muted-foreground">{each.label}</span>
              <Answer field={each} answer={row[each.key]} none={none} />
            </div>
          ))}
        </li>
      ))}
    </ul>
  )
}

type AnsweredKind = Exclude<PersonNeedKind, "takeDown">

type Loaded =
  | { kind: "claim"; record: PersonClaimSummary | null }
  | { kind: "suggestion"; record: PersonSuggestion | null }
  | { kind: "change"; record: PersonEditSummary | null }

async function loadNeed(kind: AnsweredKind, id: string): Promise<Loaded> {
  if (kind === "claim") return { kind, record: await loadPersonClaim(id) }
  if (kind === "suggestion") return { kind, record: await loadPersonSuggestion(id) }
  return { kind, record: await loadPersonEdit(id) }
}

/** What waits, read for the row picked on Needs you or Waiting. A take-down is the person's own record instead. */
export function NeedRecord({ kind, id, name, ...answer }: { kind: AnsweredKind; id: string; name: string } & AnswerProps) {
  const read = useLoad(() => loadNeed(kind, id), getPersonClaimErrorMessage, { keys: [kind, id] })
  const loaded = read.data
  if (loaded?.kind === "claim" && loaded.record) return <PersonClaimRecord claim={loaded.record} {...answer} />
  if (loaded?.kind === "suggestion" && loaded.record) return <SuggestionRecord sent={loaded.record} {...answer} />
  if (loaded?.kind === "change" && loaded.record) return <ChangeRecord change={loaded.record} {...answer} />
  return (
    <RecordFrame
      avatar={<UserRoundIcon aria-hidden />}
      title={name}
      hideLabel="Hide it"
      body={
        read.error ? (
          <ErrorRow message={read.error} onRetry={read.retry} />
        ) : loaded ? (
          <DetailNote>This is gone. Somebody may have answered it already.</DetailNote>
        ) : (
          <LoadingRow label="Opening…" />
        )
      }
    />
  )
}
