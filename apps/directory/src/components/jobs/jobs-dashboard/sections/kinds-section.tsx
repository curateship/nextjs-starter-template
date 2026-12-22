import { BriefcaseBusinessIcon } from "lucide-react"

import { ColorNamesSection, type ColorNames } from "@/components/directory/listings-dashboard/color-names-section"
import type { JobsSectionProps } from "@/components/jobs/jobs-dashboard/load-section"
import {
  copyJobKind,
  getJobKindErrorMessage,
  removeJobKind,
  saveJobKind,
  saveNewJobKind,
  type JobKind,
} from "@/lib/api/jobs/kinds"
import { JOB_KIND_NAME_MAX } from "@/lib/jobs/job-kinds"

const KINDS: ColorNames<JobKind> = {
  one: "kind",
  many: "kinds",
  nameMax: JOB_KIND_NAME_MAX,
  example: "Server",
  counted: { one: "job", many: "jobs", label: "Jobs", icon: BriefcaseBusinessIcon, of: (kind) => kind.jobCount },
  api: {
    create: saveNewJobKind,
    save: saveJobKind,
    copy: copyJobKind,
    remove: removeJobKind,
    message: getJobKindErrorMessage,
  },
}

/**
 * The Kinds row: the kinds of job a site lists, such as Server and Cook
 * (Tyler, 21 Dec 2026: "Their own list"), the same list as Types on Listings.
 */
export function KindsSection(props: JobsSectionProps<JobKind[]>) {
  return <ColorNamesSection names={KINDS} {...props} />
}
