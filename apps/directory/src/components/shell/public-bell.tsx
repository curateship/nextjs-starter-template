"use client"

import * as React from "react"
import { useNavigate } from "@tanstack/react-router"

import { NotificationCenter } from "@/components/shell/sticky-header/notification-center"
import { countUnreadNotifications } from "@/lib/api/notification"

/**
 * The bell in the public header, for an app that set `publicHeader.bell`.
 *
 * The same tray the signed-in header opens. What differs is the two notices
 * that open a window of that header's own: here each goes to a page instead.
 * In a file of its own so a visitor who never signs in never downloads it.
 */
export default function PublicBell({
  feedbackHref,
}: {
  feedbackHref: (feedbackId: string) => string
}) {
  const navigate = useNavigate()
  const [unseen, setUnseen] = React.useState(0)

  // The signed-in header is handed this number by its own loader. This page
  // has no such loader, so the bell asks once. A failed ask leaves the number
  // off, and the tray's own check a minute later puts it right.
  React.useEffect(() => {
    let active = true
    countUnreadNotifications()
      .then((counts) => {
        if (active) setUnseen(counts.unseen_count)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  return (
    <NotificationCenter
      initialUnseenCount={unseen}
      // `/home` knows where each kind of account reads its plan.
      onOpenBilling={() => void navigate({ href: "/home?account=billing" })}
      onOpenFeedback={(id) => void navigate({ href: feedbackHref(id) })}
    />
  )
}
