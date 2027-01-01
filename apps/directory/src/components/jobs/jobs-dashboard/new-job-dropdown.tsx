import { useNavigate, useRouter } from "@tanstack/react-router"

import { NewListingPick } from "@/components/directory/new-listing-pick"
import { NewType } from "@/components/directory/type-choices"
import { NewQuestion, NewRecord, NewText } from "@/components/shared/three-panel/new-record"
import { Input } from "@/components/ui/input"
import { getJobErrorMessage, saveNewJob } from "@/lib/api/jobs/jobs"
import type { JobKind } from "@/lib/api/jobs/kinds"
import type { ListingChoice } from "@/lib/api/posts/posts"
import { JOB_PLACE_NAME_MAX, JOB_TITLE_MAX } from "@/lib/jobs/job-fields"

const EMPTY = { title: "", placeName: "", listing: null as ListingChoice | null, kindId: "" }

/** New job: what the job is and who it is with, a listing or an employer typed by hand. It is a draft, and opens on the right for the rest. */
export function NewJobDropdown({ left, kinds = [], filtered }: { left?: boolean; kinds?: JobKind[]; /** The type the list is filtered to. */ filtered?: string }) {
  const router = useRouter()
  const navigate = useNavigate()
  return (
    <NewRecord
      noun="job"
      left={left}
      empty={EMPTY}
      missing={({ title }) => ({ title: title.trim() ? undefined : "Give the job a title." })}
      describeError={getJobErrorMessage}
      onOpen={({ set }) => set({ kindId: filtered ?? "" })}
      create={({ title, placeName, listing, kindId }) =>
        saveNewJob({ title: title.trim(), listingId: listing?.id ?? null, placeName: placeName.trim(), kindId: kindId || null })
      }
      onCreated={async (made) => {
        await router.invalidate()
        // A new job is a draft, so it opens under Draft.
        await navigate({ to: "/admin/jobs", search: { tab: "draft", open: made.id } })
      }}
    >
      {(form) => (
        <>
          <NewText
            form={form}
            name="title"
            label="Title"
            hint="It starts as a draft, so nothing is public yet."
            max={JOB_TITLE_MAX}
            example="Line cook"
            autoFocus
          />
          <NewQuestion
            form={form}
            name="placeName"
            label="Place"
            hint="One of this site's listings, or the employer's name for a place that isn't listed."
          >
            <NewListingPick form={form} instead="Type a place instead">
              <Input
                {...form.box("placeName")}
                maxLength={JOB_PLACE_NAME_MAX}
                placeholder="Harbour Table"
                value={form.values.placeName}
                onChange={(event) => form.set({ placeName: event.target.value })}
              />
            </NewListingPick>
          </NewQuestion>
          <NewType form={form} kinds={kinds} filtered={filtered} />
        </>
      )}
    </NewRecord>
  )
}
