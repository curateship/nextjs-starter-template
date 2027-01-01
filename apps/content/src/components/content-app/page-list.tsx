import * as React from "react"

import { ChoiceSpot } from "@/components/content-app/list-header"
import { ProjectMenuButton, type ProjectMenuMore, ProjectSubChoice } from "@/components/content-app/project-top"
import { RecordsList } from "@/components/shared/three-panel/records-list"

/**
 * The shared list (`RecordsList`) for one that also shows on a project's page,
 * where the one header starts with the project's controls. After Filter come
 * the tab's own dropdown (`ProjectSubChoice`) and any written inside the header
 * as a `HeaderChoice`, and the project's ⋮ is last, after New. On a dashboard
 * none of the three draws anything.
 */
export function PageList<Row extends { id: string }, Sort extends string>({
  view,
  primary,
  projectMenu,
  ...list
}: React.ComponentProps<typeof RecordsList<Row, Sort>> & {
  /** What the list adds to the project's ⋮. */
  projectMenu?: ProjectMenuMore
}) {
  // The spot after Filter that `HeaderChoice` draws into.
  const [spot, setSpot] = React.useState<HTMLSpanElement | null>(null)
  return (
    <ChoiceSpot.Provider value={spot}>
      {/* A project's one tab dropdown keeps its room and the search box gives way, or the box lay over "Promote" at 1440.
          Where the tabs are short of room the box is narrower, so Assets keeps its six at 1440. */}
      <div className="contents sm:[&_[data-tight=true]_input]:w-36! [&_[data-header-tabs]:has([data-project-tab-menu=alone])]:min-w-fit">
      <RecordsList<Row, Sort>
        {...list}
        view={
          <>
            <ProjectSubChoice />
            <span ref={setSpot} className="contents" />
            {view}
          </>
        }
        primary={
          <>
            {primary}
            {/* A ⋮ reaches into the gap beside plain icons. Here it is a box beside boxes, so it keeps the
                whole gap (Tyler, 1 Jan 2027, of Add and the ⋮: "fix spacing"). */}
            <span className="flex empty:hidden [&_[data-more-button]]:mx-0!">
              <ProjectMenuButton {...projectMenu} />
            </span>
          </>
        }
      />
      </div>
    </ChoiceSpot.Provider>
  )
}
