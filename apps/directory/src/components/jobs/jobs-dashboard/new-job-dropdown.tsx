import * as React from "react"
import { useNavigate, useRouter } from "@tanstack/react-router"
import { PlusIcon } from "lucide-react"

import { ListingPicker } from "@/components/directory/listing-picker"
import { BoxProblem } from "@/components/shared/box-problem"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { NewRecordDropdown } from "@/components/shared/new-record-dropdown"
import { Button } from "@/components/ui/button"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { getJobErrorMessage, saveNewJob } from "@/lib/api/jobs/jobs"
import type { ListingChoice } from "@/lib/api/posts/posts"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useNeededBoxes } from "@/lib/hooks/use-needed-boxes"
import { JOB_PLACE_NAME_MAX, JOB_TITLE_MAX } from "@/lib/jobs/job-fields"

/**
 * New job, as a dropdown form under its button, as New event is. It asks what
 * the job is and who it is with, a listing or an employer typed by hand. The
 * new job is a draft, and opens on the right, where the rest is filled in.
 *
 * Two buttons open it: the Jobs row's New job, and the + in the left page's
 * header (`left`).
 */
export function NewJobDropdown({ left = false }: { left?: boolean }) {
  const router = useRouter()
  const navigate = useNavigate()
  const [open, setOpen] = React.useState(false)
  const [title, setTitle] = React.useState("")
  const [placeName, setPlaceName] = React.useState("")
  const [listing, setListing] = React.useState<ListingChoice | null>(null)
  const [run, saving] = useAsyncAction(getJobErrorMessage)
  const id = left ? "new-job-left" : "new-job"

  const needed = useNeededBoxes({ [`${id}-title`]: title.trim() ? undefined : "Give the job a title." })

  const submit = () => {
    if (needed.refused()) return
    void run(async () => {
      const made = await saveNewJob({ title: title.trim(), listingId: listing?.id ?? null, placeName: placeName.trim() })
      setTitle("")
      setPlaceName("")
      setListing(null)
      needed.startAgain()
      setOpen(false)
      await router.invalidate()
      // A new job is a draft, so it opens under Draft.
      await navigate({ to: "/admin/jobs", search: { tab: "draft", open: made.id } })
    })
  }

  return (
    <NewRecordDropdown
      label="New job"
      open={open}
      onOpenChange={(next) => {
        needed.startAgain()
        setOpen(next)
      }}
      submitLabel="Create job"
      busy={saving}
      onSubmit={submit}
      align={left ? "start" : "end"}
      trigger={
        left ? (
          <Button type="button" variant="ghost" size="icon" aria-label="New job" className="shrink-0">
            <PlusIcon className="size-4" />
          </Button>
        ) : (
          <DashboardToolbarButton type="button" aria-label="New job">
            <PlusIcon className="size-4" />
            <span className="@max-3xl:sr-only">New job</span>
          </DashboardToolbarButton>
        )
      }
    >
      <div className="grid gap-2">
        <FieldLabel htmlFor={`${id}-title`} hint="It starts as a draft, so nothing is public yet.">
          Title
        </FieldLabel>
        <Input
          id={`${id}-title`}
          autoFocus
          maxLength={JOB_TITLE_MAX}
          placeholder="Line cook"
          value={title}
          disabled={saving}
          {...needed.mark(`${id}-title`)}
          onChange={(event) => setTitle(event.target.value)}
        />
        <BoxProblem id={`${id}-title`} words={needed.words(`${id}-title`)} />
      </div>
      <div className="grid gap-2">
        <FieldLabel htmlFor={`${id}-place`} hint="One of this site's listings, or the employer's name for a place that isn't listed.">
          Place
        </FieldLabel>
        {listing ? (
          <div className="flex min-w-0 items-center gap-2">
            <span className="min-w-0 flex-1 truncate text-sm">{listing.title}</span>
            <Button type="button" variant="ghost" size="sm" disabled={saving} onClick={() => setListing(null)}>
              Type a place instead
            </Button>
          </div>
        ) : (
          <>
            <Input
              id={`${id}-place`}
              maxLength={JOB_PLACE_NAME_MAX}
              placeholder="Harbour Table"
              value={placeName}
              disabled={saving}
              onChange={(event) => setPlaceName(event.target.value)}
            />
            <ListingPicker label="Pick a listing" inputId={`${id}-listing`} disabled={saving} onPick={setListing} />
          </>
        )}
      </div>
    </NewRecordDropdown>
  )
}
