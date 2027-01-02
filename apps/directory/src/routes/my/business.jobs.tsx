import { createFileRoute } from "@tanstack/react-router"

import { BusinessJobs } from "@/components/my-dashboard/business-pages"

export const Route = createFileRoute("/my/business/jobs")({ component: BusinessJobs })
