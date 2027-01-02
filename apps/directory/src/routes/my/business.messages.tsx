import { createFileRoute } from "@tanstack/react-router"

import { BusinessMessages } from "@/components/my-dashboard/business-pages"

export const Route = createFileRoute("/my/business/messages")({ component: BusinessMessages })
