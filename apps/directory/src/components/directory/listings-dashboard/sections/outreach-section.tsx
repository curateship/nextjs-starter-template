import { useNavigate } from "@tanstack/react-router"
import { HomeIcon, MailIcon, SendIcon, StoreIcon } from "lucide-react"

import { InvitationsList } from "@/components/directory/invitations-list"
import type { SectionProps } from "@/components/directory/listings-dashboard/section-parts"
import { RowThumbnail } from "@/components/directory/row-thumbnail"
import { PanelCard } from "@/components/shared/panel-card"
import { PropertyDate, PropertyFact, PropertyRows } from "@/components/shared/property-rows"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { getDashboardErrorMessage } from "@/lib/api/directory/dashboard-pages"
import { loadListingSends } from "@/lib/api/directory/listings-dashboard"
import { sendOutreach, type loadOutreach } from "@/lib/api/directory/outreach"
import { formatDate } from "@/lib/format/format-time"
import { useLoad } from "@/lib/hooks/use-load"

/**
 * Invitations: published listings nobody owns yet that have a contact email,
 * to ask their owners to claim them. People has the same list
 * (`directory/invitations-list.tsx`). The address and the database call it
 * outreach. "Post your properties" goes only to a listing whose type is ticked
 * in Settings, and each kind goes once (`real-estate.md`).
 */
export function OutreachSection({ data, ...section }: SectionProps<Awaited<ReturnType<typeof loadOutreach>>>) {
  const navigate = useNavigate()
  return (
    <InvitationsList
      {...section}
      name="outreach"
      heading={{ icon: SendIcon, label: "Invitations" }}
      rows={data.listings.map((row) => ({
        ...row,
        name: row.title,
        status: row.status === "sent" && row.sendStatus === "failed" ? ("failed" as const) : row.status,
      }))}
      page={data}
      noun={{ one: "listing", many: "listings" }}
      asks={[
        {
          tick: "invite",
          label: "Send invitation",
          manyLabel: "Send invitations",
          icon: MailIcon,
          title: (name) => `Invite ${name}?`,
          asking: "asking them to claim their listing",
          ready: (row) => row.status === "ready",
          send: (ids) => sendOutreach(ids),
        },
        {
          tick: "invite-property",
          label: "Invite to post properties",
          manyLabel: "Invite to post properties",
          icon: HomeIcon,
          title: (name) => `Invite ${name} to post properties?`,
          asking: "asking them to claim their listing and post their properties",
          ready: (row) => row.status !== "opted_out" && row.property !== null && row.property.sendStatus === null,
          send: (ids) => sendOutreach(ids, "property"),
        },
      ]}
      lead={(row) => <RowThumbnail url={row.image} icon={StoreIcon} />}
      details={(row) =>
        row.property ? (
          <PropertyFact
            icon={<HomeIcon />}
            label="Properties"
            value={row.property.sentAt ? <PropertyDate value={row.property.sentAt} /> : "Not invited"}
            tone={row.property.sentAt ? "plain" : "empty"}
            tip="When they were invited to post their properties."
          />
        ) : null
      }
      cards={(row) => <SendsCard key={row.id} listingId={row.id} version={`${row.sentAt?.getTime()}|${row.property?.sentAt?.getTime()}`} />}
      open={(row) => ({
        tick: "open-listing",
        label: "Open the listing",
        short: "Open",
        icon: StoreIcon,
        act: () => void navigate({ to: "/admin/listings", search: { open: row.id } }),
      })}
      nothing="No unclaimed published listing has a contact email on this site."
    />
  )
}

/** Every invitation written about the listing, of either kind. Not drawn while there is none. */
function SendsCard({ listingId, version }: { listingId: string; version: string }) {
  const sends = useLoad(() => loadListingSends(listingId), getDashboardErrorMessage, { keys: [listingId, version] })
  if (sends.data && !sends.data.length) return null
  return (
    <PanelCard storageId="outreach-sends" icon={<MailIcon />} title="Sent" meta={sends.data?.length}>
      {sends.error ? (
        <ErrorRow message={sends.error} onRetry={sends.retry} />
      ) : !sends.data ? (
        <LoadingRow label="Reading…" />
      ) : (
        <PropertyRows>
          {sends.data.map((send) => (
            <PropertyFact
              key={send.id}
              icon={send.kind === "property" ? <HomeIcon /> : <MailIcon />}
              label={formatDate(send.at)}
              value={send.status === "failed" ? "Failed" : send.status === "sent" ? send.email : "Sending"}
              tone={send.status === "failed" ? "wrong" : "plain"}
              tip={
                [send.kind === "property" ? "Asked them to post their properties." : "", send.status === "failed" ? send.error || "No reason was given." : ""]
                  .filter(Boolean)
                  .join(" ") || undefined
              }
            />
          ))}
        </PropertyRows>
      )}
    </PanelCard>
  )
}
