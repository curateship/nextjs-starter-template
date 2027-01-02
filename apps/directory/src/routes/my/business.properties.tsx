import { createFileRoute } from "@tanstack/react-router"

import { BusinessProperties } from "@/components/my-dashboard/business-pages"

export const Route = createFileRoute("/my/business/properties")({ component: BusinessProperties })
