import { BadgeCheckIcon } from "lucide-react"

import { useSiteSettings } from "@/components/directory/dashboard-settings/site-settings"
import { SettingLink } from "@/components/directory/setting-link"
import { claimStanding } from "@/components/directory/listings-dashboard/records/claim-record"
import { RequestSection } from "@/components/directory/listings-dashboard/request-section"
import type { SectionProps } from "@/components/directory/listings-dashboard/section-parts"
import { RowThumbnail } from "@/components/directory/row-thumbnail"
import { type ClaimsPage, decideClaim, getClaimErrorMessage } from "@/lib/api/directory/claims"

/** Claims: people saying a listing is theirs. */
export function ClaimsSection({ data, ...section }: SectionProps<ClaimsPage>) {
  const settings = useSiteSettings()
  return (
    <RequestSection
      section={section}
      kind="claims"
      page={data}
      rows={data.claims}
      noun={{ one: "claim", many: "claims" }}
      title="Claim"
      icon={<BadgeCheckIcon aria-hidden />}
      nameOf={(row) => row.listingTitle}
      standingOf={claimStanding}
      request={(row) => ({ kind: "claims", row })}
      label="Listing"
      main={(row) => ({
        lead: <RowThumbnail url={row.listingImage} icon={BadgeCheckIcon} />,
        line: [row.claimantName, row.contactEmail].filter(Boolean).join(" · "),
      })}
      columns={[
        {
          key: "domain",
          label: "Email domain",
          sortable: false,
          width: 140,
          cell: (row) => (row.emailDomainMatches ? "Same as the website" : "Another one"),
        },
      ]}
      search="Search claims by listing, name or email"
      ticked={[
        {
          description: "Each person asking is emailed that the listing is not theirs.",
          send: (id) => decideClaim({ id, decision: "reject" }),
        },
      ]}
      describeError={getClaimErrorMessage}
      nothing={
        settings.data?.directory.claimsEnabled === false ? (
          <>
            Claims are off, so nobody can ask for a listing. <SettingLink setting="claims">Turn them on</SettingLink>
          </>
        ) : (
          "Nothing is waiting. Claims appear here once somebody proves their email address."
        )
      }
    />
  )
}
