import * as React from "react"

import { deleteWords } from "@/components/directory/listings-dashboard/delete-words"
import { useNewsletterPicks } from "@/components/newsletters/newsletter-picks"
import type { RecordAction } from "@/components/shared/record-footer"
import { changeOne, deleteAction, duplicateAction, pageAction, publishAction, type RecordWork, useRecordWork } from "@/components/shared/three-panel/record-actions"
import type { RecordsListState } from "@/components/shared/three-panel/records-list"
import {
  changeListings,
  copyListing,
  getListingErrorMessage,
  type ListingSummary,
  loadListingDeleteImpact,
  removeListings,
} from "@/lib/api/directory/listings"
import { forgetListings } from "@/lib/directory/listing-cache"

/** What the actions need to know of a listing. */
export type ActionListing = Pick<ListingSummary, "id" | "title" | "slug" | "status">

/** The work done to a listing, for every list that shows one. */
export function useListingWork(onChanged: () => Promise<unknown>) {
  // What was read ahead is let go when the list is left, so coming back reads the listing fresh.
  React.useEffect(() => forgetListings, [])
  return useRecordWork({
    describeError: getListingErrorMessage,
    refresh: () => {
      forgetListings()
      return onChanged()
    },
  })
}

/** What goes with these, read when the question opens. */
export const listingsGoWith = (ids: string[], title: string | null) => async () => deleteWords({ ...(await loadListingDeleteImpact(ids)), ids, title })

/** What can be done to any listing, from its row or its record. The Listings and Needs you tabs both show listings. */
export function useListingActions({ work, list, onCopied }: { work: RecordWork; list: RecordsListState; onCopied: (id: string) => void }) {
  const newsletters = useNewsletterPicks("listings")
  const actionsOf = ({ id, title, slug, status }: ActionListing): RecordAction[] => [
    // A closed listing still has its page.
    pageAction({ word: "listing", path: `/directory/${slug}`, published: status !== "draft" }),
    publishAction(status === "published", () =>
      work.act(id, () => changeOne(changeListings([id], { kind: "status", status: status === "published" ? "draft" : "published" })))
    ),
    duplicateAction(
      () =>
        void work.run(async () => {
          const copy = await work.many([id], () => copyListing(id))
          await work.refresh()
          onCopied(copy.id)
        })
    ),
    ...newsletters.actions(id),
    deleteAction({
      title: `Delete ${title}?`,
      description: listingsGoWith([id], title),
      describeError: getListingErrorMessage,
      work: () => list.deleteMany(() => removeListings([id])),
    }),
  ]
  return { actionsOf, newsletters }
}
