import { UndoIcon } from "lucide-react"

import type { ActionPerson } from "@/components/directory-people/people-dashboard/person-record"
import type { NewsletterPicks } from "@/components/newsletters/newsletter-picks"
import type { RecordAction } from "@/components/shared/record-footer"
import { makeRecordCache } from "@/components/shared/three-panel/list-parts"
import {
  changeOne,
  deleteAction,
  duplicateAction,
  pageAction,
  publishAction,
  type RecordWork,
} from "@/components/shared/three-panel/record-actions"
import type { RecordsListState } from "@/components/shared/three-panel/records-list"
import { changeManyPeople, copyPerson, getPersonErrorMessage, loadPerson, publishDraftPerson, putBackOnLists, removePeople } from "@/lib/api/directory-people/people"
import { useListSearchNavigate } from "@/lib/nav/list-search"

/** One read per person, shared by a hover and the open, and dropped when the row is left. */
export const personCache = makeRecordCache((id: string) => loadPerson(id))

/** What can be done to anybody: from a row, from their record, and from a request about them. */
export function usePersonActions({ work, list, newsletters }: { work: RecordWork; list: RecordsListState; newsletters: NewsletterPicks }) {
  const setListSearch = useListSearchNavigate()
  return ({ id, name, slug, status }: ActionPerson): RecordAction[] => [
    pageAction({
      word: "person",
      path: `/people/${slug}`,
      published: status !== "draft",
      preview: `/person-preview/${id}`,
      flush: () => work.many([id], async () => true),
    }),
    status === "left"
      ? { tick: "publish", label: "Put back on the lists", short: "Put back", icon: UndoIcon, primary: true, act: () => work.act(id, () => putBackOnLists(id)) }
      : publishAction(status === "published", () =>
          work.act(id, () =>
            status === "published" ? changeOne(changeManyPeople([id], { kind: "status", status: "draft" })) : publishDraftPerson(id)
          )
        ),
    duplicateAction(
      () =>
        void work.run(async () => {
          const made = await work.many([id], () => copyPerson(id))
          await work.refresh()
          setListSearch({ tab: "draft", open: made.id, page: undefined })
        })
    ),
    ...newsletters.actions(id),
    deleteAction({
      title: `Delete ${name}?`,
      description: "They go for good, and their page stops existing. The places they are linked to stay.",
      describeError: getPersonErrorMessage,
      work: () => list.deleteMany(() => removePeople([id])),
    }),
  ]
}
