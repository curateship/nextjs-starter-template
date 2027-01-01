import { BriefcaseBusinessIcon } from "lucide-react"

import { oneByOne } from "@/components/directory/record-bulk"
import type { SiteTypes } from "@/components/directory/types/site-types"
import { SiteTypesSection } from "@/components/directory/types/site-types-section"
import type { JobsSectionProps } from "@/components/jobs/jobs-dashboard/load-section"
import { getTypeErrorMessage } from "@/lib/api/directory/type-doors"
import {
  type JobKind,
  loadJobKinds,
  removeJobKind,
  saveJobKind,
  saveJobKindOrder,
  saveNewJobKind,
} from "@/lib/api/jobs/kinds"
import { ALL_TAB } from "@/lib/directory/all-tab"
import { JOB_KIND_NAME_MAX } from "@/lib/jobs/job-kinds"

const TYPES: SiteTypes<JobKind> = {
  key: "job-types",
  title: "Job types",
  noun: { one: "type", many: "types" },
  nameMax: JOB_KIND_NAME_MAX,
  example: "Server",
  counted: {
    one: "job",
    many: "jobs",
    label: "Jobs",
    icon: BriefcaseBusinessIcon,
    of: (type) => type.jobCount,
    link: (type) => ({ to: "/admin/jobs", search: { tab: ALL_TAB, kind: type.id } }),
  },
  api: {
    load: loadJobKinds,
    create: saveNewJobKind,
    save: saveJobKind,
    order: saveJobKindOrder,
    remove: (ids) => oneByOne(ids, removeJobKind),
    message: getTypeErrorMessage,
  },
}

/** Job types, such as Server and Cook (task jobs/01, Part 1). The code and the database call them kinds. */
export function KindsSection(props: JobsSectionProps<JobKind[]>) {
  return <SiteTypesSection types={TYPES} {...props} />
}
