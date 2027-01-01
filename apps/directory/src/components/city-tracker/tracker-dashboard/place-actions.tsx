import type { NewsletterPicks } from "@/components/newsletters/newsletter-picks"
import type { RecordAction } from "@/components/shared/record-footer"
import { makeRecordCache } from "@/components/shared/three-panel/list-parts"
import { deleteAction, duplicateAction, pageAction, publishAction, type RecordWork } from "@/components/shared/three-panel/record-actions"
import type { RecordsListState } from "@/components/shared/three-panel/records-list"
import { copyTrackerPlace, getTrackerErrorMessage, loadTrackerPlace, publishDraftPlace, removeTrackerPlaces, setPlaceState } from "@/lib/api/city-tracker/places"
import { useListSearchNavigate } from "@/lib/nav/list-search"

/** One read per place, shared by a hover and the open, and dropped when the row is left. */
export const placeCache = makeRecordCache((id: string) => loadTrackerPlace(id))

/** What can be done to any place: from a row, from its record, and from a report about it. */
export function usePlaceActions({ work, list, newsletters }: { work: RecordWork; list: RecordsListState; newsletters: NewsletterPicks }) {
  const setListSearch = useListSearchNavigate()
  return ({ id, name, slug, published }: { id: string; name: string; slug: string; published: boolean }): RecordAction[] => [
    pageAction({
      word: "place",
      path: `/city-tracker/${slug}`,
      published,
      preview: `/place-preview/${id}`,
      flush: () => work.many([id], async () => true),
    }),
    publishAction(published, () => work.act(id, () => (published ? setPlaceState(id, "draft") : publishDraftPlace(id)))),
    duplicateAction(
      () =>
        void work.run(async () => {
          const made = await work.many([id], () => copyTrackerPlace(id))
          await work.refresh()
          setListSearch({ tab: "draft", open: made.id, page: undefined })
        })
    ),
    ...newsletters.actions(id),
    deleteAction({
      title: `Delete ${name}?`,
      description: `It goes for good, with its timeline, and its page stops existing. Its listing stays.`,
      describeError: getTrackerErrorMessage,
      work: () => list.deleteMany(() => removeTrackerPlaces([id])),
    }),
  ]
}
