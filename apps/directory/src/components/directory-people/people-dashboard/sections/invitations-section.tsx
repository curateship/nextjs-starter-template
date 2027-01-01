import { MailIcon, UserRoundIcon } from "lucide-react"
import { useNavigate } from "@tanstack/react-router"

import type { PeopleLoaded, PeopleSectionProps } from "@/components/directory-people/people-dashboard/load-section"
import { PersonPhoto } from "@/components/directory-people/person-photo"
import { InvitationsList } from "@/components/directory/invitations-list"
import { ListTabs } from "@/components/shared/three-panel/list-tabs"
import { inviteToClaim } from "@/lib/api/directory-people/invitations"
import { PERSON_INVITATION_STATUSES } from "@/lib/directory/invitation-sort"

/** People to ask to look after their own page (task people/01, Part 53). Listings has the same list for its owners. */
export function InvitationsSection({ data, ...section }: PeopleSectionProps<Extract<PeopleLoaded, { section: "invitations" }>["page"]>) {
  const navigate = useNavigate()
  return (
    <InvitationsList
      {...section}
      name="person-invitation"
      tabs={<ListTabs value="invitations" />}
      rows={data.people}
      page={data}
      problem={data.problem}
      noun={{ one: "person", many: "people" }}
      standings={PERSON_INVITATION_STATUSES}
      asks={[
        {
          tick: "invite",
          label: "Send invitation",
          manyLabel: "Send invitations",
          icon: MailIcon,
          title: (name) => `Invite ${name}?`,
          asking: "saying their page is up, with a link to claim it and a link to ask for it to come down",
          ready: (row) => row.status === "ready",
          send: inviteToClaim,
        },
      ]}
      lead={(row) => <PersonPhoto person={row} sizes="28px" className="size-7 rounded-full text-xs" />}
      open={(row) => ({
        tick: "open-person",
        label: "Open the person",
        short: "Open",
        icon: UserRoundIcon,
        act: () => void navigate({ to: "/admin/people", search: { open: row.id } }),
      })}
      nothing="Nobody to invite. Type a private email on a published person and they show here until they claim their page."
    />
  )
}
