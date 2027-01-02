import { Fragment } from "react"

import { WrittenPageBody } from "@/components/pages/written-page-body"
import {
  type EditRequestSummary,
} from "@/lib/api/directory/claims"
import { answerText, type CustomSection, type CustomValues, isBlankValue } from "@/lib/directory/custom-fields"
import { menuLinkLabel } from "@/lib/directory/contact-links"
import { formatListingDayHours, LISTING_WEEKDAY_LABELS, LISTING_WEEKDAYS } from "@/lib/directory/listing-details"
import type { OwnerEditableField } from "@/lib/directory/review-status"

/**
 * What an owner wants changed, drawn for the Owner changes row of the
 * Listings dashboard (`sections/changes-section.tsx`). Only the fields they
 * actually touched are shown, each beside what the listing says now (Tyler's
 * polish pick, 18 Nov 2026: "An owner's edit request shows the listing's
 * current value beside the requested one"). What is drawn is the value that
 * would be written, already cleaned, so there is nothing between reading it
 * and it going live.
 */

/** One side of a change to the photos. The ones the other side has not are named, so an added and a removed photo stand out. */
export function ChangedGallery({ photos, other, otherwise }: { photos: string[]; other: string[]; otherwise: "New" | "Removed" }) {
  if (!photos.length) return "None"
  return (
    <ul className="flex flex-wrap gap-2 text-xs whitespace-normal">
      {photos.map((url, index) => (
        <li key={url} className="grid justify-items-center gap-1">
          <img src={url} alt={`${index + 1} of ${photos.length}`} className="size-14 rounded border object-cover" />
          {other.includes(url) ? null : <span>{otherwise}</span>}
        </li>
      ))}
    </ul>
  )
}

/** One side of the site's own fields: only the ones asked about, each under its label. */
export function ChangedAnswers({ sections, asked, values }: { sections: CustomSection[] | null; asked: CustomValues; values: CustomValues }) {
  if (!sections) return "Reading…"
  const fields = sections.flatMap((section) =>
    section.fields.filter((field) => asked[section.slug]?.[field.key] !== undefined).map((field) => ({ field, value: values[section.slug]?.[field.key] }))
  )
  return (
    <dl className="grid gap-1 text-sm whitespace-normal">
      {fields.map(({ field, value }) => (
        <div key={field.id}>
          <dt className="text-muted-foreground">{field.label}</dt>
          <dd className="wrap-anywhere">{value === undefined || isBlankValue(field, value) ? "Empty" : answerText(field, value)}</dd>
        </div>
      ))}
    </dl>
  )
}

/** Each kind of field drawn as what it is, rather than as raw stored data. */
export function ChangedValue({
  field,
  changes,
}: {
  /** The photos, the category and the site's own fields have pieces of their own. */
  field: Exclude<OwnerEditableField, "gallery" | "categoryId" | "customValues">
  changes: EditRequestSummary["changes"]
}) {
  if (field === "featuredImage") {
    const src = changes.featuredImage ?? ""
    return src ? (
      <img
        src={src}
        alt=""
        className="max-w-24 rounded border object-cover"
      />
    ) : (
      <p className="text-sm text-muted-foreground">Removed</p>
    )
  }

  if (field === "contactLinks") {
    const links = changes.contactLinks
    if (!links) return null
    return (
      <div className="grid gap-1 text-sm">
        <span>{links.address || "No address"}</span>
        <span className="text-muted-foreground">
          {links.menuLinks.map((link) => menuLinkLabel(link)).join(" · ") ||
            "No links"}
        </span>
      </div>
    )
  }

  if (field === "body") {
    // The same renderer the public page uses. It builds elements from the
    // stored nodes and never a string of markup, so what an owner typed cannot
    // be anything but the text of a paragraph — including here, on an admin's
    // screen.
    return changes.body ? (
      <div className="text-sm">
        <WrittenPageBody body={changes.body} />
      </div>
    ) : null
  }

  if (field === "hours") {
    const hours = changes.hours
    if (!hours) return null
    // The whole week, in the words the public page prints, so the week the
    // listing has now and the week asked for read down side by side.
    return (
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">
        {LISTING_WEEKDAYS.map((day) => (
          <Fragment key={day}>
            <dt className="text-muted-foreground">{LISTING_WEEKDAY_LABELS[day]}</dt>
            <dd>{formatListingDayHours(hours[day]) || "Closed"}</dd>
          </Fragment>
        ))}
      </dl>
    )
  }

  const value = field === "title" ? changes.title : changes.metaDescription
  return (
    <p className="text-sm">
      {value || <span className="text-muted-foreground">Emptied</span>}
    </p>
  )
}
