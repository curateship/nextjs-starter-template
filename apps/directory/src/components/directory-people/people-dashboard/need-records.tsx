import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import {
  BadgeCheckIcon,
  CalendarIcon,
  FileTextIcon,
  GlobeIcon,
  ImageIcon,
  ImagesIcon,
  LinkIcon,
  ListIcon,
  LockIcon,
  MailCheckIcon,
  MailIcon,
  MapIcon,
  MessageSquareTextIcon,
  MousePointerClickIcon,
  PencilRulerIcon,
  PhoneIcon,
  QuoteIcon,
  ShapesIcon,
  Share2Icon,
  StoreIcon,
  UserRoundIcon,
} from "lucide-react"

import { OpeningRecord } from "@/components/crm/record-frame"
import { PersonPhoto, type PhotoOf } from "@/components/directory-people/person-photo"
import { SamePersonNote } from "@/components/directory-people/same-person-note"
import { ContactLink } from "@/components/directory/contact-link"
import { ProofLink } from "@/components/directory/listings-dashboard/section-parts"
import { SentPhoto } from "@/components/directory/sent-photo"
import { WrittenPageBody } from "@/components/pages/written-page-body"
import { QuestionDropdown } from "@/components/shared/clicked-dropdown"
import { PanelCard } from "@/components/shared/panel-card"
import { PropertyChange, PropertyDate, PropertyFact, PropertyLong, PropertyRows } from "@/components/shared/property-rows"
import type { RecordAction } from "@/components/shared/record-footer"
import { deleteAction } from "@/components/shared/three-panel/record-actions"
import { answerActions } from "@/components/shared/three-panel/request-answer"
import { RequestRecord, type Requests, type Standing } from "@/components/shared/three-panel/requests-list"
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
import { hasWords } from "@/lib/directory/needs-work"
import { EDIT_REQUEST_STATUS_LABELS, REVIEW_STATUS_LABELS } from "@/lib/directory/review-status"
import { useLoad } from "@/lib/hooks/use-load"
import type { WrittenPageNode } from "@/lib/pages/written-page-body"

/**
 * What waits on somebody's page (task people/01, Parts 49 to 52): a claim, a
 * suggestion or a page change, drawn on the one record every request has.
 */

type Decision = "approve" | "reject"

/** How the list it is open beside answers it. */
type RecordProps<Row> = { row: Row; requests: Pick<Requests<{ id: string }>, "work" | "noteFor" | "answer" | "rows"> }

const reviewed = (row: Pick<PersonClaimSummary, "status" | "createdAt" | "reviewedAt">): Standing => ({
  waiting: row.status === "pending_review",
  since: row.createdAt,
  label: REVIEW_STATUS_LABELS[row.status],
  approved: row.status === "approved",
  answeredAt: row.reviewedAt,
})
export const personClaimStanding = (row: PersonClaimSummary): Standing => reviewed(row)

const face = (person: PhotoOf) => <PersonPhoto person={person} sizes="24px" className="size-6 rounded-full text-[0.625rem]" />

/** "Open the person", from a request about somebody who has a page. */
export function useOpenPersonAction() {
  const navigate = useNavigate()
  return (id: string): RecordAction => ({
    tick: "open-person",
    label: "Open the person",
    short: "Open",
    icon: UserRoundIcon,
    act: () => void navigate({ to: "/admin/people", search: { open: id } }),
  })
}

/** "Is this you?", answered. */
export function PersonClaimRecord({ row, requests }: RecordProps<PersonClaimSummary>) {
  const { work, answer, noteFor } = requests
  const kept = noteFor(row.id)
  const openPerson = useOpenPersonAction()
  const send = (decision: Decision) => answer(row.id, () => decidePersonClaim({ id: row.id, decision, note: kept.note }))
  return (
    <RequestRecord
      kind="person-claim"
      noun="claim"
      icon={face(row.face)}
      title={row.personName}
      says="Claim"
      standing={personClaimStanding(row)}
      approving={`Approving gives the page to ${row.accountEmail}.`}
      cards={
        <PanelCard storageId="person-claim-account" icon={<UserRoundIcon />} title="Who gets the page">
          <PropertyRows>
            <PropertyFact icon={<UserRoundIcon />} label="Account" value={row.accountName || "No name"} tone={row.accountName ? "plain" : "empty"} />
            <PropertyFact icon={<MailIcon />} label="Email" value={<ContactLink value={row.accountEmail} />} tip="The account they are signed in with." />
          </PropertyRows>
        </PanelCard>
      }
      note={kept}
      sentNote={row.reviewNote}
      busy={work.busy}
      answers={answerActions({
        approve: { label: "Approve and give them the page", short: "Approve", act: () => void work.run(() => send("approve")) },
        reject: {
          title: `Reject the claim on ${row.personName}?`,
          description: `${row.contactEmail} is emailed that they can't have the page.`,
          work: () => send("reject"),
        },
        busy: work.busy,
        describeError: getPersonClaimErrorMessage,
      })}
      actions={[openPerson(row.personId)]}
    >
      {row.provedBy ? (
        <PropertyFact
          icon={<StoreIcon />}
          label="Proved"
          value={`Owner of ${row.provedBy.title}`}
          tip={`They look after that listing, and ${row.personName} is linked to it.`}
        />
      ) : (
        <>
          <PropertyFact
            icon={<MailCheckIcon />}
            label="Proved"
            value={<ContactLink value={row.contactEmail} />}
            tip="They clicked the link we sent to this address."
          />
          <PropertyFact icon={<BadgeCheckIcon />} label="Domain" value={row.emailDomainMatches ? "Same as their website" : "Not their website's"} />
          {row.isPrivateEmail ? <PropertyFact icon={<LockIcon />} label="Private email" value="The one on their page" /> : null}
        </>
      )}
      <PropertyFact icon={<LinkIcon />} label="Link" value={row.proofUrl ? <ProofLink url={row.proofUrl} /> : "None"} tone={row.proofUrl ? "plain" : "empty"} />
      {row.message ? (
        <PropertyLong icon={<MessageSquareTextIcon />} label="Message">
          {row.message}
        </PropertyLong>
      ) : null}
    </RequestRecord>
  )
}

/** Somebody sent in at /add-person. */
function SuggestionRecord({ row, requests }: RecordProps<PersonSuggestion>) {
  const { work, answer, noteFor } = requests
  const kept = noteFor(row.id)
  /** The person already here, while "Reject, point to it" asks. */
  const [pointingTo, setPointingTo] = React.useState<string | null>(null)
  const send = (decision: Decision, alreadyHereId?: string) =>
    answer(row.id, async () => {
      const { emailed, person } = await decidePersonSuggestion({ id: row.id, decision, note: kept.note, alreadyHereId })
      const draft = person && !person.published
      return { emailed, open: draft ? { tab: "draft", open: person.id, q: undefined, page: undefined } : undefined }
    })
  const waiting = row.status === "pending_review"
  return (
    <RequestRecord
      kind="person-suggestion"
      noun="suggestion"
      icon={face({ firstName: row.firstName, lastName: row.lastName, photo: row.photoUrl, photoFocus: null })}
      title={row.name}
      says="Suggestion"
      standing={reviewed(row)}
      approving={row.thisIsMe ? "Approving publishes it." : "Visitors see nothing until you publish the draft."}
      notices={
        <SamePersonNote
          typed={{ names: [row.name], phone: row.phone, website: row.website }}
          busy={work.busy}
          onReject={(personId) => setPointingTo(personId)}
        />
      }
      cards={
        <QuestionDropdown
          title="Reject and point to the page?"
          description={`${row.contactEmail} is emailed that ${row.name} is on the site already, with a link to the page.`}
          open={pointingTo !== null}
          onOpenChange={(open) => (open ? undefined : setPointingTo(null))}
          confirmLabel="Reject"
          destructive
          loading={work.busy}
          onConfirm={() =>
            void work.run(async () => {
              await send("reject", pointingTo ?? undefined)
              setPointingTo(null)
            })
          }
        />
      }
      note={kept}
      sentNote={row.reviewNote}
      busy={work.busy}
      answers={answerActions({
        approve: {
          label: row.thisIsMe ? "Approve and publish" : "Make a draft",
          short: row.thisIsMe ? "Approve" : undefined,
          act: () => void work.run(() => send("approve")),
        },
        reject: {
          title: `Reject ${row.name}?`,
          description: `${row.contactEmail} is emailed that they aren't being added.`,
          work: () => send("reject"),
        },
        busy: work.busy,
        describeError: getPersonClaimErrorMessage,
      })}
      actions={
        waiting
          ? [
              deleteAction({
                title: `Delete the suggestion of ${row.name}?`,
                description: "It goes for good, and nobody is emailed.",
                describeError: getPersonClaimErrorMessage,
                work: () => answer(row.id, () => removePersonSuggestion(row.id).then(() => undefined)),
              }),
            ]
          : []
      }
    >
      <PropertyFact icon={<ShapesIcon />} label="Role" value={row.role ?? "The one picked is deleted"} tone={row.role ? "plain" : "empty"} />
      <PropertyFact
        icon={<StoreIcon />}
        label="Works at"
        value={row.place ? [row.place.name, row.place.address].filter(Boolean).join(", ") : "None"}
        tone={row.place ? "plain" : "empty"}
      />
      <PropertyFact icon={<GlobeIcon />} label="Website" value={row.website ? <ProofLink url={row.website} /> : "None"} tone={row.website ? "plain" : "empty"} />
      {row.thisIsMe ? (
        <PropertyFact icon={<PhoneIcon />} label="Phone" value={row.phone ? <ContactLink value={row.phone} /> : "None"} tone={row.phone ? "plain" : "empty"} />
      ) : null}
      <PropertyFact
        icon={<MailCheckIcon />}
        label="Sent by"
        value={<ContactLink value={row.contactEmail} />}
        tip={
          row.thisIsMe
            ? "They say this is them. The page becomes theirs when an account with this email signs in."
            : "Somebody else's details, so it opens as a draft for you to finish."
        }
      />
      {row.tagline ? (
        <PropertyLong icon={<QuoteIcon />} label="One line">
          {row.tagline}
        </PropertyLong>
      ) : null}
      {row.photoUrl ? (
        <PropertyLong icon={<ImageIcon />} label="Photo">
          <SentPhoto url={row.photoUrl} />
        </PropertyLong>
      ) : null}
    </RequestRecord>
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
    return value ? <SentPhoto small url={value as string} /> : none
  }
  if (field === "gallery") {
    const photos = value as PersonOwnerDetails["gallery"]
    return photos.length ? (
      <div className="flex flex-wrap gap-2">
        {photos.map((url) => (
          <SentPhoto key={url} small url={url} />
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

/** An owner's change to their page: what each line says now, crossed out above what they ask for. */
function ChangeRecord({ row, requests }: RecordProps<PersonEditSummary>) {
  const { work, answer, noteFor } = requests
  const kept = noteFor(row.id)
  const openPerson = useOpenPersonAction()
  const send = (decision: Decision) => answer(row.id, () => decidePersonEdit({ id: row.id, decision, note: kept.note }))
  const touched = PERSON_OWNER_FIELDS.filter(({ key }) => row.changes[key] !== undefined)
  return (
    <RequestRecord
      kind="person-change"
      noun="change"
      icon={row.photo ? <img src={row.photo} alt="" className="size-6 rounded-full object-cover" /> : <PencilRulerIcon aria-hidden />}
      title={row.personName}
      says="Page change"
      standing={{
        waiting: row.status === "pending",
        since: row.createdAt,
        label: EDIT_REQUEST_STATUS_LABELS[row.status],
        approved: row.status === "approved",
        answeredAt: row.reviewedAt,
      }}
      approving="Approving publishes it."
      note={kept}
      sentNote={row.reviewNote}
      busy={work.busy}
      answers={answerActions({
        approve: { label: "Approve the change", short: "Approve", act: () => void work.run(() => send("approve")) },
        reject: {
          title: `Reject the change to ${row.personName}?`,
          description: `Nothing on the page changes, and ${row.ownerEmail} is emailed.`,
          work: () => send("reject"),
        },
        busy: work.busy,
        describeError: getPersonClaimErrorMessage,
      })}
      actions={[openPerson(row.personId)]}
    >
      <PropertyFact icon={<UserRoundIcon />} label="Asked by" value={row.ownerName || row.ownerEmail} />
      <PropertyFact icon={<CalendarIcon />} label="Asked on" value={<PropertyDate value={row.createdAt} />} />
      {touched.map(({ key, label }) =>
        key === "customValues" ? (
          answersThatDiffer(row).map(({ field, section, was, now }) => (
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
            was={ownerValue({ field: key, value: row.now[key], change: row })}
            now={ownerValue({ field: key, value: row.changes[key]!, change: row })}
          />
        )
      )}
    </RequestRecord>
  )
}

/** An answer to a field of the site's own, or "None". */
const siteAnswer = (field: CustomField, answer: CustomFieldValue | undefined): React.ReactNode =>
  answer === undefined || isBlankValue(field, answer) ? NONE : <Answer field={field} answer={answer} none={NONE} />

/** One answer to a field of the site's own. A picture and written text are shown whole, because the admin is approving them. */
function Answer({ field, answer, none }: { field: CustomField; answer: CustomFieldValue | undefined; none: React.ReactNode }) {
  if (answer === undefined || isBlankValue(field, answer)) return none
  if (field.type === "image") return <SentPhoto small url={answer as string} />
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
  | { kind: "claim"; row: PersonClaimSummary | null }
  | { kind: "suggestion"; row: PersonSuggestion | null }
  | { kind: "change"; row: PersonEditSummary | null }

async function loadNeed(kind: AnsweredKind, id: string): Promise<Loaded> {
  if (kind === "claim") return { kind, row: await loadPersonClaim(id) }
  if (kind === "suggestion") return { kind, row: await loadPersonSuggestion(id) }
  return { kind, row: await loadPersonEdit(id) }
}

/** What waits, read for the row picked on Needs you or Waiting. A take-down is the person's own record instead. */
export function NeedRecord({
  kind,
  id,
  name,
  requests,
  onGone,
}: { kind: AnsweredKind; id: string; name: string; onGone: () => void } & Pick<RecordProps<unknown>, "requests">) {
  // Read again whenever the list is, so an answer given elsewhere shows.
  const read = useLoad(() => loadNeed(kind, id), getPersonClaimErrorMessage, { keys: [kind, id, requests.rows] })
  const loaded = read.data
  if (loaded?.kind === "claim" && loaded.row) return <PersonClaimRecord row={loaded.row} requests={requests} />
  if (loaded?.kind === "suggestion" && loaded.row) return <SuggestionRecord row={loaded.row} requests={requests} />
  if (loaded?.kind === "change" && loaded.row) return <ChangeRecord row={loaded.row} requests={requests} />
  return (
    <OpeningRecord
      title={name}
      icon={<UserRoundIcon aria-hidden />}
      noun="request"
      error={read.error}
      onRetry={read.retry}
      gone={read.data !== null}
      onGone={onGone}
    />
  )
}
