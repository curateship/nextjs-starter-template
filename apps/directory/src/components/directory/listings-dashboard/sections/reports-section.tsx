import { CheckIcon, FlagIcon } from "lucide-react"

import { REPORTED } from "@/components/directory/listings-dashboard/records/request-links"
import { reportStanding } from "@/components/directory/listings-dashboard/records/report-record"
import { RequestSection } from "@/components/directory/listings-dashboard/request-section"
import type { SectionProps } from "@/components/directory/listings-dashboard/section-parts"
import { RowThumbnail } from "@/components/directory/row-thumbnail"
import { FilterChoice } from "@/components/shared/filter-choice"
import { closeListingReport, getListingReportErrorMessage, type ListingReportsPage } from "@/lib/api/directory/reports"
import { REPORT_KIND_LABELS, REPORT_KINDS, REPORT_REASON_LABELS } from "@/lib/directory/report-reasons"
import { useListSearchNavigate } from "@/lib/nav/list-search"

/** Reports: problems visitors reported on any page of the site. Answering one never touches the page. */
export function ReportsSection({ data, ...section }: SectionProps<ListingReportsPage>) {
  const setListSearch = useListSearchNavigate()
  const { kind } = section.search
  const close = (decision: "fixed" | "dismissed") => async (id: string) => {
    await closeListingReport({ id, decision })
  }
  return (
    <RequestSection
      section={section}
      kind="reports"
      page={data}
      rows={data.reports}
      noun={{ one: "report", many: "reports" }}
      title="Report"
      icon={<FlagIcon aria-hidden />}
      nameOf={(row) => row.subjectTitle || "Untitled"}
      standingOf={reportStanding}
      request={(row) => ({ kind: "reports", row })}
      label="Page"
      main={(row) => ({
        lead: <RowThumbnail url={row.subjectImage} icon={REPORTED[row.kind].icon} />,
        line: REPORT_REASON_LABELS[row.reason],
      })}
      columns={[
        {
          key: "about",
          label: "About",
          sortable: false,
          className: "hidden md:hidden @xl:table-cell",
          cell: (row) => REPORT_KIND_LABELS[row.kind],
        },
      ]}
      search="Search reports by title or what was said"
      filtersOn={kind ? 1 : 0}
      filters={
        <FilterChoice
          id="reports-kind"
          label="About"
          all="All pages"
          value={kind}
          options={REPORT_KINDS.map((value) => ({ value, label: REPORT_KIND_LABELS[value] }))}
          onPick={(next) => setListSearch({ kind: next, page: undefined })}
        />
      }
      ticked={[
        {
          label: "Mark fixed",
          title: (these) => `Mark ${these} fixed?`,
          description: "Say this only once each page is corrected. Nothing on the pages changes here, and this can't be undone.",
          icon: CheckIcon,
          destructive: false,
          send: close("fixed"),
        },
        {
          label: "Dismiss",
          description: "Each report is closed with nothing corrected. Nothing on the pages changes, and this can't be undone.",
          send: close("dismissed"),
        },
      ]}
      describeError={getListingReportErrorMessage}
      nothing="Nothing is waiting. Problems visitors report appear here."
    />
  )
}
