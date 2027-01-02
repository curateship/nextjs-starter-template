import type { KnownVisitor } from "@/lib/hooks/use-known-visitor"

/**
 * Said under the email box of a form whose record reaches the dashboard by its
 * email, once a signed-in member types another one (task directory/52, Part 41).
 */
export function OtherEmailNote({ who, email }: { who: KnownVisitor; email: string }) {
  const typed = email.trim().toLowerCase()
  if (!who.email || !typed || typed === who.email.toLowerCase()) return null
  return (
    <p role="status" className="text-xs text-muted-foreground">
      This is not your account's email, so it will not show on your dashboard.
    </p>
  )
}
