import * as React from "react"
import { PlusIcon } from "lucide-react"

import { NewProgramDialog } from "@/components/fitness/programs/new-program-dialog"
import { IconButton } from "@/components/fitness/icon-button"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import type { loadProgramsPage } from "@/lib/api/fitness/programs"

/**
 * New program, in the list's header and as the left panel's +. It stays a
 * window: a whole program is made in it, and it opens the program after.
 */
export function NewProgram({
  page,
  mine,
  left = false,
}: {
  page: Pick<Awaited<ReturnType<typeof loadProgramsPage>>, "personId" | "preferences">
  /** False while a coach looks at a client, whose program it then is. */
  mine: boolean
  left?: boolean
}) {
  const [open, setOpen] = React.useState(false)
  return (
    <>
      {left ? (
        <IconButton label="New program" onClick={() => setOpen(true)}>
          <PlusIcon />
        </IconButton>
      ) : (
        <DashboardToolbarButton type="button" onClick={() => setOpen(true)}>
          <PlusIcon className="size-4" />
          New program
        </DashboardToolbarButton>
      )}
      <NewProgramDialog open={open} onOpenChange={setOpen} personId={mine ? undefined : page.personId} unit={page.preferences.unit} />
    </>
  )
}
