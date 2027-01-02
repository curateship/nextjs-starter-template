import { createFileRoute } from "@tanstack/react-router"

import { BusinessEvents } from "@/components/my-dashboard/business-pages"

export const Route = createFileRoute("/my/business/events")({ component: BusinessEvents })
